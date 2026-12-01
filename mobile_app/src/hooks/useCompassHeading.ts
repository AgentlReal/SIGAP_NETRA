import { Magnetometer } from 'expo-sensors';
import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

const SMOOTHING_ALPHA = 0.25;
const UPDATE_THRESHOLD_DEG = 4;

/**
 * Hook useCompassHeading
 *
 * Membaca orientasi hadap perangkat (0° = Utara, searah jarum jam) menggunakan
 * sensor Magnetometer perangkat dengan perataan melingkar (circular EMA sin/cos)
 * agar asisten suara dapat memberi arah relatif tubuh ("lurus di depan", "arah jam 10").
 *
 * Mengembalikan null secara aman pada Web atau perangkat tanpa magnetometer.
 */
export function useCompassHeading(): number | null {
  const [heading, setHeading] = useState<number | null>(null);
  const sinEmaRef = useRef<number | null>(null);
  const cosEmaRef = useRef<number | null>(null);
  const lastCommittedRef = useRef<number | null>(null);

  useEffect(() => {
    if (Platform.OS === 'web') {
      return;
    }

    let isMounted = true;
    let subscription: { remove: () => void } | null = null;

    const startCompass = async () => {
      try {
        const available = await Magnetometer.isAvailableAsync();
        if (!available || !isMounted) return;

        Magnetometer.setUpdateInterval(300);
        subscription = Magnetometer.addListener(({ x, y }) => {
          if (!isMounted) return;
          if (x === 0 && y === 0) return;

          // Konversi vektor medan magnet portrait (x, y) ke azimuth kompas (0° = Utara)
          const rawAngleDeg = (Math.atan2(y, x) * 180) / Math.PI;
          const compassDeg = ((rawAngleDeg - 90) % 360 + 360) % 360;
          const rad = (compassDeg * Math.PI) / 180;

          const s = Math.sin(rad);
          const c = Math.cos(rad);

          if (sinEmaRef.current === null || cosEmaRef.current === null) {
            sinEmaRef.current = s;
            cosEmaRef.current = c;
          } else {
            sinEmaRef.current = SMOOTHING_ALPHA * s + (1 - SMOOTHING_ALPHA) * sinEmaRef.current;
            cosEmaRef.current = SMOOTHING_ALPHA * c + (1 - SMOOTHING_ALPHA) * cosEmaRef.current;
          }

          const smoothedDeg =
            ((Math.atan2(sinEmaRef.current, cosEmaRef.current) * 180) / Math.PI + 360) % 360;
          const rounded = Math.round(smoothedDeg);

          if (lastCommittedRef.current === null) {
            lastCommittedRef.current = rounded;
            setHeading(rounded);
            return;
          }

          const diff = Math.abs(rounded - lastCommittedRef.current);
          const angularDiff = Math.min(diff, 360 - diff);
          if (angularDiff >= UPDATE_THRESHOLD_DEG) {
            lastCommittedRef.current = rounded;
            setHeading(rounded);
          }
        });
      } catch {
        // Fallback aman ke null jika sensor tidak tersedia
      }
    };

    startCompass();

    return () => {
      isMounted = false;
      subscription?.remove();
    };
  }, []);

  return heading;
}
