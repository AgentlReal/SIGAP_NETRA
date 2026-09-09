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

export function useProximityEngine() {
  const [isScanning, setIsScanning] = useState(false);
  const [statusText, setStatusText] = useState('Siap Memindai');
  const [activeLandmark, setActiveLandmark] = useState<string | null>(null);

  // Menyimpan filter EMA untuk setiap beacon ID
  const filtersRef = useRef<Record<string, EmaFilter>>({});
  
  // Menyimpan waktu kapan beacon terakhir kali memicu suara
  const cooldownRef = useRef<Record<string, number>>({});

  useEffect(() => {
    // Cleanup pada unmount
    return () => {
      bleScanner.stopScanning();
    };
  }, []);

  const triggerFeedback = (id: string, distance: number) => {
    const landmark = landmarks[id];
    if (!landmark) return; // Beacon tidak dikenal

    const now = Date.now();
    const lastTriggered = cooldownRef.current[id] || 0;

    // Cek cooldown
    if (now - lastTriggered < COOLDOWN_MS) {
      return;
    }

    // Lakukan pemicuan
    cooldownRef.current[id] = now;
    setActiveLandmark(landmark.name);
    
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

    bleScanner.startScanning((device) => {
      if (!device.manufacturerData) return;

      try {
        const mfgData = Buffer.from(device.manufacturerData, 'base64');
        
        // Memastikan payload cukup panjang untuk AltBeacon (minimal 24 bytes)
        // Format: [18 01] (Mfg ID Radius Network) + [BE AC] (AltBeacon Code) + [16_uuid] + [2_major] + [2_minor]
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
            triggerFeedback(beaconId, smoothedRssi);
          }
        }
      } catch (error) {
        // Abaikan data yang tidak bisa di-parse
      }
    });
  };

  const stopNavigation = () => {
    bleScanner.stopScanning();
    setIsScanning(false);
    setStatusText('Navigasi Dihentikan');
    setActiveLandmark(null);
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
