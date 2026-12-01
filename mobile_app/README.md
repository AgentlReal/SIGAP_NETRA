# SIGAP-NETRA - Mobile Application Module (Client Smartphone)

Direktori ini berisi kode sumber dan konfigurasi aplikasi mobile berbasis **React Native (Expo SDK 57)** untuk sistem navigasi proximity BLE dan asisten suara offline bagi penyandang disabilitas netra.

## Komponen Utama
- **Framework:** React Native `0.86.3` dengan [Expo](https://expo.dev) (`~57.0.21`) & Expo Router.
- **Bluetooth Stack & Parsing:** `react-native-ble-plx` untuk pemindaian paket **AltBeacon** (`0x18 0x01 0xBE 0xAC`) dan [AltBeaconParser.ts](src/utils/AltBeaconParser.ts) untuk validasi payload (`>= 25 byte`) serta verifikasi UUID SIGAP-NETRA.
- **Signal Processing & Decision Engine:**
  - [HampelFilter.ts](src/utils/HampelFilter.ts) untuk eliminasi *outlier* RSSI.
  - [EmaFilter.ts](src/utils/EmaFilter.ts) (*Adaptive EMA*) untuk penghalusan sinyal dinamis.
  - [PathLossEstimator.ts](src/utils/PathLossEstimator.ts) (*Log-Distance Path Loss*) untuk estimasi jarak metrik.
  - [TrajectoryEstimator.ts](src/utils/TrajectoryEstimator.ts) (*OLS Linear Regression*) untuk deteksi arah gerak (`APPROACHING` / `DEPARTING` / `STATIONARY`).
  - [ProximityFsm.ts](src/services/ProximityFsm.ts) (*Schmitt Trigger Dual-Threshold Hysteresis*) untuk mencegah osilasi status zona.
  - [BeaconArbiter.ts](src/services/BeaconArbiter.ts) (*MCDM SAW*) untuk memilih suar prioritas (mengutamakan bahaya).
- **Offline Voice Assistant & Orientasi Relatif:** `expo-speech-recognition` (STT `id-ID` on-device dengan jeda anti-tabrakan TalkBack) + [VoiceIntentParser.ts](src/services/VoiceIntentParser.ts) (6 intent aktif termasuk *lokasi saat ini*, *ulangi*, dan *cek bahaya*) + [VoiceQueryService.ts](src/services/VoiceQueryService.ts) + [SpatialCalculator.ts](src/services/SpatialCalculator.ts) + [useCompassHeading.ts](src/hooks/useCompassHeading.ts) (`expo-sensors` Magnetometer untuk arah relatif jarum jam dengan fallback 8-mata angin), dilengkapi grid *Quick Prompts* 2×2.
- **Sensory Output & UX Tunanetra:** [SpeechCoordinator.ts](src/services/SpeechCoordinator.ts) (arbitrase audio preemptif + pengatur tempo `0.85x–1.5x` di atas `expo-speech`), `expo-haptics` / `Vibration` (peringatan getar dini bahaya di zona `APPROACHING`), serta fitur *Tap-to-Replay* pada kartu lokasi.
- **Data Kontekstual:** Disimpan secara *offline-first* di dalam [landmarks.json](src/data/landmarks.json).
- **Aksesibilitas Tinggi:** Antarmuka *Tactile High-Contrast Assistive Utility* (WCAG AAA/AA) dengan struktur 3-zona (*Header*, *Main Telemetry Stage*, dan *Fixed Bottom Action Dock* ≥ 68 px), ikon vektor `@expo/vector-icons` tanpa emoji, angka jarak `tabular-nums`, dan kompatibilitas penuh dengan *Google TalkBack* / *Apple VoiceOver*.

## Prasyarat & Instalasi

Karena aplikasi ini bergantung pada modul *native* `react-native-ble-plx` dan `expo-speech-recognition`, **aplikasi ini tidak dapat dijalankan penuh menggunakan "Expo Go" standar**. Gunakan metode *Development Build* ke perangkat *smartphone* fisik (`Android minSdkVersion 24`).

1. **Instal seluruh paket dependensi:**
   ```bash
   npm install
   ```

2. **Jalankan pengecekan tipe, lint, dan unit test:**
   ```bash
   npm run typecheck
   npm run lint
   npm run test
   ```

3. **Kompilasi ke Perangkat (Prebuild Native):**
   Sambungkan *smartphone* Android/iOS melalui USB (mode *Developer*).

   Untuk Android:
   ```bash
   npx expo run:android
   ```

   Untuk iOS (Membutuhkan Mac & Xcode):
   ```bash
   npx expo run:ios
   ```

4. **Cara Kerja Sistem Navigasi:**
   Tekan **"MULAI NAVIGASI"** pada tombol kiri bawah layar utama dan pastikan Bluetooth serta Layanan Lokasi (GPS) aktif. Saat mendeteksi paket pancaran AltBeacon ber-UUID SIGAP-NETRA melampaui ambang batas zona dekat (`nearEnterThreshold: -72 dBm`, keluar zona di `< -78 dBm`), perangkat bergetar dan membacakan deskripsi kontekstual dengan *cooldown* 20 detik per suar.

## Menambah Data Area Baru

Untuk menambah titik navigasi baru, tambahkan entri JSON pada [landmarks.json](src/data/landmarks.json) dengan kunci format `Major_Minor`:

```json
{
  "3_201": {
    "name": "Lantai 2 Gedung C",
    "description": "Anda tiba di lantai 2 Gedung C. Hati-hati langkah Anda.",
    "isDanger": false,
    "aliases": ["lantai 2", "gedung c"],
    "position": { "x": 10, "y": 15 }
  }
}
```
Perubahan pada berkas JSON lokal akan dimuat ulang setelah *reload* atau *rebuild* aplikasi mobile.
