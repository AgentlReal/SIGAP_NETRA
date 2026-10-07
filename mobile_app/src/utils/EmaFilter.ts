/**
 * Exponential Moving Average (EMA) Filter
 * 
 * Digunakan untuk meredam fluktuasi sinyal RSSI Bluetooth yang rentan
 * terhadap gangguan lingkungan (pantulan dinding, pergerakan manusia, dll).
 */

export class EmaFilter {
  protected alpha: number;
  protected currentValue: number | null;

  /**
   * @param alpha Nilai antara 0 dan 1.
   * Semakin mendekati 1, semakin cepat merespons nilai baru (kurang halus).
   * Semakin mendekati 0, semakin halus tapi lebih lambat merespons perubahan (lag).
   */
  constructor(alpha: number = 0.3) {
    this.alpha = alpha;
    this.currentValue = null;
  }

  /**
   * Menambahkan sampel RSSI baru dan mengembalikan nilai yang sudah difilter.
   */
  public filter(newValue: number): number {
    if (this.currentValue === null) {
      this.currentValue = newValue;
    } else {
      this.currentValue = (this.alpha * newValue) + ((1 - this.alpha) * this.currentValue);
    }
    return this.currentValue;
  }

  /**
   * Mereset filter (misalnya saat out of range terlalu lama).
   */
  public reset(): void {
    this.currentValue = null;
  }

  public getCurrentValue(): number | null {
    return this.currentValue;
  }
}

/**
 * Adaptive Exponential Moving Average (Adaptive EMA)
 * 
 * Menyesuaikan koefisien smoothing alpha secara dinamis berdasarkan
 * deviasi sesaat (|newValue - currentValue|). Membantu aplikasi merespons
 * pergerakan cepat pengguna (mengurangi lag) sekaligus tetap halus saat pengguna diam.
 */
export class AdaptiveEmaFilter extends EmaFilter {
  private baseAlpha: number;
  private tau: number; // Skala sensitivitas transisi

  constructor(baseAlpha: number = 0.25, tau: number = 8.0) {
    super(baseAlpha);
    this.baseAlpha = baseAlpha;
    this.tau = tau;
  }

  public override filter(newValue: number): number {
    if (this.currentValue === null) {
      this.currentValue = newValue;
      return this.currentValue;
    }

    const delta = Math.abs(newValue - this.currentValue);
    // alpha_t = baseAlpha + (1 - baseAlpha) * (1 - exp(-delta / tau))
    const dynamicAlpha = this.baseAlpha + (1 - this.baseAlpha) * (1 - Math.exp(-delta / this.tau));
    
    this.currentValue = (dynamicAlpha * newValue) + ((1 - dynamicAlpha) * this.currentValue);
    return this.currentValue;
  }
}
