# SIGAP-NETRA - Mobile Application Module (Client Smartphone)

Direktori ini berisi kode sumber dan konfigurasi aplikasi mobile berbasis **React Native** untuk sistem navigasi dan pemandu kontekstual bagi penyandang disabilitas netra.

## Komponen Utama
- **Framework:** React Native.
- **BLE Scanner Service:** `react-native-ble-plx` / `react-native-ble-manager` untuk mendeteksi paket advertensi suar digital.
- **Signal Processing & Smoothing:** Algoritma Exponential Moving Average (EMA) / Rolling Window Buffer untuk memfilter derau RSSI.
- **Speech Engine & Haptics:** `react-native-tts` dan `react-native-haptic-feedback` untuk panduan suara kontekstual dan getaran peringatan bahaya.
- **Contextual Content Store:** Penyimpanan offline-first (SQLite / JSON Registry) memetakan UUID/Major/Minor ke data landmark.
- **Accessibility:** Kompatibel penuh dengan Google TalkBack dan Apple VoiceOver.
