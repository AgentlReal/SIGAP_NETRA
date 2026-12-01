import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, AppState, AppStateStatus, Platform, Vibration } from 'react-native';
import landmarksData from '../data/landmarks.json';
import { BeaconArbiter, BeaconCandidate } from '../services/BeaconArbiter';
import { BleScanErrorReason, bleScanner } from '../services/BleScanner';
import { ProximityFsm, ProximityState } from '../services/ProximityFsm';
import { speechCoordinator } from '../services/SpeechCoordinator';
import { parseAltBeaconManufacturerData } from '../utils/AltBeaconParser';
import { AdaptiveEmaFilter } from '../utils/EmaFilter';
import { HampelFilter } from '../utils/HampelFilter';
import { PathLossEstimator } from '../utils/PathLossEstimator';
import { MotionIntent, TrajectoryEstimator } from '../utils/TrajectoryEstimator';

export type NavigationStopReason = 'initial' | 'user_paused' | 'error';

interface LandmarkInfo {
  name: string;
  description: string;
  isDanger: boolean;
  aliases?: string[];
  position?: { x: number; y: number };
}

type LandmarkMap = Record<string, LandmarkInfo>;
const landmarks: LandmarkMap = landmarksData;

// Konfigurasi Interval & Cooldown
const COOLDOWN_MS = 20000; // 20 detik debounce per beacon (NEAR_ARRIVED)
const EARLY_DANGER_COOLDOWN_MS = 15000; // 15 detik debounce peringatan dini bahaya (APPROACHING)
const OUT_OF_RANGE_TIMEOUT_MS = 6000; // 6 detik tanpa paket -> reset beacon
const EVALUATION_INTERVAL_MS = 1000; // Siklus evaluasi multi-beacon arbiter

interface BeaconSnapshot {
  rssi: number;
  distance: number;
  state: ProximityState;
  intent: MotionIntent;
  timestamp: number;
}

export function useProximityEngine(speechRate: number = 1.0, disableAutoStart: boolean = false) {
  const [isScanning, setIsScanning] = useState(false);
  const [stopReason, setStopReason] = useState<NavigationStopReason>('initial');
  const [statusText, setStatusText] = useState(() =>
    Platform.OS === 'web' || disableAutoStart ? 'Siap Memindai' : 'Menyiapkan Pemindaian...',
  );
  const [activeBeaconId, setActiveBeaconId] = useState<string | null>(null);
  const [activeLandmark, setActiveLandmark] = useState<string | null>(null);
  const [activeDistance, setActiveDistance] = useState<string | null>(null);
  const [activeDistanceNumeric, setActiveDistanceNumeric] = useState<number | null>(null);
  const [isDanger, setIsDanger] = useState<boolean>(false);
  const [motionIntent, setMotionIntent] = useState<MotionIntent>('UNKNOWN');

  // Sinkronkan kecepatan bicara ke koordinator audio
  useEffect(() => {
    speechCoordinator.setDefaultRate(speechRate);
  }, [speechRate]);

  // Instance Filter & Estimator per Beacon ID
  const hampelFiltersRef = useRef<Record<string, HampelFilter>>({});
  const emaFiltersRef = useRef<Record<string, AdaptiveEmaFilter>>({});
  const trajectoryEstimatorsRef = useRef<Record<string, TrajectoryEstimator>>({});
  const proximityFsmsRef = useRef<Record<string, ProximityFsm>>({});

  // Instance Utilitas Global
  const pathLossEstimatorRef = useRef<PathLossEstimator>(
    new PathLossEstimator({ pathLossExponent: 2.6 }),
  );
  const arbiterRef = useRef<BeaconArbiter>(new BeaconArbiter());

  // State Riwayat & Snapshot Aktif
  const latestSamplesRef = useRef<Record<string, BeaconSnapshot>>({});
  const cooldownRef = useRef<Record<string, number>>({});
  const earlyDangerCooldownRef = useRef<Record<string, number>>({});
  const approachingHapticRef = useRef<Record<string, boolean>>({});
  const lastPacketSeenRef = useRef<number>(0);
  const arbiterTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Guard untuk auto-start & AppState resume
  const isStartingRef = useRef<boolean>(false);
  const isScanningRef = useRef<boolean>(false);
  const stopReasonRef = useRef<NavigationStopReason>('initial');
  const lastErrorReasonRef = useRef<BleScanErrorReason | null>(null);
  const hasAutoStartedRef = useRef<boolean>(false);
  const appStateRef = useRef<AppStateStatus>(AppState.currentState);

  const activeBeaconRef = useRef<{
    isScanning: boolean;
    beaconId: string | null;
    distanceText: string | null;
  }>({ isScanning: false, beaconId: null, distanceText: null });

  useEffect(() => {
    isScanningRef.current = isScanning;
    activeBeaconRef.current = {
      isScanning,
      beaconId: activeBeaconId,
      distanceText: activeDistance,
    };
  }, [isScanning, activeBeaconId, activeDistance]);

  useEffect(() => {
    stopReasonRef.current = stopReason;
  }, [stopReason]);

  const clearActiveLandmark = useCallback(() => {
    setActiveBeaconId(null);
    setActiveLandmark(null);
    setActiveDistance(null);
    setActiveDistanceNumeric(null);
    setIsDanger(false);
    setMotionIntent('UNKNOWN');
  }, []);

  const resetAllSignalProcessors = useCallback(() => {
    hampelFiltersRef.current = {};
    emaFiltersRef.current = {};
    trajectoryEstimatorsRef.current = {};
    proximityFsmsRef.current = {};
    latestSamplesRef.current = {};
    approachingHapticRef.current = {};
    lastPacketSeenRef.current = 0;
  }, []);

  const stopInternal = useCallback(
    (announceStop: boolean, reason: NavigationStopReason) => {
      bleScanner.stopScanning();
      if (arbiterTimerRef.current) {
        clearInterval(arbiterTimerRef.current);
        arbiterTimerRef.current = null;
      }

      isScanningRef.current = false;
      stopReasonRef.current = reason;
      setIsScanning(false);
      setStopReason(reason);
      setStatusText(reason === 'user_paused' ? 'Navigasi Dijeda' : 'Navigasi Dihentikan');
      clearActiveLandmark();
      resetAllSignalProcessors();

      if (announceStop) {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        speechCoordinator.speak('Navigasi dijeda.', {
          priority: 'NAVIGATION',
          language: 'id-ID',
          skipHistory: true,
        });
      } else {
        speechCoordinator.stop();
      }
    },
    [clearActiveLandmark, resetAllSignalProcessors],
  );

  const stopNavigation = useCallback(() => {
    stopInternal(true, 'user_paused');
  }, [stopInternal]);

  /**
   * Pemicu feedback audio TTS dan getaran haptik pada zona NEAR_ARRIVED
   */
  const triggerFeedback = useCallback((id: string, distanceStr: string) => {
    const landmark = landmarks[id];
    if (!landmark) return;

    const now = Date.now();
    const lastTriggered = cooldownRef.current[id] || 0;

    if (now - lastTriggered < COOLDOWN_MS) {
      return;
    }

    let speechText = landmark.description;
    if (speechText.includes('{distance}')) {
      speechText = speechText.replace('{distance}', distanceStr);
    }

    const spoke = speechCoordinator.speak(speechText, {
      priority: landmark.isDanger ? 'DANGER' : 'NAVIGATION',
      language: 'id-ID',
    });

    if (spoke) {
      cooldownRef.current[id] = now;
      if (landmark.isDanger) {
        if (Platform.OS !== 'web') {
          Vibration.vibrate([0, 220, 100, 220]);
        }
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      } else {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    }
  }, []);

  /**
   * Peringatan dini zona APPROACHING (khusus bahaya + haptik ringan suar normal)
   */
  const triggerApproachingFeedback = useCallback((id: string, landmark: LandmarkInfo) => {
    const now = Date.now();

    if (landmark.isDanger) {
      const lastEarly = earlyDangerCooldownRef.current[id] || 0;
      if (now - lastEarly < EARLY_DANGER_COOLDOWN_MS) {
        return;
      }

      const spoke = speechCoordinator.speak(
        `Hati-hati, mendekati area bahaya ${landmark.name}.`,
        {
          priority: 'DANGER',
          language: 'id-ID',
        },
      );

      if (spoke) {
        earlyDangerCooldownRef.current[id] = now;
        if (Platform.OS !== 'web') {
          Vibration.vibrate([0, 140, 90, 140]);
        }
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
      }
      return;
    }

    if (!approachingHapticRef.current[id]) {
      approachingHapticRef.current[id] = true;
      Haptics.selectionAsync();
    }
  }, []);

  /**
   * Memutar ulang info landmark aktif secara manual (ketuk kartu untuk dengar ulang)
   */
  const replayActiveLandmark = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const current = activeBeaconRef.current;

    if (!current.isScanning) {
      const pausedMsg =
        stopReasonRef.current === 'user_paused'
          ? 'Navigasi sedang dijeda. Ketuk tombol Lanjutkan di kiri bawah untuk memindai kembali.'
          : 'Pemindaian belum aktif. Ketuk tombol Coba Lagi di kiri bawah layar.';
      speechCoordinator.speak(pausedMsg, {
        priority: 'ASSISTANT',
        language: 'id-ID',
        skipHistory: true,
      });
      return;
    }

    if (!current.beaconId || !landmarks[current.beaconId]) {
      speechCoordinator.speak(
        'Masih memindai lingkungan. Belum ada suar landmark terdeteksi di sekitar Anda.',
        {
          priority: 'ASSISTANT',
          language: 'id-ID',
          skipHistory: true,
        },
      );
      return;
    }

    const landmark = landmarks[current.beaconId];
    const distLabel = current.distanceText ?? 'dekat';
    let desc = landmark.description;
    if (desc.includes('{distance}')) {
      desc = desc.replace('{distance}', distLabel);
    }

    const prefix = landmark.isDanger ? 'Peringatan bahaya: ' : '';
    const replayText = `${prefix}${landmark.name}, jarak ${distLabel}. ${desc}`;
    speechCoordinator.speak(replayText, {
      priority: landmark.isDanger ? 'DANGER' : 'ASSISTANT',
      language: 'id-ID',
    });
  }, []);

  /**
   * Siklus periodik evaluasi arbitrase spasial (MCDM Multi-Beacon Arbiter)
   */
  const evaluateActiveCandidates = useCallback(() => {
    const now = Date.now();

    for (const [beaconId, snapshot] of Object.entries(latestSamplesRef.current)) {
      if (now - snapshot.timestamp > OUT_OF_RANGE_TIMEOUT_MS) {
        delete latestSamplesRef.current[beaconId];
        delete approachingHapticRef.current[beaconId];
        hampelFiltersRef.current[beaconId]?.reset();
        emaFiltersRef.current[beaconId]?.reset();
        trajectoryEstimatorsRef.current[beaconId]?.reset();
        proximityFsmsRef.current[beaconId]?.reset();
      }
    }

    if (lastPacketSeenRef.current > 0 && now - lastPacketSeenRef.current > OUT_OF_RANGE_TIMEOUT_MS) {
      clearActiveLandmark();
      return;
    }

    const candidates: BeaconCandidate[] = [];

    for (const [beaconId, snapshot] of Object.entries(latestSamplesRef.current)) {
      if (now - snapshot.timestamp > 5000) continue;

      if (snapshot.state === 'NEAR_ARRIVED' || snapshot.state === 'APPROACHING') {
        const landmark = landmarks[beaconId];
        if (!landmark) continue;

        candidates.push({
          beaconId,
          name: landmark.name,
          rssi: snapshot.rssi,
          isDanger: landmark.isDanger,
          intent: snapshot.intent,
          lastSpokenTime: cooldownRef.current[beaconId] || 0,
        });
      }
    }

    if (candidates.length === 0) {
      clearActiveLandmark();
      return;
    }

    const winner = arbiterRef.current.selectPrimaryBeacon(candidates, now);
    if (!winner) {
      clearActiveLandmark();
      return;
    }

    const winnerSnapshot = latestSamplesRef.current[winner.beaconId];
    if (!winnerSnapshot) {
      clearActiveLandmark();
      return;
    }

    const spokenDistance = pathLossEstimatorRef.current.formatSpokenDistance(
      winnerSnapshot.distance,
    );

    const winnerLandmark = landmarks[winner.beaconId];
    setActiveBeaconId(winner.beaconId);
    setActiveLandmark(winner.name);
    setActiveDistance(spokenDistance);
    setActiveDistanceNumeric(winnerSnapshot.distance);
    setIsDanger(winnerLandmark?.isDanger ?? false);
    setMotionIntent(winnerSnapshot.intent);

    if (winnerSnapshot.state === 'NEAR_ARRIVED') {
      triggerFeedback(winner.beaconId, spokenDistance);
    } else if (winnerSnapshot.state === 'APPROACHING' && winnerLandmark) {
      triggerApproachingFeedback(winner.beaconId, winnerLandmark);
    }
  }, [clearActiveLandmark, triggerApproachingFeedback, triggerFeedback]);

  const reportErrorState = useCallback(
    async (reason: BleScanErrorReason, message: string, useScreenReaderQueue = false) => {
      if (arbiterTimerRef.current) {
        clearInterval(arbiterTimerRef.current);
        arbiterTimerRef.current = null;
      }

      isScanningRef.current = false;
      stopReasonRef.current = 'error';
      lastErrorReasonRef.current = reason;
      setIsScanning(false);
      setStopReason('error');
      setStatusText(message);
      clearActiveLandmark();
      resetAllSignalProcessors();

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);

      if (useScreenReaderQueue) {
        const srEnabled = await AccessibilityInfo.isScreenReaderEnabled().catch(() => false);
        if (srEnabled) {
          AccessibilityInfo.announceForAccessibility(message);
          return;
        }
      }

      speechCoordinator.speak(message, {
        priority: 'DANGER',
        language: 'id-ID',
        skipHistory: true,
      });
    },
    [clearActiveLandmark, resetAllSignalProcessors],
  );

  const handleScanError = useCallback(
    (reason: BleScanErrorReason, message: string) => {
      reportErrorState(reason, message, false);
    },
    [reportErrorState],
  );

  const startNavigation = useCallback(
    async (options?: { isAutoStart?: boolean }) => {
      const isAutoStart = Boolean(options && 'isAutoStart' in options && options.isAutoStart);
      if (isStartingRef.current || isScanningRef.current) {
        return;
      }

      isStartingRef.current = true;
      try {
        setStatusText('Meminta Izin Bluetooth & Lokasi...');
        const permResult = await bleScanner.requestPermissionsDetailed();
        if (!permResult.granted) {
          const message = permResult.message ?? 'Izin Ditolak. Tidak dapat memulai navigasi.';
          await reportErrorState(
            permResult.reason ?? 'PERMISSION_DENIED',
            message,
            isAutoStart,
          );
          return;
        }

        resetAllSignalProcessors();

        const started = await bleScanner.startScanning(
          (device) => {
            if (!device.manufacturerData) return;

            const parsed = parseAltBeaconManufacturerData(device.manufacturerData);
            if (!parsed) return;

            if (!landmarks[parsed.beaconId]) return;

            const rawRssi = device.rssi;
            if (rawRssi === null) return;

            const now = Date.now();
            lastPacketSeenRef.current = now;

            const { beaconId, txPower } = parsed;

            if (!hampelFiltersRef.current[beaconId]) {
              hampelFiltersRef.current[beaconId] = new HampelFilter(7, 3.0);
            }
            if (!emaFiltersRef.current[beaconId]) {
              emaFiltersRef.current[beaconId] = new AdaptiveEmaFilter(0.25, 8.0);
            }
            if (!trajectoryEstimatorsRef.current[beaconId]) {
              trajectoryEstimatorsRef.current[beaconId] = new TrajectoryEstimator(8, 0.8);
            }
            if (!proximityFsmsRef.current[beaconId]) {
              proximityFsmsRef.current[beaconId] = new ProximityFsm({
                nearEnterThreshold: -72,
                nearExitThreshold: -78,
                approachThreshold: -86,
              });
            }

            const cleanRssi = hampelFiltersRef.current[beaconId].filter(rawRssi);
            const smoothedRssi = emaFiltersRef.current[beaconId].filter(cleanRssi);
            const estimatedDistance = pathLossEstimatorRef.current.estimateDistance(
              smoothedRssi,
              txPower,
            );
            const trajectory = trajectoryEstimatorsRef.current[beaconId].addSample(smoothedRssi, now);
            const fsmResult = proximityFsmsRef.current[beaconId].update(smoothedRssi);

            if (fsmResult.currentState === 'OUT_OF_RANGE') {
              delete approachingHapticRef.current[beaconId];
            }

            latestSamplesRef.current[beaconId] = {
              rssi: smoothedRssi,
              distance: estimatedDistance,
              state: fsmResult.currentState,
              intent: trajectory.intent,
              timestamp: now,
            };
          },
          (reason, msg) => {
            reportErrorState(reason, msg, isAutoStart && !isScanningRef.current);
          },
        );

        if (!started) {
          return;
        }

        lastErrorReasonRef.current = null;
        isScanningRef.current = true;
        stopReasonRef.current = 'initial';
        setStopReason('initial');
        setStatusText('Memindai Lingkungan...');
        setIsScanning(true);

        if (arbiterTimerRef.current) clearInterval(arbiterTimerRef.current);
        arbiterTimerRef.current = setInterval(evaluateActiveCandidates, EVALUATION_INTERVAL_MS);

        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

        if (isAutoStart) {
          const srEnabled = await AccessibilityInfo.isScreenReaderEnabled().catch(() => false);
          if (srEnabled) {
            // Antrekan lewat TalkBack/VoiceOver agar tidak bertabrakan saat peluncuran aplikasi
            AccessibilityInfo.announceForAccessibility(
              'SIGAP-NETRA aktif. Langsung memindai lingkungan sekitar.',
            );
          } else {
            speechCoordinator.speak('Navigasi aktif. Memindai lingkungan.', {
              priority: 'NAVIGATION',
              language: 'id-ID',
              skipHistory: true,
            });
          }
        } else {
          speechCoordinator.speak('Navigasi aktif. Memindai lingkungan.', {
            priority: 'NAVIGATION',
            language: 'id-ID',
            skipHistory: true,
          });
        }
      } finally {
        isStartingRef.current = false;
      }
    },
    [evaluateActiveCandidates, reportErrorState, resetAllSignalProcessors],
  );

  // Auto-Start scan saat aplikasi dibuka pada perangkat mobile native
  useEffect(() => {
    if (Platform.OS === 'web' || disableAutoStart) {
      return;
    }

    if (!hasAutoStartedRef.current) {
      hasAutoStartedRef.current = true;
      startNavigation({ isAutoStart: true });
    }
  }, [disableAutoStart, startNavigation]);

  // Coba ulang otomatis saat kembali dari Pengaturan HP jika sebelumnya gagal karena BT/GPS mati
  useEffect(() => {
    if (Platform.OS === 'web' || disableAutoStart) {
      return;
    }

    const sub = AppState.addEventListener('change', (nextState) => {
      const prevState = appStateRef.current;
      appStateRef.current = nextState;

      if (prevState !== 'active' && nextState === 'active') {
        const shouldAutoRetry =
          !isScanningRef.current &&
          !isStartingRef.current &&
          stopReasonRef.current === 'error' &&
          (lastErrorReasonRef.current === 'BLUETOOTH_OFF' ||
            lastErrorReasonRef.current === 'LOCATION_SERVICES_OFF');

        if (shouldAutoRetry) {
          startNavigation({ isAutoStart: true });
        }
      }
    });

    return () => {
      sub.remove();
    };
  }, [disableAutoStart, startNavigation]);

  // Cleanup saat unmount
  useEffect(() => {
    return () => {
      stopInternal(false, 'initial');
    };
  }, [stopInternal]);

  return {
    isScanning,
    stopReason,
    statusText,
    activeBeaconId,
    activeLandmark,
    activeDistance,
    activeDistanceNumeric,
    isDanger,
    motionIntent,
    startNavigation,
    stopNavigation,
    replayActiveLandmark,
    handleScanError,
  };
}
