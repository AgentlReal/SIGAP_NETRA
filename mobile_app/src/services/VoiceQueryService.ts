/**
 * Voice Query Service — Orkestrator utama asisten suara
 *
 * Menerima teks transkripsi + konteks beacon aktif,
 * mengembalikan kalimat respons siap dibacakan TTS.
 */

import landmarksData from '../data/landmarks.json';
import { Position2D, SpatialCalculator } from './SpatialCalculator';
import { VoiceIntent, VoiceIntentParser } from './VoiceIntentParser';

export interface LandmarkEntry {
  name: string;
  description: string;
  isDanger: boolean;
  aliases: string[];
  position: Position2D;
}

export type LandmarkRegistry = Record<string, LandmarkEntry>;

export interface VoiceQueryResult {
  intent: VoiceIntent;
  transcript: string;
  response: string;
  success: boolean;
}

const UNKNOWN_RESPONSE =
  'Maaf, saya hanya dapat menjawab tiga pertanyaan: landmark terdekat, semua landmark yang ada, atau arah ke landmark spesifik seperti toilet atau tangga.';

export class VoiceQueryService {
  private readonly parser = new VoiceIntentParser();
  private readonly spatial = new SpatialCalculator();
  private readonly registry: LandmarkRegistry;
  private readonly knownAliases: string[];

  constructor(customRegistry?: LandmarkRegistry) {
    this.registry = customRegistry ?? (landmarksData as LandmarkRegistry);
    this.knownAliases = Object.values(this.registry).flatMap((entry) => [
      entry.name.toLowerCase(),
      ...entry.aliases.map((alias) => alias.toLowerCase()),
    ]);
  }

  /**
   * Memproses pertanyaan suara dan menghasilkan respons terstruktur.
   * @param rawText Teks transkripsi dari STT atau simulation chip
   * @param activeBeaconId ID beacon aktif saat ini (null jika tidak ada sinyal)
   */
  public processQuery(rawText: string, activeBeaconId: string | null): VoiceQueryResult {
    const parsed = this.parser.parse(rawText, this.knownAliases);

    switch (parsed.intent) {
      case 'LIST_ALL':
        return this.handleListAll(rawText);

      case 'NEAREST_LANDMARKS':
        return this.handleNearest(rawText, activeBeaconId);

      case 'FIND_SPECIFIC':
        return this.handleSpecific(rawText, parsed.targetQuery, activeBeaconId);

      case 'UNKNOWN':
      default:
        return {
          intent: 'UNKNOWN',
          transcript: rawText,
          response: UNKNOWN_RESPONSE,
          success: false,
        };
    }
  }

  /** Intent: LIST_ALL — Menyebutkan seluruh landmark terdaftar */
  private handleListAll(rawText: string): VoiceQueryResult {
    const entries = Object.values(this.registry);
    const names = entries.map((entry) => entry.name);
    const response = `Landmark yang terdaftar di area ini ada ${names.length}: ${names.join(', ')}.`;

    return {
      intent: 'LIST_ALL',
      transcript: rawText,
      response,
      success: true,
    };
  }

  /** Intent: NEAREST_LANDMARKS — 2-3 landmark terdekat dari posisi beacon aktif */
  private handleNearest(rawText: string, activeBeaconId: string | null): VoiceQueryResult {
    if (!activeBeaconId || !this.registry[activeBeaconId]) {
      return {
        intent: 'NEAREST_LANDMARKS',
        transcript: rawText,
        response:
          'Posisi Anda saat ini belum terdeteksi oleh suar beacon sekitar. Silakan melangkah atau tunggu hingga sinyal beacon terdeteksi terlebih dahulu.',
        success: false,
      };
    }

    const origin = this.registry[activeBeaconId];
    const results: { name: string; distance: number; bearing: string }[] = [];

    for (const [id, landmark] of Object.entries(this.registry)) {
      if (id === activeBeaconId) continue;
      const spatialResult = this.spatial.compute(origin.position, landmark.position);
      results.push({
        name: landmark.name,
        distance: spatialResult.distance,
        bearing: spatialResult.bearing,
      });
    }

    results.sort((a, b) => a.distance - b.distance);
    const nearest = results.slice(0, 3);

    const descriptions = nearest
      .map((item) => `${item.name}, ${item.distance} meter ke arah ${item.bearing}`)
      .join('. ');

    const response = `Dari posisi Anda di ${origin.name}, landmark terdekat adalah: ${descriptions}.`;

    return {
      intent: 'NEAREST_LANDMARKS',
      transcript: rawText,
      response,
      success: true,
    };
  }

  /** Intent: FIND_SPECIFIC — Mencari landmark berdasarkan alias/nama dan menghitung jarak + arah */
  private handleSpecific(
    rawText: string,
    targetQuery: string | null,
    activeBeaconId: string | null,
  ): VoiceQueryResult {
    if (!targetQuery) {
      return {
        intent: 'FIND_SPECIFIC',
        transcript: rawText,
        response:
          'Maaf, saya tidak mengerti landmark yang Anda maksud. Coba sebutkan nama seperti toilet, tangga, atau pintu utama.',
        success: false,
      };
    }

    const matched = this.findLandmarkByQuery(targetQuery);

    if (!matched) {
      return {
        intent: 'FIND_SPECIFIC',
        transcript: rawText,
        response: 'Maaf, landmark tersebut tidak terdaftar dalam sistem.',
        success: false,
      };
    }

    const { id: matchedId, landmark: matchedLandmark } = matched;

    if (!activeBeaconId || !this.registry[activeBeaconId]) {
      return {
        intent: 'FIND_SPECIFIC',
        transcript: rawText,
        response: `Target ${matchedLandmark.name} terdaftar, namun posisi Anda saat ini belum terdeteksi oleh beacon sekitar. Silakan melangkah di koridor agar jarak dan arah dapat dihitung.`,
        success: false,
      };
    }

    if (matchedId === activeBeaconId) {
      return {
        intent: 'FIND_SPECIFIC',
        transcript: rawText,
        response: `Anda saat ini sudah berada di ${matchedLandmark.name}.`,
        success: true,
      };
    }

    const origin = this.registry[activeBeaconId];
    const spatialResult = this.spatial.compute(origin.position, matchedLandmark.position);

    const response = `${matchedLandmark.name} berjarak ${spatialResult.distance} meter ke arah ${spatialResult.bearing} dari posisi Anda di ${origin.name}.`;

    return {
      intent: 'FIND_SPECIFIC',
      transcript: rawText,
      response,
      success: true,
    };
  }

  /**
   * Mencocokkan query ke entri landmark dengan prioritas kecocokan frasa terpanjang.
   */
  private findLandmarkByQuery(
    targetQuery: string,
  ): { id: string; landmark: LandmarkEntry } | null {
    const query = targetQuery.toLowerCase().trim();
    let bestMatch: { id: string; landmark: LandmarkEntry; score: number } | null = null;

    for (const [id, landmark] of Object.entries(this.registry)) {
      const candidates = [landmark.name.toLowerCase(), ...landmark.aliases.map((a) => a.toLowerCase())];

      for (const term of candidates) {
        let score = 0;
        if (query === term) {
          score = 1000 + term.length;
        } else if (query.includes(term)) {
          score = 500 + term.length;
        } else if (query.length >= 3 && term.includes(query)) {
          score = 100 + query.length;
        }

        if (score > 0 && (!bestMatch || score > bestMatch.score)) {
          bestMatch = { id, landmark, score };
        }
      }
    }

    return bestMatch ? { id: bestMatch.id, landmark: bestMatch.landmark } : null;
  }
}
