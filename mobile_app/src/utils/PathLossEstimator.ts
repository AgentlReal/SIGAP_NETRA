/**
 * Log-Distance Path Loss (LDPL) Distance Estimator
 * 
 * Mengonversi nilai sinyal RSSI terfilter dan TxPower menjadi estimasi jarak metrik (meter).
 */

export interface PathLossConfig {
  /** Eksponen redaman lingkungan (indoor koridor tipikal 2.0 - 3.0) */
  pathLossExponent?: number;
  /** Batas minimal jarak (meter) */
  minDistance?: number;
  /** Batas maksimal jarak (meter) */
  maxDistance?: number;
}

export class PathLossEstimator {
  private pathLossExponent: number;
  private minDistance: number;
  private maxDistance: number;

  constructor(config: PathLossConfig = {}) {
    this.pathLossExponent = config.pathLossExponent ?? 2.5;
    this.minDistance = config.minDistance ?? 0.2;
    this.maxDistance = config.maxDistance ?? 30.0;
  }

  /**
   * Menghitung estimasi jarak fisik dalam satuan meter.
   * 
   * @param rssi Nilai RSSI terfilter (dBm)
   * @param txPower Nilai daya acuan pada jarak 1 meter (dBm)
   * @returns Jarak dalam meter
   */
  public estimateDistance(rssi: number, txPower: number = -59): number {
    if (rssi >= 0) {
      return this.minDistance;
    }

    const ratio = (txPower - rssi) / (10 * this.pathLossExponent);
    const rawDistance = Math.pow(10, ratio);

    // Clamp nilai agar berada dalam batas realistis
    return Math.min(Math.max(rawDistance, this.minDistance), this.maxDistance);
  }

  /**
   * Mengonversi jarak desimal menjadi frasa kata yang natural untuk dibacakan oleh TTS
   * ke pengguna tunanetra.
   */
  public formatSpokenDistance(distanceMeter: number): string {
    if (distanceMeter < 1.0) {
      return "kurang dari satu meter";
    }
    const rounded = Math.round(distanceMeter);
    return `sekitar ${rounded} meter`;
  }
}

