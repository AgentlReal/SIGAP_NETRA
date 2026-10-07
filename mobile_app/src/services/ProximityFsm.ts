/**
 * Proximity Finite State Machine (FSM) dengan Schmitt Trigger / Dual-Threshold Hysteresis
 * 
 * Mencegah efek chattering (osilasi cepat antar state di garis batas threshold).
 */

export type ProximityState = 'OUT_OF_RANGE' | 'APPROACHING' | 'NEAR_ARRIVED';

export interface FsmConfig {
  /** Ambang batas masuk ke zona NEAR (misal -70 dBm) */
  nearEnterThreshold?: number;
  /** Ambang batas keluar dari zona NEAR kembali ke APPROACHING (misal -76 dBm) */
  nearExitThreshold?: number;
  /** Ambang batas minimal terdeteksi APPROACHING (misal -85 dBm) */
  approachThreshold?: number;
  /** Jumlah sampel konfirmasi berturut-turut untuk transisi */
  confirmationSamples?: number;
}

export interface FsmTransitionResult {
  previousState: ProximityState;
  currentState: ProximityState;
  stateChanged: boolean;
  isTriggerArrival: boolean; // True jika baru saja beralih masuk ke NEAR_ARRIVED
}

export class ProximityFsm {
  private currentState: ProximityState;
  private nearEnterThreshold: number;
  private nearExitThreshold: number;
  private approachThreshold: number;
  private confirmationSamples: number;
  
  private pendingState: ProximityState | null;
  private pendingCount: number;

  constructor(config: FsmConfig = {}) {
    this.currentState = 'OUT_OF_RANGE';
    this.nearEnterThreshold = config.nearEnterThreshold ?? -72;
    this.nearExitThreshold = config.nearExitThreshold ?? -78;
    this.approachThreshold = config.approachThreshold ?? -86;
    this.confirmationSamples = config.confirmationSamples ?? 2;
    
    this.pendingState = null;
    this.pendingCount = 0;
  }

  /**
   * Mengevaluasi sampel RSSI terfilter dan memperbarui state dengan kontrol histeresis
   */
  public update(smoothedRssi: number): FsmTransitionResult {
    let candidateState: ProximityState;

    if (this.currentState === 'NEAR_ARRIVED') {
      // Histeresis keluar: harus turun drastis di bawah nearExitThreshold untuk keluar
      if (smoothedRssi < this.approachThreshold) {
        candidateState = 'OUT_OF_RANGE';
      } else if (smoothedRssi < this.nearExitThreshold) {
        candidateState = 'APPROACHING';
      } else {
        candidateState = 'NEAR_ARRIVED';
      }
    } else {
      // Transisi dari OUT_OF_RANGE atau APPROACHING
      if (smoothedRssi >= this.nearEnterThreshold) {
        candidateState = 'NEAR_ARRIVED';
      } else if (smoothedRssi >= this.approachThreshold) {
        candidateState = 'APPROACHING';
      } else {
        candidateState = 'OUT_OF_RANGE';
      }
    }

    const previousState = this.currentState;
    let stateChanged = false;
    let isTriggerArrival = false;

    // Evaluasi mekanisme konfirmasi multi-sampel
    if (candidateState === this.currentState) {
      this.pendingState = null;
      this.pendingCount = 0;
    } else {
      if (this.pendingState === candidateState) {
        this.pendingCount += 1;
      } else {
        this.pendingState = candidateState;
        this.pendingCount = 1;
      }

      // Transisi disahkan jika jumlah konfirmasi tercapai
      if (this.pendingCount >= this.confirmationSamples) {
        this.currentState = candidateState;
        stateChanged = true;
        if (previousState !== 'NEAR_ARRIVED' && candidateState === 'NEAR_ARRIVED') {
          isTriggerArrival = true;
        }
        this.pendingState = null;
        this.pendingCount = 0;
      }
    }

    return {
      previousState,
      currentState: this.currentState,
      stateChanged,
      isTriggerArrival,
    };
  }

  public getCurrentState(): ProximityState {
    return this.currentState;
  }

  public reset(): void {
    this.currentState = 'OUT_OF_RANGE';
    this.pendingState = null;
    this.pendingCount = 0;
  }
}

