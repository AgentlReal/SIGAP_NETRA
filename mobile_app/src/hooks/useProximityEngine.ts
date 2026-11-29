import { Buffer } from 'buffer';
import * as Haptics from 'expo-haptics';
import * as Speech from 'expo-speech';
import { useEffect, useRef, useState } from 'react';
import landmarksData from '../data/landmarks.json';
import { BeaconArbiter, BeaconCandidate } from '../services/BeaconArbiter';
import { bleScanner } from '../services/BleScanner';
import { ProximityFsm, ProximityState } from '../services/ProximityFsm';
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
const OUT_OF_RANGE_TIMEOUT_MS = 6000; // 6 detik tanpa paket -> reset active beacon
const EVALUATION_INTERVAL_MS = 1000; // Siklus evaluasi multi-beacon arbiter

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
  const pathLossEstimatorRef = useRef<PathLossEstimator>(new PathLossEstimator({ pathLossExponent: 2.6 }));
  const arbiterRef = useRef<BeaconArbiter>(new BeaconArbiter());

  // State Riwayat & Snapshot Aktif
  const latestSamplesRef = useRef<Record<string, {
    rssi: number;
    distance: number;
    state: ProximityState;
    intent: MotionIntent;
    timestamp: number;
  }>>({});

  const cooldownRef = useRef<Record<string, number>>({});
  const lastPacketSeenRef = useRef<number>(0);
  const arbiterTimerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    return () => {
      stopNavigation();
    };
  }, []);

  /**
   * Pemicu feedback audio TTS dan getaran haptik
   */
  const triggerFeedback = (id: string, distanceStr: string) => {
    const landmark = landmarks[id];
    if (!landmark) return;

    const now = Date.now();
    const lastTriggered = cooldownRef.current[id] || 0;

    // Cek cooldown per beacon
    if (now - lastTriggered < COOLDOWN_MS) {
      return;
    }

    cooldownRef.current[id] = now;

    // Getaran Haptik (Heavy/Error untuk bahaya, Success untuk umum)
    if (landmark.isDanger) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } else {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }

    // Resolusi template token (Proses 9: Token Replacement)
    let speechText = landmark.description;
    if (speechText.includes('{distance}')) {
      speechText = speechText.replace('{distance}', distanceStr);
    }

    // Suara Text-to-Speech
    Speech.stop();
    Speech.speak(speechText, {
      language: 'id-ID',
      rate: 0.9,
    });
  };

  /**
   * Siklus periodik evaluasi arbitrase spasial (MCDM Multi-Beacon Arbiter)
   */
  const evaluateActiveCandidates = () => {
    const now = Date.now();

    // 1. Cek timeout jika tidak ada sinyal sama sekali
    if (lastPacketSeenRef.current > 0 && now - lastPacketSeenRef.current > OUT_OF_RANGE_TIMEOUT_MS) {
      setActiveBeaconId(null);
      setActiveLandmark(null);
      setActiveDistance(null);
      setActiveDistanceNumeric(null);
      setIsDanger(false);
      setMotionIntent('UNKNOWN');
      return;
    }

    // 2. Kumpulkan kandidat yang berada di zona NEAR_ARRIVED atau APPROACHING
    const candidates: BeaconCandidate[] = [];

    for (const [beaconId, snapshot] of Object.entries(latestSamplesRef.current)) {
      // Abaikan jika sampel sudah usang (> 5 detik)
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
      return;
    }

    // 3. Jalankan MCDM Arbiter (Proses 6)
    const winner = arbiterRef.current.selectPrimaryBeacon(candidates, now);
    if (!winner) return;

    const winnerSnapshot = latestSamplesRef.current[winner.beaconId];
    if (!winnerSnapshot) return;

    const spokenDistance = pathLossEstimatorRef.current.formatSpokenDistance(winnerSnapshot.distance);

    // Update state reaktif
    const winnerLandmark = landmarks[winner.beaconId];
    setActiveBeaconId(winner.beaconId);
    setActiveLandmark(winner.name);
    setActiveDistance(spokenDistance);
    setActiveDistanceNumeric(winnerSnapshot.distance);
    setIsDanger(winnerLandmark?.isDanger ?? false);
    setMotionIntent(winnerSnapshot.intent);

    // 4. Jika kandidat pemenang berada di zona NEAR_ARRIVED, picu suara TTS
    if (winnerSnapshot.state === 'NEAR_ARRIVED') {
      triggerFeedback(winner.beaconId, spokenDistance);
    }
  };

  const startNavigation = async () => {
    setStatusText('Meminta Izin Bluetooth & Lokasi...');
    const hasPermission = await bleScanner.requestPermissions();
    if (!hasPermission) {
      setStatusText('Izin Ditolak. Tidak dapat memulai navigasi.');
      return;
    }

    setStatusText('Memindai Lingkungan...');
    setIsScanning(true);

    // Mulai timer evaluasi berkala untuk MCDM Arbiter
    if (arbiterTimerRef.current) clearInterval(arbiterTimerRef.current);
    arbiterTimerRef.current = setInterval(evaluateActiveCandidates, EVALUATION_INTERVAL_MS);

    bleScanner.startScanning((device) => {
      if (!device.manufacturerData) return;

      try {
        // PROSES 1: Deserialisasi Biner & Bitmask Parsing
        const mfgData = Buffer.from(device.manufacturerData, 'base64');

        // Validasi format AltBeacon (0xBEAC) dengan Manufacturer ID Broadcom (0x18, 0x01)
        if (mfgData.length >= 24 && mfgData[0] === 0x18 && mfgData[1] === 0x01 && mfgData[2] === 0xBE && mfgData[3] === 0xAC) {
          const major = mfgData.readUInt16BE(20);
          const minor = mfgData.readUInt16BE(22);
          const txPower = mfgData.readInt8(24) || -59;
          const beaconId = `${major}_${minor}`;

          const rawRssi = device.rssi;
          if (rawRssi === null) return;

          const now = Date.now();
          lastPacketSeenRef.current = now;

          // Inisialisasi komputasi per beacon jika belum ada di memori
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
          const estimatedDistance = pathLossEstimatorRef.current.estimateDistance(smoothedRssi, txPower);

          // PROSES 7: Estimasi Tren Vektor Trajektori (OLS Linear Regression)
          const trajectory = trajectoryEstimatorsRef.current[beaconId].addSample(smoothedRssi, now);

          // PROSES 5: Mesin Status Kedekatan dengan Kontrol Histeresis (FSM Schmitt Trigger)
          const fsmResult = proximityFsmsRef.current[beaconId].update(smoothedRssi);

          // Simpan snapshot untuk arbitrase spasial
          latestSamplesRef.current[beaconId] = {
            rssi: smoothedRssi,
            distance: estimatedDistance,
            state: fsmResult.currentState,
            intent: trajectory.intent,
            timestamp: now,
          };
        }
      } catch (error) {
        // Abaikan paket biner korup/tidak sesuai format
      }
    });
  };

  const stopNavigation = () => {
    bleScanner.stopScanning();
    if (arbiterTimerRef.current) {
      clearInterval(arbiterTimerRef.current);
      arbiterTimerRef.current = null;
    }

    setIsScanning(false);
    setStatusText('Navigasi Dihentikan');
    setActiveBeaconId(null);
    setActiveLandmark(null);
    setActiveDistance(null);
    setActiveDistanceNumeric(null);
    setIsDanger(false);
    setMotionIntent('UNKNOWN');
    lastPacketSeenRef.current = 0;
    Speech.stop();
  };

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
