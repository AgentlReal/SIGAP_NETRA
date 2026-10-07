export type MotionIntent = 'APPROACHING' | 'DEPARTING' | 'STATIONARY' | 'UNKNOWN';

/**
 * Multi-Criteria Decision Making (MCDM) Spatial Beacon Arbiter
 * 
 * Menggunakan metode Simple Additive Weighting (SAW) untuk memilih
 * satu landmark paling krusial ketika beberapa beacon terdeteksi bersamaan.
 */

export interface BeaconCandidate {
  beaconId: string;
  name: string;
  rssi: number;
  isDanger: boolean;
  intent: MotionIntent;
  lastSpokenTime: number; // timestamp ms
}

export interface ArbiterWeights {
  dangerWeight?: number;
  rssiWeight?: number;
  trendWeight?: number;
  freshnessWeight?: number;
}

export class BeaconArbiter {
  private dangerWeight: number;
  private rssiWeight: number;
  private trendWeight: number;
  private freshnessWeight: number;

  constructor(weights: ArbiterWeights = {}) {
    this.dangerWeight = weights.dangerWeight ?? 0.45;
    this.rssiWeight = weights.rssiWeight ?? 0.25;
    this.trendWeight = weights.trendWeight ?? 0.20;
    this.freshnessWeight = weights.freshnessWeight ?? 0.10;
  }

  /**
   * Menilai dan memilih kandidat terbaik dari daftar beacon yang terdeteksi.
   */
  public selectPrimaryBeacon(candidates: BeaconCandidate[], now: number = Date.now()): BeaconCandidate | null {
    if (!candidates || candidates.length === 0) {
      return null;
    }

    if (candidates.length === 1) {
      return candidates[0];
    }

    let bestCandidate: BeaconCandidate = candidates[0];
    let highestScore = -Infinity;

    for (const candidate of candidates) {
      // 1. Kriteria Bahaya (Danger Score: 1.0 jika bahaya, 0.0 jika umum)
      const dangerScore = candidate.isDanger ? 1.0 : 0.0;

      // 2. Kriteria Kekuatan RSSI (Normalisasi rentang -90 dBm s/d -50 dBm ke 0.0 - 1.0)
      const clampedRssi = Math.min(Math.max(candidate.rssi, -90), -50);
      const rssiScore = (clampedRssi - (-90)) / (-50 - (-90));

      // 3. Kriteria Tren Pergerakan (Approaching bernilai 1.0, Stationary 0.5, Departing 0.1)
      let trendScore = 0.3;
      if (candidate.intent === 'APPROACHING') {
        trendScore = 1.0;
      } else if (candidate.intent === 'STATIONARY') {
        trendScore = 0.5;
      } else if (candidate.intent === 'DEPARTING') {
        trendScore = 0.1;
      }

      // 4. Kriteria Kesegaran Cooldown (Semakin lama belum dibacakan, skor semakin tinggi)
      const elapsedMs = now - candidate.lastSpokenTime;
      const freshnessScore = Math.min(elapsedMs / 30000.0, 1.0); // Jenuh pada 30 detik

      // Total Skor Berbobot (SAW)
      const totalScore = 
        (this.dangerWeight * dangerScore) +
        (this.rssiWeight * rssiScore) +
        (this.trendWeight * trendScore) +
        (this.freshnessWeight * freshnessScore);

      if (totalScore > highestScore) {
        highestScore = totalScore;
        bestCandidate = candidate;
      }
    }

    return bestCandidate;
  }
}
