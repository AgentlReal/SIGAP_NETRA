/**
 * Exponential Moving Average (EMA) Filter
 * 
 * Digunakan untuk meredam fluktuasi sinyal RSSI Bluetooth yang rentan
 * terhadap gangguan lingkungan (pantulan dinding, pergerakan manusia, dll).
 */

export class EmaFilter {
    private alpha: number;
    private currentValue: number | null;
  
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
  
