/**
 * Offline Deterministic Intent Parser
 *
 * Mengklasifikasikan teks bahasa Indonesia ke dalam intent terstruktur
 * menggunakan regex pattern matching dan ekstraksi query target.
 */

export type VoiceIntent =
  | 'REPEAT_LAST'
  | 'CURRENT_LOCATION'
  | 'DANGER_CHECK'
  | 'NEAREST_LANDMARKS'
  | 'LIST_ALL'
  | 'FIND_SPECIFIC'
  | 'UNKNOWN';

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
  'tunjukkan', 'menuju', 'sampai', 'sekitar', 'area', 'sini', 'sekarang',
]);

/** Pola permintaan ulang info terakhir */
const REPEAT_PATTERNS: RegExp[] = [
  /\b(ulangi|ulang|baca ulang|dengar ulang|sebutkan ulang)\b/,
  /\b(apa tadi|tadi apa|maaf tadi)\b/,
];

/** Pola pertanyaan posisi pengguna saat ini */
const CURRENT_LOCATION_PATTERNS: RegExp[] = [
  /\b(di\s*mana\s+(saya|aku|kita)|saya\s+(ada\s+)?di\s*mana|aku\s+(ada\s+)?di\s*mana)\b/,
  /\b(posisi\s+(saya|aku|sekarang)|lokasi\s+(saya|aku|sekarang)|sedang\s+di\s*mana)\b/,
];

/** Pola pertanyaan pengecekan bahaya sekitar */
const DANGER_CHECK_PATTERNS: RegExp[] = [
  /\b(ada\s+bahaya|cek\s+bahaya|titik\s+bahaya|area\s+bahaya|peringatan\s+bahaya|waspada\s+apa)\b/,
  /\bbahaya\b.*\b(mana|terdekat|sekitar|depan|apa)\b/,
  /\b(mana|apa)\b.*\bbahaya\b/,
];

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
   */
  public parse(rawText: string, knownAliases: string[] = []): ParsedIntent {
    const normalized = this.normalize(rawText);

    if (!normalized) {
      return { intent: 'UNKNOWN', targetQuery: null, normalizedText: normalized };
    }

    // 1. REPEAT_LAST
    for (const pattern of REPEAT_PATTERNS) {
      if (pattern.test(normalized)) {
        return { intent: 'REPEAT_LAST', targetQuery: null, normalizedText: normalized };
      }
    }

    // 2. CURRENT_LOCATION (dicek sebelum FIND_SPECIFIC agar "Di mana saya" tidak jadi target "saya")
    for (const pattern of CURRENT_LOCATION_PATTERNS) {
      if (pattern.test(normalized)) {
        return { intent: 'CURRENT_LOCATION', targetQuery: null, normalizedText: normalized };
      }
    }

    // 3. DANGER_CHECK (dicek sebelum NEAREST_LANDMARKS agar "Bahaya terdekat" masuk sini)
    for (const pattern of DANGER_CHECK_PATTERNS) {
      if (pattern.test(normalized)) {
        return { intent: 'DANGER_CHECK', targetQuery: null, normalizedText: normalized };
      }
    }

    // 4. NEAREST_LANDMARKS
    for (const pattern of NEAREST_PATTERNS) {
      if (pattern.test(normalized)) {
        return { intent: 'NEAREST_LANDMARKS', targetQuery: null, normalizedText: normalized };
      }
    }

    // 5. LIST_ALL
    for (const pattern of LIST_ALL_PATTERNS) {
      if (pattern.test(normalized)) {
        return { intent: 'LIST_ALL', targetQuery: null, normalizedText: normalized };
      }
    }

    // 6. FIND_SPECIFIC berdasarkan kata tanya lokasi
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

    // 7. Fallback alias langsung (misal "toilet" atau "tangga turun")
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
