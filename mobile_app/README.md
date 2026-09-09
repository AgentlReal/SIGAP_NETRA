# SIGAP-NETRA - Mobile Application Module (Client Smartphone)

Direktori ini berisi kode sumber dan konfigurasi aplikasi mobile berbasis **React Native (Expo)** untuk sistem navigasi dan pemandu kontekstual bagi penyandang disabilitas netra.

## Komponen Utama
- **Framework:** React Native dengan [Expo](https://expo.dev).
- **Bluetooth Stack:** `react-native-ble-plx` untuk melakukan proses pemindaian paket **AltBeacon** di latar belakang.
- **Signal Processing:** Menggunakan filter matematika *Exponential Moving Average* (EMA) yang berada di `src/utils/EmaFilter.ts` untuk menghaluskan fluktuasi sinyal mentah (RSSI).
- **Sensory Output:** `expo-speech` untuk pembacaan arah (*Text-to-Speech*) dan `expo-haptics` untuk memberi peringatan getar saat pengguna berada di zona berbahaya (seperti tangga).
- **Data Kontekstual:** Disimpan secara *offline-first* di dalam `src/data/landmarks.json`.
- **Aksesibilitas Tinggi:** Antarmuka dengan kontras tinggi (*Dark Mode*), atribut aksesibilitas, dan penanda peran kompatibel dengan *Google TalkBack* / *Apple VoiceOver*.

## Prasyarat & Instalasi

Karena aplikasi ini bergantung kuat pada pustaka *native* `react-native-ble-plx`, **aplikasi ini tidak bisa dijalankan menggunakan aplikasi simulasi "Expo Go" standar**. Anda wajib menggunakan metode *Development Build* ke perangkat *smartphone* yang nyata.

1. **Instal seluruh paket dependensi:**
   ```bash
   npm install
   ```

2. **Kompilasi ke Perangkat (Prebuild Native):**
   Sambungkan *smartphone* Android/iOS Anda menggunakan kabel USB dan pastikan telah masuk mode *Developer*.
   
   Untuk Android:
   ```bash
   npx expo run:android
   ```
   
   Untuk iOS (Membutuhkan Mac & Xcode):
   ```bash
   npx expo run:ios
   ```

3. **Cara Kerja Sistem Navigasi:**
   Tekan **"MULAI NAVIGASI"** di layar utama dan pastikan GPS serta Bluetooth *smartphone* aktif. Saat mendeteksi paket pancaran AltBeacon dalam jarak yang cukup dekat ($\ge -65$ dBm), perangkat akan otomatis bergetar dan membacakan deskripsi sekitar.

## Menambah Data Area Baru

Untuk menambah titik navigasi yang baru, cukup tambahkan entri JSON pada `src/data/landmarks.json`. Kunci objek JSON tersebut harus mengikuti format id `Major_Minor`.

Contoh: Jika Anda meletakkan Raspberry Pi di lantai 2 gedung C (misalkan anda tetapkan Major = 3, Minor = 201). Maka struktur datanya:

```json
{
  "3_201": {
    "name": "Lantai 2 Gedung C",
    "description": "Anda tiba di lantai 2 Gedung C. Hati-hati langkah Anda.",
    "isDanger": false
  }
}
```
Setiap perubahan pada skrip JSON lokal ini akan memerlukan *restart* pada aplikasi mobile (melalui mekanisme Fast Refresh Metro Bundler).
