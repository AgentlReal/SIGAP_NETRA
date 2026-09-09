# DOKUMEN SPESIFIKASI TEKNIS & ALUR KERJA SISTEM

## PROYEK: SIGAP-NETRA

**(Sistem Informasi Navigasi Berbasis Proximity untuk Penyandang Disabilitas Netra)**

---

### 1. Ringkasan Eksekutif

**SIGAP-NETRA** adalah sistem pemandu orientasi spasial dan informasi lingkungan mandiri untuk penyandang disabilitas netra di area kampus atau fasilitas publik. Sistem ini bekerja dengan pendekatan **Landmark Digital & Contextual Audio Assistance**: unit **Raspberry Pi Zero 2 W** bertindak sebagai pemancar suar (*BLE beacon*) di titik-titik krusial, sementara **aplikasi React Native** di *smartphone* pengguna mendeteksi keberadaan penanda tersebut dan membacakan informasi kontekstual lingkungan (*Ghost Message*) serta peringatan keselamatan secara otomatis lewat suara.

---

### 2. Tech Stack Architecture

#### A. Hardware & Firmware Layer (Smart Beacon / Landmark Digital)

* **Perangkat Keras:** Raspberry Pi Zero 2 W


* Prosesor: Broadcom BCM2710A1, Quad-core 64-bit ARM Cortex-A53 @ 1GHz.
* Modul Nirkabel: On-board 2.4GHz Wi-Fi 802.11 b/g/n & **Bluetooth 4.2 / BLE (Bluetooth Low Energy)**.




* **Operating System:** Raspberry Pi OS Lite (64-bit) — *headless*, tanpa GUI untuk menjaga efisiensi daya dan stabilitas *continuous running*.
* **Bluetooth Stack & Beacon Daemon:**
* `BlueZ` (Official Linux Bluetooth protocol stack).


* Format Paket Data: Standar **iBeacon** atau **AltBeacon** (mengirimkan UUID, Major ID, Minor ID, serta Measured TxPower terkalibrasi).


* **Power Management:** Adaptor 5V/2.5A Micro-USB atau *battery pack* portabel untuk titik-titik tanpa stopkontak langsung.

#### B. Mobile Application Layer (Client Smartphone)

* **Framework Pengembangan:** **React Native** (menggunakan arsitektur fungsional & hooks modern).
* **BLE Scanner Service:**
* Pustaka: `react-native-ble-plx` atau `react-native-ble-manager`.
* Menjalankan pemindaian paket advertensi BLE di latar depan (*foreground scan*) secara berkala dan hemat baterai.


* **Signal Processing & Smoothing:**
* Algoritma *Exponential Moving Average* (EMA) / *Rolling Window Buffer* langsung di JavaScript layer untuk meredam fluktuasi derau (*noise*) sinyal RSSI mentah.




* **Speech & Accessibility Engine:**
* Audio Guidance: `react-native-tts` (mengakses langsung mesin Text-to-Speech bawaan ponsel, seperti Google TTS di Android atau VoiceOver TTS di iOS).


* Haptic Feedback: `react-native-haptic-feedback` untuk pemicu getaran peringatan saat mendekati area krusial (misal: tangga).


* Aksesibilitas: Menggunakan properti bawaan React Native seperti `accessible={true}`, `accessibilityLabel`, `accessibilityRole`, dan `accessibilityLiveRegion` agar kompatibel penuh dengan Google TalkBack dan Apple VoiceOver.



#### C. Local Data Store (Contextual Content Store)

* **Penyimpanan Data Lokal (Offline-first):** SQLite (`react-native-quick-sqlite`) atau local JSON registry.
* **Struktur Data Penanda (Landmark Registry):**
Menghubungkan identitas beacon (UUID + Major + Minor) dengan data kontekstual yang akan disuarakan:


* ID Landmark (misal: `CAMPUS-STAIR-01`, `CAMPUS-LIB-01`)


* Deskripsi Landmark / Info Konteks


* Status Kritis / Peringatan Bahaya (True/False)


* Ambang Batas Kedekatan (*Trigger Threshold RSSI*)





---

### 3. Klasifikasi Zona Kedekatan (Proximity State)

Sistem menghindari estimasi metrik linier (jarak meter pasti) karena ketidakstabilan sinyal radio RSSI akibat pantulan dinding dan tubuh manusia. Sistem mengklasifikasikan sinyal ke dalam zona kondisi (*proximity state machine*):

```
[ Raspberry Pi Zero 2 W ]
            ▲
            │ Pancaran Sinyal BLE (Advertising Packet)
            ▼
┌────────────────────────────────────────────────────────────┐
│                    ZONASI KEADAAN RSSI                     │
├─────────────────┬───────────────────┬──────────────────────┤
│ ZONA            │ AMBANG RSSI (dBm) │ AKSI SISTEM          │
├─────────────────┼───────────────────┼──────────────────────┤
│ OUT OF RANGE    │ < -80 dBm         │ Mengabaikan penanda  │
│ APPROACHING     │ -80 s.d. -66 dBm  │ Persiapan pembacaan  │
│ NEAR / ARRIVED  │ >= -65 dBm        │ Pemicu Suara & Getar │
└─────────────────┴───────────────────┴──────────────────────┘

```

(Catatan: Nilai ambang batas/threshold dikalibrasi per lokasi fisik saat uji coba lapangan).

---

### 4. Alur Kerja Sistem (End-to-End Workflow)

```
[Raspberry Pi Zero 2 W]
   │  (Memancarkan beacon frame UUID, Major, Minor secara berulang)
   ▼
[Aplikasi React Native - react-native-ble-plx]
   │  Membaca paket advertensi & data RSSI mentah
   ▼
[Noise Filter & Smoothing (EMA Algorithm)]
   │  Menghitung rata-rata bergerak RSSI untuk stabilitas
   ▼
[Proximity Trigger Evaluation]
   │  Apakah RSSI >= Ambang Batas Trigger?
   ├──> TIDAK: Terus memindai tanpa memicu aksi suara
   └──> YA: Cek status Cooldown (Debounce Lock)
         ▼
[Contextual Resolver (Local Database / JSON)]
   │  Mengambil pesan deskripsi/peringatan berdasarkan ID Beacon
   ▼
[Accessibility Output System]
   ├──> react-native-tts (Membacakan pesan ke telinga pengguna)
   └──> react-native-haptic-feedback (Getaran jika titik waspada/bahaya)
         ▼
[Pengguna Tunanetra Menerima Informasi Lingkungan]

```

#### Rincian Langkah Operasional:

1. **Pemancaran Suar Digital (Beacon Side):**
* Raspberry Pi Zero 2 W memancarkan identitasnya secara terus-menerus.


* Contoh penempatan penanda:
* `ID: KAMPUS-LAB-01`: Depan Lab Komputer


* `ID: KAMPUS-TANGGA-02`: Menjelang tangga turun gedung


* `ID: KAMPUS-TOILET-01`: Di samping lorong fasilitas sanitasi






2. **Pemindaian & Penyaringan (*Mobile Scanning*):**
* Modul BLE React Native menangkap sinyal dari seluruh beacon yang berada dalam jangkauan dengar radio.


* Nilai RSSI mentah diolah lewat algoritma *Exponential Moving Average* (EMA) agar fluktuasi acak sesaat tidak memicu pembacaan yang salah.


3. **Evaluasi Titik & Mekanisme Anti-Spam (*Debouncing*):**
* Ketika nilai terfilter melampaui batas zona *NEAR* (misal: $\ge -65\text{ dBm}$), sistem mengenali bahwa pengguna sudah berada tepat di dekat objek landmark tersebut.
* **Sistem Cooldown/Debounce:** Agar aplikasi tidak membacakan teks yang sama berulang-ulang ketika pengguna berdiri di satu tempat, sistem menerapkan batas jeda waktu (*cooldown timer*, misal 30–60 detik per ID beacon) sebelum pesan yang sama boleh dibunyikan kembali.


4. **Penyampaian Informasi Kontekstual (*Ghost Message*):**
* Sistem mencocokkan ID beacon ke database lokal dan mengeksekusi *speech synthesizer*:


* **Titik Informasi:** *"Fakultas Teknik berada di sebelah kiri Anda."*

* **Titik Waspada:** Getaran haptik aktif dibarengi suara: *"Perhatian, terdapat anak tangga turun di depan Anda."*

* **Titik Fasilitas:** *"Toilet gedung berada di lorong sebelah kanan."*






---

### 5. Keunggulan Arsitektur Ini bagi Klien

1. **Operasi Sepenuhnya Mandiri (*Zero Internet Dependency*):** Sistem tidak membutuhkan koneksi internet, paket data, maupun server awan (*cloud*). Semua data landmark disimpan secara lokal pada aplikasi.
2. **Kinerja Ringan & Waktu Respons Cepat:** Tanpa beban komputasi pemetaan rute graf/topologi (*graph routing*), pemrosesan berjalan instan sehingga latensi antara keberadaan fisik dan pemicu suara sangat minim.
3. **Ekosistem Modern (React Native):** Memudahkan kustomisasi antarmuka aksesibilitas, integrasi library komunitas yang matang untuk BLE dan TTS, serta kemudahan pemeliharaan kode.
4. **Alat Bantu Spasial Realistis:** Pendekatan sistem memperlakukan beacon sebagai **papan penunjuk arah berbasis suara (*talking landmarks*)**, memberikan orientasi kontekstual yang aman tanpa memberikan janji palsu terkait keselamatan jalur.