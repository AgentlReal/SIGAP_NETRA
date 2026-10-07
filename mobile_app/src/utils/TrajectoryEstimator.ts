/**
 * Sliding Window Trajectory Slope Estimator
 * 
 * Menggunakan regresi linier kuadrat terkecil (OLS) pada jendela waktu singkat
 * untuk menentukan apakah pengguna sedang bergerak mendekati beacon, menjauhi beacon,
 * atau berada dalam keadaan relatif stasioner.
 */

export type MotionIntent = 'APPROACHING' | 'DEPARTING' | 'STATIONARY' | 'UNKNOWN';

export interface TrajectoryResult {
  slope: number; // dBm per detik
  intent: MotionIntent;
  confidence: number;
}

interface DataPoint {
  timeSec: number;
  rssi: number;
}

export class TrajectoryEstimator {
  private windowSize: number;
  private buffer: DataPoint[];
  private slopeThreshold: number; // ambang batas sensitivitas dalam dBm/s

  constructor(windowSize: number = 8, slopeThreshold: number = 0.8) {
    this.windowSize = windowSize;
    this.buffer = [];
    this.slopeThreshold = slopeThreshold;
  }

  /**
   * Menambahkan sampel baru dengan timestamp
   */
  public addSample(rssi: number, timestampMs: number = Date.now()): TrajectoryResult {
    const timeSec = timestampMs / 1000.0;
    this.buffer.push({ timeSec, rssi });

    if (this.buffer.length > this.windowSize) {
      this.buffer.shift();
    }

    if (this.buffer.length < 4) {
      return { slope: 0, intent: 'UNKNOWN', confidence: 0 };
    }

    // Hitung rata-rata waktu dan rata-rata RSSI
    let sumT = 0;
    let sumR = 0;
    const n = this.buffer.length;

    for (let i = 0; i < n; i++) {
      sumT += this.buffer[i].timeSec;
      sumR += this.buffer[i].rssi;
    }

    const meanT = sumT / n;
    const meanR = sumR / n;

    // Hitung OLS slope beta
    let numerator = 0;
    let denominator = 0;

    for (let i = 0; i < n; i++) {
      const dt = this.buffer[i].timeSec - meanT;
      const dr = this.buffer[i].rssi - meanR;
      numerator += dt * dr;
      denominator += dt * dt;
    }

    if (denominator === 0) {
      return { slope: 0, intent: 'STATIONARY', confidence: 0 };
    }

    const slope = numerator / denominator; // dBm / detik

    let intent: MotionIntent = 'STATIONARY';
    if (slope > this.slopeThreshold) {
      intent = 'APPROACHING';
    } else if (slope < -this.slopeThreshold) {
      intent = 'DEPARTING';
    }

    // Skor keyakinan sederhana berbasis ukuran buffer terisi
    const confidence = Math.min(this.buffer.length / this.windowSize, 1.0);

    return { slope, intent, confidence };
  }

  public reset(): void {
    this.buffer = [];
  }
}

