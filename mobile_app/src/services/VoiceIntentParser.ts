/**
 * Offline Deterministic Intent Parser
 *
 * Mengklasifikasikan teks bahasa Indonesia ke dalam 4 intent
 * menggunakan regex pattern matching dan ekstraksi query target.
 */

export type VoiceIntent = 'NEAREST_LANDMARKS' | 'LIST_ALL' | 'FIND_SPECIFIC' | 'UNKNOWN';

export interface ParsedIntent {
  intent: VoiceIntent;
  /** Nama/frasa target landmark (hanya untuk FIND_SPECIFIC) */
  targetQuery: string | null;
  /** Teks input yang sudah dibersihkan dan dinormalisasi */
  normalizedText: string;
}

/** Kata tanya/pengisi yang dihapus saat mengekstrak nama target landmark */
const QUERY_FILLER_WORDS = new Set([
  'yang', 'di', 'ke', 'dari', 'dan', 'atau', 'ini', 'itu',
  'ada', 'saya', 'aku', 'kami', 'apa', 'mana', 'dimana', 'berapa',
  'bisa', 'tolong', 'coba', 'dong', 'ya', 'nih', 'sih', 'lah', 'kah',
  'arah', 'jarak', 'letak', 'posisi', 'lokasi', 'cari', 'carikan',
  'tunjukkan', 'menuju', 'sampai', 'sekitar', 'area', 'sini',
]);

/** Pola pertanyaan landmark terdekat */
const NEAREST_PATTERNS: RegExp[] = [
  /\b(terdekat|paling dekat|dekat sini|sekitar sini)\b/,
  /\b(landmark|titik|tempat|fasilitas|lokasi)\b.*\bdekat\b/,
  /\bdekat\b.*\b(landmark|titik|tempat|fasilitas|lokasi)\b/,
];

/** Pola pertanyaan daftar semua landmark */
const LIST_ALL_PATTERNS: RegExp[] = [
  /\b(semua|seluruh|daftar|sebutkan|list)\b.*\b(landmark|tempat|fasilitas|lokasi|titik)\b/,
  /\b(landmark|tempat|fasilitas|lokasi|titik)\b.*\b(semua|seluruh|apa saja|tersedia|ada)\b/,
  /\bapa saja\b/,
  /\bada apa\b.*\b(sini|saja)\b/,
  /\bsebutkan semua\b/,
];

/** Pola kata tanya lokasi spesifik */
const SPECIFIC_LOCATION_PATTERNS: RegExp[] = [
  /\b(di\s*mana|mana|arah|jarak|letak|posisi|lokasi|cari|carikan|tunjukkan|menuju|ke\s+arah)\b/,
];

export class VoiceIntentParser {
  /**
   * Normalisasi teks: lowercase, hapus tanda baca, rapikan spasi.
   */
  public normalize(text: string): string {
    return text
      .toLowerCase()
      .replace(/[.,!?;:'"()¿¡\-_/\\]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Ekstrak kandidat nama target landmark dari kalimat pertanyaan lokasi.
   */
  public extractTargetQuery(normalizedText: string): string {
    const tokens = normalizedText
      .split(/\s+/)
      .filter((word) => word.length > 0 && !QUERY_FILLER_WORDS.has(word));
    return tokens.join(' ').trim();
  }

  /**
   * Klasifikasi intent dari teks input.
   * @param rawText Teks mentah transkripsi suara atau simulation chip
   * @param knownAliases Daftar opsional alias/nama landmark untuk mencocokkan input singkat (misal "toilet")
   */
  public parse(rawText: string, knownAliases: string[] = []): ParsedIntent {
    const normalized = this.normalize(rawText);

    if (!normalized) {
      return { intent: 'UNKNOWN', targetQuery: null, normalizedText: normalized };
    }

    // 1. Prioritas pertama: NEAREST_LANDMARKS (dicek sebelum 'mana' agar "Mana landmark terdekat" tidak salah klasifikasi)
    for (const pattern of NEAREST_PATTERNS) {
      if (pattern.test(normalized)) {
        return {
          intent: 'NEAREST_LANDMARKS',
          targetQuery: null,
          normalizedText: normalized,
        };
      }
    }

    // 2. Prioritas kedua: LIST_ALL
    for (const pattern of LIST_ALL_PATTERNS) {
      if (pattern.test(normalized)) {
        return {
          intent: 'LIST_ALL',
          targetQuery: null,
          normalizedText: normalized,
        };
      }
    }

    // 3. Prioritas ketiga: FIND_SPECIFIC berdasarkan kata tanya lokasi
    for (const pattern of SPECIFIC_LOCATION_PATTERNS) {
      if (pattern.test(normalized)) {
        const target = this.extractTargetQuery(normalized);
        return {
          intent: 'FIND_SPECIFIC',
          targetQuery: target.length > 0 ? target : normalized,
          normalizedText: normalized,
        };
      }
    }

    // 4. Fallback: jika pengguna langsung menyebut nama/alias landmark (misal "toilet" atau "tangga turun")
    if (knownAliases.length > 0) {
      const target = this.extractTargetQuery(normalized);
      const candidate = target.length > 0 ? target : normalized;
      const matchedAlias = knownAliases.some(
        (alias) => candidate === alias || normalized === alias,
      );
      if (matchedAlias) {
        return {
          intent: 'FIND_SPECIFIC',
          targetQuery: candidate,
          normalizedText: normalized,
        };
      }
    }

    return { intent: 'UNKNOWN', targetQuery: null, normalizedText: normalized };
  }
}
