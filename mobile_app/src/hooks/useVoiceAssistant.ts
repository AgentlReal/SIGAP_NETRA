/**
 * Hook useVoiceAssistant
 *
 * Mengelola siklus interaksi asisten suara interaktif 100% on-device:
 * 1. expo-speech-recognition (STT offline id-ID) + grace delay anti-tabrakan TalkBack
 * 2. VoiceQueryService (NLP rule-based + arah relatif kompas / 8-mata angin)
 * 3. SpeechCoordinator / expo-speech (TTS output bahasa Indonesia)
 * 4. expo-haptics (feedback getaran multimodal)
 */

import * as Haptics from 'expo-haptics';
import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
} from 'expo-speech-recognition';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';
import { speechCoordinator } from '../services/SpeechCoordinator';
import { VoiceQueryResult, VoiceQueryService } from '../services/VoiceQueryService';

export type VoiceAssistantStatus = 'idle' | 'listening' | 'processing' | 'speaking';

export interface VoiceAssistantOptions {
  userHeadingDegrees?: number | null;
  activeDistanceText?: string | null;
}

const SPEECH_LANG = 'id-ID';
const CONTEXTUAL_HINTS = [
  'di mana saya',
  'ulangi',
  'ada bahaya',
  'landmark terdekat',
  'semua landmark',
  'fasilitas',
  'toilet',
  'tangga turun',
  'pintu utama',
  'ruang kelas 101',
  'kantin',
];

const TALKBACK_GRACE_MS = 350;
const STANDARD_GRACE_MS = 120;

export function useVoiceAssistant(
  activeBeaconId: string | null,
  options: VoiceAssistantOptions = {},
) {
  const [status, setStatus] = useState<VoiceAssistantStatus>('idle');
  const [transcript, setTranscript] = useState<string | null>(null);
  const [response, setResponse] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<VoiceQueryResult | null>(null);

  const queryServiceRef = useRef(new VoiceQueryService());
  const activeBeaconIdRef = useRef<string | null>(activeBeaconId);
  const optionsRef = useRef<VoiceAssistantOptions>(options);
  const screenReaderEnabledRef = useRef<boolean>(false);
  const micDelayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    activeBeaconIdRef.current = activeBeaconId;
  }, [activeBeaconId]);

  useEffect(() => {
    optionsRef.current = options;
  }, [options]);

  // Pantau apakah TalkBack / VoiceOver sedang aktif di OS
  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isScreenReaderEnabled()
      .then((enabled) => {
        if (mounted) screenReaderEnabledRef.current = enabled;
      })
      .catch(() => {});

    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', (enabled) => {
      screenReaderEnabledRef.current = enabled;
    });

    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);

  /**
   * Membacakan kalimat via SpeechCoordinator dengan pengawasan status speaking -> idle.
   */
  const speakResponse = useCallback((message: string, skipHistory = false) => {
    const spoke = speechCoordinator.speak(message, {
      priority: 'ASSISTANT',
      language: SPEECH_LANG,
      skipHistory,
      onStart: () => setStatus('speaking'),
      onDone: () => setStatus('idle'),
      onStopped: () => setStatus('idle'),
      onError: () => setStatus('idle'),
    });

    if (!spoke) {
      setStatus('idle');
    }
  }, []);

  /**
   * Memproses teks pertanyaan melalui VoiceQueryService lalu membacakan respons.
   */
  const executeQuery = useCallback(
    (rawText: string) => {
      setTranscript(rawText);
      setStatus('processing');

      const currentOpts = optionsRef.current;
      const result = queryServiceRef.current.processQuery(
        rawText,
        activeBeaconIdRef.current,
        {
          userHeadingDegrees: currentOpts.userHeadingDegrees,
          activeDistanceText: currentOpts.activeDistanceText,
          lastSpokenText: speechCoordinator.getLastSpokenText(),
        },
      );
      setResponse(result.response);
      setLastResult(result);

      if (result.success) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } else {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      }

      speakResponse(result.response, !result.success);
    },
    [speakResponse],
  );

  // --- Event listener STT ---
  useSpeechRecognitionEvent('start', () => {
    speechCoordinator.setMicListening(true);
    setStatus('listening');
  });

  useSpeechRecognitionEvent('end', () => {
    speechCoordinator.setMicListening(false);
    setStatus((prev) => (prev === 'listening' ? 'idle' : prev));
  });

  useSpeechRecognitionEvent('result', (event) => {
    if (!event.isFinal) return;
    const text = event.results?.[0]?.transcript?.trim();
    if (!text) return;

    speechCoordinator.setMicListening(false);
    executeQuery(text);
  });

  useSpeechRecognitionEvent('nomatch', () => {
    speechCoordinator.setMicListening(false);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    const msg = 'Maaf, suara tidak dapat dikenali. Silakan coba lagi.';
    setResponse(msg);
    speakResponse(msg, true);
  });

  useSpeechRecognitionEvent('error', (event) => {
    speechCoordinator.setMicListening(false);
    if (event.error === 'aborted') {
      setStatus('idle');
      return;
    }

    console.warn('STT Error:', event.error, event.message);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);

    let msg = 'Maaf, suara tidak dapat dikenali. Silakan coba lagi.';
    if (event.error === 'language-not-supported' || event.error === 'service-not-allowed') {
      msg = 'Pengenalan suara offline bahasa Indonesia belum tersedia di perangkat ini.';
    } else if (event.error === 'not-allowed') {
      msg = 'Izin mikrofon ditolak. Tidak dapat menggunakan asisten suara.';
    }

    setResponse(msg);
    speakResponse(msg, true);
  });

  useEffect(() => {
    return () => {
      if (micDelayTimerRef.current) {
        clearTimeout(micDelayTimerRef.current);
        micDelayTimerRef.current = null;
      }
      speechCoordinator.setMicListening(false);
      try {
        ExpoSpeechRecognitionModule.abort();
      } catch {
        // Abaikan jika recognizer tidak aktif
      }
      speechCoordinator.stop();
    };
  }, []);

  /**
   * Memulai perekaman suara offline dengan grace delay agar suara TalkBack tidak terekam.
   */
  const startListening = useCallback(async () => {
    if (micDelayTimerRef.current) {
      clearTimeout(micDelayTimerRef.current);
      micDelayTimerRef.current = null;
    }

    if (speechCoordinator.getCurrentPriority() !== 'DANGER') {
      speechCoordinator.stop();
    }

    try {
      if (
        typeof ExpoSpeechRecognitionModule.isRecognitionAvailable === 'function' &&
        !ExpoSpeechRecognitionModule.isRecognitionAvailable()
      ) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        const msg =
          'Pengenalan suara tidak tersedia di perangkat ini. Gunakan tombol pertanyaan cepat di layar.';
        setResponse(msg);
        speakResponse(msg, true);
        return;
      }

      const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!permission.granted) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        const msg = 'Izin mikrofon ditolak. Tidak dapat menggunakan asisten suara.';
        setResponse(msg);
        speakResponse(msg, true);
        return;
      }

      if (Platform.OS === 'android') {
        try {
          const supported = await ExpoSpeechRecognitionModule.getSupportedLocales({});
          const hasOfflineId = supported.installedLocales?.some((loc) =>
            loc.toLowerCase().startsWith('id'),
          );
          if (supported.installedLocales?.length > 0 && !hasOfflineId) {
            await ExpoSpeechRecognitionModule.androidTriggerOfflineModelDownload({
              locale: SPEECH_LANG,
            });
          }
        } catch {
          // Tetap lanjutkan start() pada perangkat Android versi < 13
        }
      }

      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      setTranscript(null);
      setResponse(null);
      speechCoordinator.setMicListening(true);
      setStatus('listening');

      const delayMs = screenReaderEnabledRef.current ? TALKBACK_GRACE_MS : STANDARD_GRACE_MS;

      micDelayTimerRef.current = setTimeout(() => {
        micDelayTimerRef.current = null;
        try {
          ExpoSpeechRecognitionModule.start({
            lang: SPEECH_LANG,
            interimResults: false,
            maxAlternatives: 1,
            continuous: false,
            requiresOnDeviceRecognition: Platform.OS !== 'web',
            contextualStrings: CONTEXTUAL_HINTS,
            ...(Platform.OS === 'android'
              ? { androidIntentOptions: { EXTRA_PREFER_OFFLINE: true } }
              : {}),
          });
        } catch {
          speechCoordinator.setMicListening(false);
          setStatus('idle');
          const msg = 'Gagal memulai perekaman suara.';
          setResponse(msg);
          speakResponse(msg, true);
        }
      }, delayMs);
    } catch {
      speechCoordinator.setMicListening(false);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      const msg = 'Gagal mengaktifkan mikrofon pengenalan suara.';
      setResponse(msg);
      speakResponse(msg, true);
    }
  }, [speakResponse]);

  /**
   * Memproses input pertanyaan teks secara langsung (Quick Prompts).
   */
  const processTextInput = useCallback(
    (text: string) => {
      if (speechCoordinator.getCurrentPriority() !== 'DANGER') {
        speechCoordinator.stop();
      }
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      executeQuery(text);
    },
    [executeQuery],
  );

  /**
   * Menghentikan perekaman STT maupun pembacaan TTS yang sedang berlangsung.
   */
  const stopAssistant = useCallback(() => {
    if (micDelayTimerRef.current) {
      clearTimeout(micDelayTimerRef.current);
      micDelayTimerRef.current = null;
    }
    speechCoordinator.setMicListening(false);
    try {
      ExpoSpeechRecognitionModule.abort();
    } catch {
      // Abaikan jika tidak sedang merekam
    }
    speechCoordinator.stop();
    setStatus('idle');
  }, []);

  return {
    status,
    transcript,
    response,
    lastResult,
    startListening,
    processTextInput,
    stopAssistant,
  };
}
