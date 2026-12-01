import * as Speech from 'expo-speech';

export type SpeechPriority = 'DANGER' | 'NAVIGATION' | 'ASSISTANT';

export interface SpeakOptions {
  priority: SpeechPriority;
  language?: string;
  rate?: number;
  /** Jangan simpan ke riwayat replay bila hanya berupa pesan sistem singkat */
  skipHistory?: boolean;
  onStart?: () => void;
  onDone?: () => void;
  onStopped?: () => void;
  onError?: () => void;
}

/**
 * Koordinator Audio Preemptif (Proses 11)
 *
 * Menjaga agar pengumuman navigasi BLE dan jawaban Asisten Suara tidak saling
 * memotong secara liar:
 * - DANGER selalu preemptive (memutus suara apa pun demi keselamatan fisik).
 * - ASSISTANT memutus pengumuman NAVIGATION biasa agar respons tanya-jawab terdengar jelas.
 * - NAVIGATION dilewati jika mikrofon sedang merekam atau Asisten sedang berbicara.
 */
export class SpeechCoordinator {
  private currentPriority: SpeechPriority | null = null;
  private isListeningMic = false;
  private defaultRate = 1.0;
  private lastSpokenText: string | null = null;
  private activeCallbacks: Pick<SpeakOptions, 'onDone' | 'onStopped' | 'onError'> | null = null;
  private utteranceToken = 0;

  public setMicListening(listening: boolean): void {
    this.isListeningMic = listening;
  }

  public isMicListening(): boolean {
    return this.isListeningMic;
  }

  public setDefaultRate(rate: number): void {
    this.defaultRate = Math.max(0.5, Math.min(2.0, rate));
  }

  public getDefaultRate(): number {
    return this.defaultRate;
  }

  public getLastSpokenText(): string | null {
    return this.lastSpokenText;
  }

  public getCurrentPriority(): SpeechPriority | null {
    return this.currentPriority;
  }

  /**
   * Mengevaluasi apakah permintaan suara baru boleh memotong/dieksekusi saat ini.
   */
  public canSpeak(priority: SpeechPriority): boolean {
    if (priority === 'DANGER') {
      return true;
    }

    if (priority === 'NAVIGATION') {
      if (this.isListeningMic) return false;
      if (this.currentPriority === 'ASSISTANT' || this.currentPriority === 'DANGER') {
        return false;
      }
      return true;
    }

    if (priority === 'ASSISTANT' && this.currentPriority === 'DANGER') {
      return false;
    }

    return true;
  }

  /**
   * Membacakan teks sesuai aturan prioritas audio.
   * Mengembalikan true jika pesan dijadwalkan untuk dibacakan, false jika dilewati.
   */
  public speak(text: string, options: SpeakOptions): boolean {
    const cleanText = text.trim();
    if (!cleanText || !this.canSpeak(options.priority)) {
      return false;
    }

    const token = ++this.utteranceToken;
    const prevCallbacks = this.activeCallbacks;
    this.activeCallbacks = {
      onDone: options.onDone,
      onStopped: options.onStopped,
      onError: options.onError,
    };
    this.currentPriority = options.priority;

    if (!options.skipHistory) {
      this.lastSpokenText = cleanText;
    }

    try {
      Speech.stop();
    } catch {
      // Abaikan jika engine TTS belum aktif
    }

    if (prevCallbacks?.onStopped) {
      prevCallbacks.onStopped();
    }

    options.onStart?.();

    const clearIfCurrent = (cb?: () => void) => {
      if (this.utteranceToken === token) {
        this.currentPriority = null;
        this.activeCallbacks = null;
      }
      cb?.();
    };

    try {
      Speech.speak(cleanText, {
        language: options.language ?? 'id-ID',
        rate: options.rate ?? this.defaultRate,
        onDone: () => clearIfCurrent(options.onDone),
        onStopped: () => clearIfCurrent(options.onStopped),
        onError: () => clearIfCurrent(options.onError),
      });
      return true;
    } catch {
      clearIfCurrent(options.onError);
      return false;
    }
  }

  public stop(): void {
    this.utteranceToken += 1;
    const prevCallbacks = this.activeCallbacks;
    this.currentPriority = null;
    this.activeCallbacks = null;

    try {
      Speech.stop();
    } catch {
      // Abaikan
    }

    prevCallbacks?.onStopped?.();
  }
}

export const speechCoordinator = new SpeechCoordinator();
