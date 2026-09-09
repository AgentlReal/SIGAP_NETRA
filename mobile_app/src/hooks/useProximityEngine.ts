import { useEffect, useRef, useState } from 'react';
import { Buffer } from 'buffer';
import * as Speech from 'expo-speech';
import * as Haptics from 'expo-haptics';
import { bleScanner } from '../services/BleScanner';
import { EmaFilter } from '../utils/EmaFilter';
import landmarksData from '../data/landmarks.json';

type LandmarkMap = Record<string, { name: string; description: string; isDanger: boolean }>;
const landmarks: LandmarkMap = landmarksData;

// Threshold konfigurasi
const NEAR_THRESHOLD = -75; // Diubah dari -65 agar lebih mudah terdeteksi tanpa harus terlalu dekat
const COOLDOWN_MS = 30000; // 30 detik debounce per beacon
const OUT_OF_RANGE_TIMEOUT_MS = 8000; // 8 detik tidak ada sinyal kuat -> kembali ke status memindai

export function useProximityEngine() {
  const [isScanning, setIsScanning] = useState(false);
  const [statusText, setStatusText] = useState('Siap Memindai');
  const [activeLandmark, setActiveLandmark] = useState<string | null>(null);

  // Menyimpan filter EMA untuk setiap beacon ID
  const filtersRef = useRef<Record<string, EmaFilter>>({});
  
  // Menyimpan waktu kapan beacon terakhir kali memicu suara
  const cooldownRef = useRef<Record<string, number>>({});

  // Menyimpan waktu terakhir kali ada beacon di rentang dekat
  const lastInRangeRef = useRef<number>(0);
  const timeoutIntervalRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    // Cleanup pada unmount
    return () => {
      stopNavigation();
    };
  }, []);

  const triggerFeedback = (id: string) => {
    const landmark = landmarks[id];
    if (!landmark) return; // Beacon tidak dikenal

    const now = Date.now();
    const lastTriggered = cooldownRef.current[id] || 0;

    // Cek cooldown (hanya untuk feedback audio & haptic, visual state diurus secara terpisah)
    if (now - lastTriggered < COOLDOWN_MS) {
      return;
    }

    // Lakukan pemicuan audio & haptic
    cooldownRef.current[id] = now;
    
    // Getaran Haptik jika bahaya
    if (landmark.isDanger) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } else {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }

    // Suara TTS
    Speech.stop(); // Hentikan suara sebelumnya jika ada
    Speech.speak(landmark.description, {
      language: 'id-ID',
      rate: 0.9, // Sedikit diperlambat agar jelas
    });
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

    // Mulai interval pengecekan status out-of-range
    if (timeoutIntervalRef.current) clearInterval(timeoutIntervalRef.current);
    timeoutIntervalRef.current = setInterval(() => {
      if (lastInRangeRef.current > 0 && Date.now() - lastInRangeRef.current > OUT_OF_RANGE_TIMEOUT_MS) {
        // Sudah terlalu lama tidak ada beacon yang dekat
        setActiveLandmark(null);
        lastInRangeRef.current = 0; // Reset agar tidak trigger terus-menerus
      }
    }, 2000);

    bleScanner.startScanning((device) => {
      if (!device.manufacturerData) return;

      try {
        const mfgData = Buffer.from(device.manufacturerData, 'base64');
        
        // Memastikan payload cukup panjang untuk AltBeacon (minimal 24 bytes)
        if (mfgData.length >= 24 && mfgData[0] === 0x18 && mfgData[1] === 0x01 && mfgData[2] === 0xBE && mfgData[3] === 0xAC) {
          
          const major = mfgData.readUInt16BE(20);
          const minor = mfgData.readUInt16BE(22);
          const beaconId = `${major}_${minor}`;
          
          const rssi = device.rssi;
          if (rssi === null) return;

          // Inisialisasi filter jika belum ada
          if (!filtersRef.current[beaconId]) {
            filtersRef.current[beaconId] = new EmaFilter(0.5); // Alpha 0.5 merespons fluktuasi sinyal lebih agresif
          }

          // Lewatkan sinyal ke EMA Filter
          const smoothedRssi = filtersRef.current[beaconId].filter(rssi);

          // Proximity State Machine Evaluation
          if (smoothedRssi >= NEAR_THRESHOLD) {
            lastInRangeRef.current = Date.now();
            
            const landmark = landmarks[beaconId];
            if (landmark) {
              // Update visual state (tidak terpengaruh cooldown audio)
              setActiveLandmark(landmark.name);
              // Trigger audio & haptic (terpengaruh cooldown 30 detik)
              triggerFeedback(beaconId);
            }
          }
        }
      } catch (error) {
        // Abaikan data yang tidak bisa di-parse
      }
    });
  };

  const stopNavigation = () => {
    bleScanner.stopScanning();
    if (timeoutIntervalRef.current) clearInterval(timeoutIntervalRef.current);
    setIsScanning(false);
    setStatusText('Navigasi Dihentikan');
    setActiveLandmark(null);
    lastInRangeRef.current = 0;
    Speech.stop();
  };

  return {
    isScanning,
    statusText,
    activeLandmark,
    startNavigation,
    stopNavigation,
  };
}
