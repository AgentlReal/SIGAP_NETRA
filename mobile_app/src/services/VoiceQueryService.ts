/**
 * Voice Query Service — Orkestrator utama asisten suara
 *
 * Menerima teks transkripsi + konteks beacon aktif + heading kompas opsional,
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

export interface VoiceQueryContextOptions {
  userHeadingDegrees?: number | null;
  lastSpokenText?: string | null;
  activeDistanceText?: string | null;
}

export interface VoiceQueryResult {
  intent: VoiceIntent;
  transcript: string;
  response: string;
  success: boolean;
}

const UNKNOWN_RESPONSE =
  'Maaf, saya dapat menjawab lokasi Anda saat ini, landmark terdekat, cek area bahaya, semua landmark, arah ke titik tertentu, atau mengulangi info terakhir.';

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
   * Memformat arah menjadi arah relatif tubuh (jika kompas tersedia) atau 8-mata angin.
   */
  private formatDirection(
    origin: Position2D,
    target: Position2D,
    userHeadingDegrees?: number | null,
  ): string {
    const spatialResult = this.spatial.compute(origin, target);
    if (typeof userHeadingDegrees === 'number' && Number.isFinite(userHeadingDegrees)) {
      const rel = this.spatial.computeRelativeDirection(
        spatialResult.azimuthDegrees,
        userHeadingDegrees,
      );
      return rel.phrase;
    }
    return `ke arah ${spatialResult.bearing}`;
  }

  /**
   * Memproses pertanyaan suara dan menghasilkan respons terstruktur.
   */
  public processQuery(
    rawText: string,
    activeBeaconId: string | null,
    options: VoiceQueryContextOptions = {},
  ): VoiceQueryResult {
    const parsed = this.parser.parse(rawText, this.knownAliases);

    switch (parsed.intent) {
      case 'REPEAT_LAST':
        return this.handleRepeatLast(rawText, options);

      case 'CURRENT_LOCATION':
        return this.handleCurrentLocation(rawText, activeBeaconId, options);

      case 'DANGER_CHECK':
        return this.handleDangerCheck(rawText, activeBeaconId, options);

      case 'LIST_ALL':
        return this.handleListAll(rawText);

      case 'NEAREST_LANDMARKS':
        return this.handleNearest(rawText, activeBeaconId, options);

      case 'FIND_SPECIFIC':
        return this.handleSpecific(rawText, parsed.targetQuery, activeBeaconId, options);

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

  /** Intent: REPEAT_LAST — Mengulang pengumuman/jawaban terakhir */
  private handleRepeatLast(
    rawText: string,
    options: VoiceQueryContextOptions,
  ): VoiceQueryResult {
    const last = options.lastSpokenText?.trim();
    if (!last) {
      return {
        intent: 'REPEAT_LAST',
        transcript: rawText,
        response: 'Belum ada informasi lokasi atau jawaban sebelumnya yang dapat diulang.',
        success: false,
      };
    }

    return {
      intent: 'REPEAT_LAST',
      transcript: rawText,
      response: last,
      success: true,
    };
  }

  /** Intent: CURRENT_LOCATION — Posisi aktif pengguna saat ini */
  private handleCurrentLocation(
    rawText: string,
    activeBeaconId: string | null,
    options: VoiceQueryContextOptions,
  ): VoiceQueryResult {
    if (!activeBeaconId || !this.registry[activeBeaconId]) {
      return {
        intent: 'CURRENT_LOCATION',
        transcript: rawText,
        response:
          'Posisi Anda saat ini belum terdeteksi oleh suar beacon sekitar. Silakan melangkah di koridor atau tunggu sinyal beacon.',
        success: false,
      };
    }

    const entry = this.registry[activeBeaconId];
    let detail = entry.description;
    if (detail.includes('{distance}')) {
      detail = detail.replace('{distance}', options.activeDistanceText ?? 'dekat');
    }

    return {
      intent: 'CURRENT_LOCATION',
      transcript: rawText,
      response: `Anda saat ini berada di sekitar ${entry.name}. ${detail}`,
      success: true,
    };
  }

  /** Intent: DANGER_CHECK — Memeriksa jarak & arah ke titik bahaya */
  private handleDangerCheck(
    rawText: string,
    activeBeaconId: string | null,
    options: VoiceQueryContextOptions,
  ): VoiceQueryResult {
    const dangerEntries = Object.entries(this.registry).filter(([, entry]) => entry.isDanger);
    if (dangerEntries.length === 0) {
      return {
        intent: 'DANGER_CHECK',
        transcript: rawText,
        response: 'Tidak ada titik bahaya yang terdaftar di area ini.',
        success: true,
      };
    }

    if (!activeBeaconId || !this.registry[activeBeaconId]) {
      const names = dangerEntries.map(([, entry]) => entry.name).join(', ');
      return {
        intent: 'DANGER_CHECK',
        transcript: rawText,
        response: `Terdapat ${dangerEntries.length} titik bahaya terdaftar: ${names}. Posisi Anda belum terdeteksi oleh beacon sehingga jarak belum dapat dihitung.`,
        success: false,
      };
    }

    const currentEntry = this.registry[activeBeaconId];
    if (currentEntry.isDanger) {
      return {
        intent: 'DANGER_CHECK',
        transcript: rawText,
        response: `Peringatan, Anda saat ini berada tepat di area bahaya ${currentEntry.name}. Harap berhati-hati.`,
        success: true,
      };
    }

    const mapped = dangerEntries.map(([, entry]) => {
      const distance = this.spatial.computeDistance(currentEntry.position, entry.position);
      const directionText = this.formatDirection(
        currentEntry.position,
        entry.position,
        options.userHeadingDegrees,
      );
      return { name: entry.name, distance, directionText };
    });

    mapped.sort((a, b) => a.distance - b.distance);
    const nearestDanger = mapped[0];

    return {
      intent: 'DANGER_CHECK',
      transcript: rawText,
      response: `Titik bahaya terdekat adalah ${nearestDanger.name}, berjarak ${nearestDanger.distance} meter ${nearestDanger.directionText} dari posisi Anda di ${currentEntry.name}.`,
      success: true,
    };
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
  private handleNearest(
    rawText: string,
    activeBeaconId: string | null,
    options: VoiceQueryContextOptions,
  ): VoiceQueryResult {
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
    const results: { name: string; distance: number; directionText: string }[] = [];

    for (const [id, landmark] of Object.entries(this.registry)) {
      if (id === activeBeaconId) continue;
      const distance = this.spatial.computeDistance(origin.position, landmark.position);
      const directionText = this.formatDirection(
        origin.position,
        landmark.position,
        options.userHeadingDegrees,
      );
      results.push({ name: landmark.name, distance, directionText });
    }

    results.sort((a, b) => a.distance - b.distance);
    const nearest = results.slice(0, 3);

    const descriptions = nearest
      .map((item) => `${item.name}, ${item.distance} meter ${item.directionText}`)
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
    options: VoiceQueryContextOptions,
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
    const distance = this.spatial.computeDistance(origin.position, matchedLandmark.position);
    const directionText = this.formatDirection(
      origin.position,
      matchedLandmark.position,
      options.userHeadingDegrees,
    );

    const response = `${matchedLandmark.name} berjarak ${distance} meter ${directionText} dari posisi Anda di ${origin.name}.`;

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
