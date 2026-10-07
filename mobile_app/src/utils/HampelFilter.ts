/**
 * Hampel Identifier & Rolling Median Filter
 * 
 * Digunakan untuk mendeteksi dan mengeliminasi outlier/spurious packet
 * pada sinyal RSSI BLE akibat interferensi sementara (Wi-Fi burst, pantulan logam).
 */
export class HampelFilter {
  private windowSize: number;
  private buffer: number[];
  private thresholdMultiplier: number;

  /**
   * @param windowSize Jumlah sampel pada jendela geser (disarankan ganjil, misal 5 atau 7).
   * @param thresholdMultiplier Faktor pengali MAD (umumnya 3.0).
   */
  constructor(windowSize: number = 7, thresholdMultiplier: number = 3.0) {
    this.windowSize = windowSize;
    this.buffer = [];
    this.thresholdMultiplier = thresholdMultiplier;
  }

  /**
   * Menambahkan sampel baru dan mengembalikan nilai yang telah disanitasi dari outlier.
   */
  public filter(newValue: number): number {
    this.buffer.push(newValue);
    if (this.buffer.length > this.windowSize) {
      this.buffer.shift();
    }

    // Jika sampel belum cukup untuk kalkulasi statistik, kembalikan nilai apa adanya
    if (this.buffer.length < 3) {
      return newValue;
    }

    const sorted = [...this.buffer].sort((a, b) => a - b);
    const midIndex = Math.floor(sorted.length / 2);
    const median = sorted.length % 2 === 0
      ? (sorted[midIndex - 1] + sorted[midIndex]) / 2
      : sorted[midIndex];

    // Hitung deviasi absolut terhadap median
    const deviations = this.buffer.map((val) => Math.abs(val - median));
    deviations.sort((a, b) => a - b);
    const madIndex = Math.floor(deviations.length / 2);
    const mad = deviations.length % 2 === 0
      ? (deviations[madIndex - 1] + deviations[madIndex]) / 2
      : deviations[madIndex];

    // Standar deviasi estimasi (1.4826 * MAD untuk distribusi normal)
    const threshold = this.thresholdMultiplier * 1.4826 * (mad || 1.0);

    // Evaluasi outlier pada sampel terbaru
    if (Math.abs(newValue - median) > threshold) {
      // Sampel adalah outlier liar, ganti dengan nilai median
      return median;
    }

    return newValue;
  }

  public reset(): void {
    this.buffer = [];
  }
}

