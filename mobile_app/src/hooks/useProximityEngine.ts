import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useRef, useState } from 'react';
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
const COOLDOWN_MS = 20000; // 20 detik debounce per beacon
const OUT_OF_RANGE_TIMEOUT_MS = 6000; // 6 detik tanpa paket -> reset beacon
const EVALUATION_INTERVAL_MS = 1000; // Siklus evaluasi multi-beacon arbiter

interface BeaconSnapshot {
  rssi: number;
  distance: number;
  state: ProximityState;
  intent: MotionIntent;
  timestamp: number;
}

export function useProximityEngine() {
  const [isScanning, setIsScanning] = useState(false);
  const [statusText, setStatusText] = useState('Siap Memindai');
  const [activeBeaconId, setActiveBeaconId] = useState<string | null>(null);
  const [activeLandmark, setActiveLandmark] = useState<string | null>(null);
  const [activeDistance, setActiveDistance] = useState<string | null>(null);
  const [activeDistanceNumeric, setActiveDistanceNumeric] = useState<number | null>(null);
  const [isDanger, setIsDanger] = useState<boolean>(false);
  const [motionIntent, setMotionIntent] = useState<MotionIntent>('UNKNOWN');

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
  const lastPacketSeenRef = useRef<number>(0);
  const arbiterTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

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
    lastPacketSeenRef.current = 0;
  }, []);

  const stopNavigation = useCallback(() => {
    bleScanner.stopScanning();
    if (arbiterTimerRef.current) {
      clearInterval(arbiterTimerRef.current);
      arbiterTimerRef.current = null;
    }

    setIsScanning(false);
    setStatusText('Navigasi Dihentikan');
    clearActiveLandmark();
    resetAllSignalProcessors();
    speechCoordinator.stop();
  }, [clearActiveLandmark, resetAllSignalProcessors]);

  useEffect(() => {
    return () => {
      stopNavigation();
    };
  }, [stopNavigation]);

  /**
   * Pemicu feedback audio TTS dan getaran haptik
   */
  const triggerFeedback = useCallback((id: string, distanceStr: string) => {
    const landmark = landmarks[id];
    if (!landmark) return;

    const now = Date.now();
    const lastTriggered = cooldownRef.current[id] || 0;

    // Cek cooldown per beacon
    if (now - lastTriggered < COOLDOWN_MS) {
      return;
    }

    // Resolusi template token (Proses 9: Token Replacement)
    let speechText = landmark.description;
    if (speechText.includes('{distance}')) {
      speechText = speechText.replace('{distance}', distanceStr);
    }

    // Prioritaskan suara bahaya (preemptive) dibanding navigasi biasa
    const spoke = speechCoordinator.speak(speechText, {
      priority: landmark.isDanger ? 'DANGER' : 'NAVIGATION',
      language: 'id-ID',
      rate: 0.9,
    });

    if (spoke) {
      cooldownRef.current[id] = now;
      if (landmark.isDanger) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      } else {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    }
  }, []);

  /**
   * Siklus periodik evaluasi arbitrase spasial (MCDM Multi-Beacon Arbiter)
   */
  const evaluateActiveCandidates = useCallback(() => {
    const now = Date.now();

    // 1. Bersihkan snapshot beacon yang sudah kedaluwarsa (> OUT_OF_RANGE_TIMEOUT_MS)
    for (const [beaconId, snapshot] of Object.entries(latestSamplesRef.current)) {
      if (now - snapshot.timestamp > OUT_OF_RANGE_TIMEOUT_MS) {
        delete latestSamplesRef.current[beaconId];
        hampelFiltersRef.current[beaconId]?.reset();
        emaFiltersRef.current[beaconId]?.reset();
        trajectoryEstimatorsRef.current[beaconId]?.reset();
        proximityFsmsRef.current[beaconId]?.reset();
      }
    }

    // 2. Cek timeout global bila sama sekali tidak ada paket
    if (lastPacketSeenRef.current > 0 && now - lastPacketSeenRef.current > OUT_OF_RANGE_TIMEOUT_MS) {
      clearActiveLandmark();
      return;
    }

    // 3. Kumpulkan kandidat yang berada di zona NEAR_ARRIVED atau APPROACHING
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

    // Jika tidak ada beacon yang berada dalam jangkauan APPROACHING/NEAR, kosongkan landmark aktif
    if (candidates.length === 0) {
      clearActiveLandmark();
      return;
    }

    // 4. Jalankan MCDM Arbiter (Proses 6)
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

    // 5. Jika kandidat pemenang berada di zona NEAR_ARRIVED, picu suara TTS
    if (winnerSnapshot.state === 'NEAR_ARRIVED') {
      triggerFeedback(winner.beaconId, spokenDistance);
    }
  }, [clearActiveLandmark, triggerFeedback]);

  const handleScanError = useCallback(
    (_reason: BleScanErrorReason, message: string) => {
      if (arbiterTimerRef.current) {
        clearInterval(arbiterTimerRef.current);
        arbiterTimerRef.current = null;
      }
      setIsScanning(false);
      setStatusText(message);
      clearActiveLandmark();
      resetAllSignalProcessors();

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      speechCoordinator.speak(message, {
        priority: 'DANGER',
        language: 'id-ID',
        rate: 0.9,
      });
    },
    [clearActiveLandmark, resetAllSignalProcessors],
  );

  const startNavigation = useCallback(async () => {
    setStatusText('Meminta Izin Bluetooth & Lokasi...');
    const permResult = await bleScanner.requestPermissionsDetailed();
    if (!permResult.granted) {
      const message = permResult.message ?? 'Izin Ditolak. Tidak dapat memulai navigasi.';
      setIsScanning(false);
      setStatusText(message);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      speechCoordinator.speak(message, {
        priority: 'DANGER',
        language: 'id-ID',
        rate: 0.9,
      });
      return;
    }

    resetAllSignalProcessors();

    const started = await bleScanner.startScanning(
      (device) => {
        if (!device.manufacturerData) return;

        // PROSES 1: Deserialisasi Biner, Cek Length >= 25, & Validasi UUID AltBeacon
        const parsed = parseAltBeaconManufacturerData(device.manufacturerData);
        if (!parsed) return;

        // Abaikan beacon yang tidak terdaftar di registry lokal agar tidak mengganggu timeout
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

        // PROSES 3: Eliminasi Outlier (Hampel Filter)
        const cleanRssi = hampelFiltersRef.current[beaconId].filter(rawRssi);

        // PROSES 2: Penghalusan Sinyal Adaptif (Adaptive EMA)
        const smoothedRssi = emaFiltersRef.current[beaconId].filter(cleanRssi);

        // PROSES 4: Estimasi Jarak Log-Distance Path Loss
        const estimatedDistance = pathLossEstimatorRef.current.estimateDistance(
          smoothedRssi,
          txPower,
        );

        // PROSES 7: Estimasi Tren Vektor Trajektori (OLS Linear Regression)
        const trajectory = trajectoryEstimatorsRef.current[beaconId].addSample(smoothedRssi, now);

        // PROSES 5: Mesin Status Kedekatan dengan Kontrol Histeresis (FSM Schmitt Trigger)
        const fsmResult = proximityFsmsRef.current[beaconId].update(smoothedRssi);

        latestSamplesRef.current[beaconId] = {
          rssi: smoothedRssi,
          distance: estimatedDistance,
          state: fsmResult.currentState,
          intent: trajectory.intent,
          timestamp: now,
        };
      },
      handleScanError,
    );

    if (!started) {
      return;
    }

    setStatusText('Memindai Lingkungan...');
    setIsScanning(true);

    if (arbiterTimerRef.current) clearInterval(arbiterTimerRef.current);
    arbiterTimerRef.current = setInterval(evaluateActiveCandidates, EVALUATION_INTERVAL_MS);
  }, [evaluateActiveCandidates, handleScanError, resetAllSignalProcessors]);

  return {
    isScanning,
    statusText,
    activeBeaconId,
    activeLandmark,
    activeDistance,
    activeDistanceNumeric,
    isDanger,
    motionIntent,
    startNavigation,
    stopNavigation,
  };
}
