# Rancangan Sistem Komputasi Mobile SIGAP-NETRA
**(Sistem Navigasi & Orientasi Proximity Berbasis BLE untuk Penyandang Disabilitas Netra)**

---

## 1. Ringkasan Eksekutif & Tujuan Perancangan

Proyek **SIGAP-NETRA** dirancang dengan prinsip utama: **Zero Internet Dependency (Offline-First)**, **Ultra-Low Latency**, dan **Aksesibilitas Real-Time**. Bagi penyandang disabilitas netra yang bergerak di lingkungan fasilitas publik atau kampus, jeda keterlambatan informasi (*audio latency*) sekecil 1–2 detik saat mendekati tangga atau persimpangan dapat membahayakan keselamatan fisik.

Oleh karena itu, perangkat *smartphone* (mobile client) tidak hanya bertindak sebagai antarmuka tampilan atau pemutar audio pasif, melainkan sebagai **pusat komputasi aktif (Edge Computing Engine)** yang mengolah aliran data mentah dari suar (*BLE beacons*) dan sensor internal ponsel secara mandiri.

Dokumen ini merinci identifikasi **10 proses komputasi kritis** yang dijalankan langsung pada perangkat mobile, lengkap dengan formulasi algoritma, analisis alur data, metode komputasi, cara kerja, alasan eksekusi di sisi mobile, serta diagram alur (*pipeline*) sistem terpadu.

---

## 2. Pipeline Keseluruhan Arsitektur Komputasi Mobile

Diagram alir berikut menunjukkan posisi dan keterhubungan setiap proses komputasi (Proses 1 s.d. 10) di dalam siklus hidup aplikasi mobile:

```mermaid
flowchart TD
    subgraph SENSOR_INPUT ["1. Input Sinyal & Sensor Mobile"]
        BLE_RAW["Paket Radio BLE Mentah (Advertisements)"]
        IMU_RAW["Sensor Gerak Smartphone (Accelerometer/IMU)"]
    end

    subgraph INGESTION ["2. Layer Ingesti & Pre-Processing"]
        P1["[Proses 1] Deserialisasi & Bitmask Parsing Paket BLE"]
        P8["[Proses 8] Manajemen Siklus Scan Adaptif (Duty Cycling)"]
        P10["[Proses 10] Deteksi Langkah & Aktivitas Pengguna (Step Detection)"]
    end

    subgraph SIGNAL_PROCESSING ["3. Layer Pengolahan Sinyal & Jarak"]
        P3["[Proses 3] Filtrasi Derau Ekstrem (Median/IQR Outlier Filter)"]
        P2["[Proses 2] Penghalusan Sinyal Adaptif (EMA / Kalman Filter)"]
        P4["[Proses 4] Estimasi Jarak Log-Distance Path Loss"]
        P7["[Proses 7] Estimasi Vektor Tren Pergerakan (Slope Trajectory)"]
    end

    subgraph DECISION_MAKING ["4. Layer Evaluasi Spasial & Logika Keputusan"]
        P5["[Proses 5] Klasifikasi Proximity FSM dengan Histeresis"]
        P6["[Proses 6] Perangkingan Multi-Beacon & Resolusi Konflik (MCDM)"]
    end

    subgraph LOCAL_RESOLVER ["5. Resolusi Data Lokal & Presentasi"]
        P9["[Proses 9] Pencarian Indeks Landmark Lokal O(1)"]
        P11["[Proses 11 / Antrean] Penjadwalan Audio Preemptif & Debounce"]
        AUDIO_OUT["Output Aksesibilitas (TTS Audio & Haptic Feedback)"]
    end

    %% Hubungan alur data
    BLE_RAW --> P1
    P8 -.->|Kontrol Scan Mode| BLE_RAW
    IMU_RAW --> P10
    P10 -.->|Status Gerak: Diam/Jalan| P8

    P1 -->|Nilai RSSI Mentah| P3
    P3 -->|Nilai Bersih| P2
    P2 -->|Smoothed RSSI| P4
    P2 -->|Deret Waktu RSSI| P7
    
    P4 --> P5
    P7 --> P6
    P5 -->|Candidate Beacons| P6
    P6 -->|Beacon ID Terpilih| P9
    
    P9 -->|Pesan Kontekstual & Status Bahaya| P11
    P11 --> AUDIO_OUT
```

---

## 3. Rincian 10 Proses Komputasi pada Perangkat Mobile

---

### PROSES 1: Deserialisasi Biner & Bitmask Parsing Paket BLE Advertensi

#### 1. Nama Proses
**BLE Raw Packet Deserialization, CRC Verification & Bitmask Decoding**

#### 2. Bagian Sistem yang Melakukan Proses
**Ingestion Layer / `BleScannerService` & Protocol Parser**

#### 3. Data / Input yang Diproses
* Payload paket advertensi nirkabel BLE dalam format Base64 string dari driver Bluetooth OS (`device.manufacturerData`).
* Panjang biner (byte array buffer, umumnya 24–31 bytes).
* Nilai sinyal awal (`device.rssi` mentah: bertipe integer signed bertanda $-100$ hingga $-30$ dBm).

#### 4. Compute / Perhitungan yang Dilakukan
* Decode Base64 ke binary buffer array berkecepatan tinggi tanpa overhead memori.
* Validasi pola bit header (Magic Byte Matching) untuk membedakan paket AltBeacon (`0xBEAC`), iBeacon (`0x0215`), atau sinyal umum lainnya.
* Ekstraksi bitwise integer Big-Endian 16-bit untuk `Major ID` dan `Minor ID`.
* Konversi Two's Complement untuk signed integer 8-bit pada field `Measured TxPower at 1m` (biasanya offset byte ke-24).

#### 5. Algoritma atau Metode yang Digunakan
* **Bitwise Shift & Masking Parser** yang dipadukan dengan **Deterministic Pattern Matching (Byte Signature Verification)**.

#### 6. Cara Kerja Algoritma
1. Sistem menerima string Base64 dari native bridge dan mengubahnya ke array byte terindeks: $B = [b_0, b_1, \dots, b_n]$.
2. Sistem mengecek *Manufacturer ID* pada $b_0$ dan $b_1$ (misal `0x18, 0x01` untuk Broadcom/AltBeacon payload).
3. Melakukan *pattern matching* pada kode suar:
   $$\text{isAltBeacon} = (b_2 == 0\text{xBE}) \land (b_3 == 0\text{xAC})$$
4. Jika cocok, sistem melakukan bitwise shift untuk menggabungkan dua byte 8-bit menjadi nilai 16-bit unsigned integer:
   $$\text{Major} = (b_{20} \ll 8) \mid b_{21}$$
   $$\text{Minor} = (b_{22} \ll 8) \mid b_{23}$$
5. Membaca $b_{24}$ sebagai signed integer $8$-bit untuk memperoleh nilai acuan kalibrasi $TxPower$.

#### 7. Alasan Proses Dilakukan di Mobile
* Paket BLE diterima dengan frekuensi sangat tinggi (10–20 paket per detik). Melakukan streaming biner mentah ke server eksternal akan membebani jaringan, menguras baterai, dan menimbulkan latensi jaringan puluhan hingga ratusan milidetik.
* Parsing biner hanya memakan hitungan mikrodetik pada CPU mobile sehingga sangat ideal diselesaikan di lapisan native/JS mobile.

#### 8. Output yang Dihasilkan
Struktur objek data terstruktur:
```json
{
  "beaconId": "1_102",
  "uuid": "E2C56DB5-DFFB-48D2-B060-D0F5A71096E0",
  "major": 1,
  "minor": 102,
  "txPower": -59,
  "rawRssi": -72,
  "timestamp": 1728302001500
}
```

---

### PROSES 2: Penghalusan Sinyal RSSI Adaptif (Adaptive Exponential Smoothing)

#### 1. Nama Proses
**Dynamic Adaptive Exponential Moving Average (EMA) Filtering**

#### 2. Bagian Sistem yang Melakukan Proses
**Signal Conditioning Layer / `EmaFilter` Utility**

#### 3. Data / Input yang Diproses
* Nilai RSSI mentah teranyar ($RSSI_t$).
* Nilai RSSI halus dari perhitungan sebelumnya ($S_{t-1}$).
* Interval delta waktu antarsampel ($\Delta t$).

#### 4. Compute / Perhitungan yang Dilakukan
* Perhitungan bobot dinamis $\alpha_t$ berdasarkan besaran lonjakan ($|RSSI_t - S_{t-1}|$).
* Operasi aritmatika floating point untuk menghasilkan nilai estimasi sinyal terekspektasi:
  $$S_t = \alpha_t \cdot RSSI_t + (1 - \alpha_t) \cdot S_{t-1}$$

#### 5. Algoritma atau Metode yang Digunakan
* **Adaptive Exponential Moving Average (Adaptive EMA)** dengan faktor redaman non-linier.

#### 6. Cara Kerja Algoritma
1. Sinyal RSSI BLE berfluktuasi drastis akibat interferensi multi-jalur (*multipath fading*), pantulan dinding, dan pergerakan tubuh manusia (derau Gaussian + Rayleigh).
2. Jika digunakan nilai konstan $\alpha$ yang kecil (misal $0.1$), sinyal sangat mulus namun lambat merespons ketika pengguna berjalan cepat mendekati rintangan (*response lag*). Sebaliknya, $\alpha$ besar ($0.8$) membuat sinyal sensitif namun bergetar (*noisy*).
3. Algoritma menghitung deviasi mutlak:
   $$\delta = |RSSI_t - S_{t-1}|$$
4. Menghitung $\alpha$ adaptif secara otomatis:
   $$\alpha_t = \alpha_{base} + (1 - \alpha_{base}) \cdot \left(1 - e^{-\frac{\delta}{\tau}}\right)$$
   di mana $\tau$ adalah parameter sensitivitas skala. Ketika pengguna tiba-tiba melangkah dekat ke beacon, $\delta$ besar $\rightarrow \alpha_t \to 1.0$ (merespons instan). Ketika pengguna berdiri diam, $\delta$ kecil $\rightarrow \alpha_t \to \alpha_{base}$ (menghasilkan stabilitas tinggi).

#### 7. Alasan Proses Dilakukan di Mobile
* Membutuhkan frekuensi perbaruan berkecepatan siklus tinggi (tiap kali paket radio tertangkap, $20\text{–}100\text{ ms}$).
* Harus langsung tersedia di memori lokal agar proses pengambilan keputusan navigasi tidak tertunda.

#### 8. Output yang Dihasilkan
Nilai desimal terfilter halus ($S_t$, contoh: $-68.42\text{ dBm}$) yang stabil dari riak derau jangka pendek.

---

### PROSES 3: Deteksi dan Eliminasi Outlier Sinyal (Spurious Packet Rejection)

#### 1. Nama Proses
**Rolling Median & Hampel Identifier Outlier Rejection**

#### 2. Bagian Sistem yang Melakukan Proses
**Signal Conditioning Layer / Data Sanitizer Pre-Filter**

#### 3. Data / Input yang Diproses
* Buffer geser (*sliding window buffer*) berisi $N$ sampel data RSSI terakhir (misal $N = 7$ sampel) untuk setiap beacon ID unik.

#### 4. Compute / Perhitungan yang Dilakukan
* Pengurutan array lokal (*array sorting* $O(N \log N)$ dengan $N \le 9$).
* Pencarian median sampel ($M$) dan *Median Absolute Deviation* (MAD).
* Perhitungan batas deviasi statistik threshold:
  $$\text{Threshold} = 3 \times 1.4826 \times MAD$$
* Pemfilteran sampel liar (*spurious packet*) sebelum dimasukkan ke filter penghalus (Proses 2).

#### 5. Algoritma atau Metode yang Digunakan
* **Hampel Filter / Sliding Window Median Filter**.

#### 6. Cara Kerja Algoritma
1. Pada lingkungan nyata, gangguan sesaat (seperti gelombang microwave, interferensi Wi-Fi, atau pantulan logam) dapat menghasilkan nilai RSSI anomali (misal $-40\text{ dBm}$ padahal pengguna masih berjarak 10 meter).
2. Filter menyimpan jendela geser $W = [x_{t-N+1}, \dots, x_t]$.
3. Mengurutkan $W$ untuk mencari nilai median $M = \text{median}(W)$.
4. Menghitung simpangan absolut dari setiap elemen terhadap median:
   $$D_i = |x_i - M| \quad \forall x_i \in W$$
5. Menghitung median dari deviasi tersebut:
   $$MAD = \text{median}(\{D_i\})$$
6. Jika $|x_t - M| > 3 \times 1.4826 \times MAD$, maka $x_t$ dikategorikan sebagai *outlier* palsu dan digantikan nilainya dengan $M$.

#### 7. Alasan Proses Dilakukan di Mobile
* Mencegah "alarm palsu" (*false alarm*) pada penyandang disabilitas netra. Jika outlier $-40\text{ dBm}$ lolos, aplikasi bisa langsung meneriakkan peringatan bahaya saat pengguna masih jauh.
* Komputasi jendela kecil ($N=7$) sangat ringan dieksekusi di memori RAM mobile (hanya memakan beberapa mikrosekon).

#### 8. Output yang Dihasilkan
Sampel RSSI yang telah disanitasi dan bebas dari lonjakan ekstrem (*clean RSSI*).

---

### PROSES 4: Estimasi Jarak Relatif Berbasis Log-Distance Path Loss

#### 1. Nama Proses
**Log-Distance Path Loss (LDPL) Metric Distance Estimation**

#### 2. Bagian Sistem yang Melakukan Proses
**Spatial Geolocation Layer / `DistanceEstimator`**

#### 3. Data / Input yang Diproses
* Nilai $RSSI$ terfilter ($S_t$).
* Nilai acuan kalibrasi pabrik ($TxPower$, yaitu kekuatan sinyal terukur pada jarak 1 meter).
* Nilai eksponen redaman jalur lingkungan (*Path Loss Exponent*, $n$, umumnya berkisar $2.0\text{–}3.2$ untuk koridor gedung/kampus).

#### 4. Compute / Perhitungan yang Dilakukan
* Perhitungan persamaan eksponensial invers basis 10:
  $$d = 10^{\frac{TxPower - RSSI}{10 \cdot n}}$$

#### 5. Algoritma atau Metode yang Digunakan
* **Log-Distance Path Loss Radio Propagation Model**.

#### 6. Cara Kerja Algoritma
1. Teori perambatan gelombang radio elektromagnetik menyatakan bahwa daya sinyal berkurang secara logaritmik terhadap jarak:
   $$RSSI(d) = TxPower - 10 \cdot n \cdot \log_{10}(d) + X_\sigma$$
   di mana $X_\sigma$ adalah variabel acak *shadowing* Gaussian (yang sudah diminimalisasi oleh Proses 2 & 3).
2. Sistem mengeksekusi fungsi eksponensial:
   $$\text{exponent} = \frac{TxPower - RSSI}{10 \cdot n}$$
   $$d = \text{Math.pow}(10, \text{exponent})$$
3. Menambahkan batas bawah logis ($\text{clamp}(d, 0.2, 30.0)$ meter) agar hasil matematis tidak menghasilkan nilai imajiner atau tak hingga ketika sinyal hilang.

#### 7. Alasan Proses Dilakukan di Mobile
* Konversi metrik jarak instan ini dibutuhkan langsung oleh mesin logika spasial di smartphone guna memperkirakan apakah pengguna berada dalam radius 1 meter, 3 meter, atau 10 meter.
* Tidak melibatkan dependensi jaringan luar sama sekali.

#### 8. Output yang Dihasilkan
Nilai estimasi jarak metrik dalam satuan meter ($d$, contoh: $1.85\text{ meter}$).

---

### PROSES 5: Mesin Status Zona Kedekatan dengan Kontrol Histeresis

#### 1. Nama Proses
**Proximity Finite State Machine (FSM) with Dual-Threshold Schmitt Trigger Hysteresis**

#### 2. Bagian Sistem yang Melakukan Proses
**Decision Logic Layer / `ProximityStateMachine`**

#### 3. Data / Input yang Diproses
* Nilai $RSSI$ terfilter atau estimasi jarak $d$.
* Status zona beacon saat ini: `OUT_OF_RANGE`, `APPROACHING`, atau `NEAR_ARRIVED`.
* Waktu status aktif (*timestamp duration*).

#### 4. Compute / Perhitungan yang Dilakukan
* Evaluasi transisi status berbasis batas ganda ganjil-genap (*dual-threshold*) untuk mengeliminasi fenomena *chattering* (osilasi transisi status yang berulang-ulang di garis batas).

#### 5. Algoritma atau Metode yang Digunakan
* **Finite State Machine (FSM) dengan Schmitt Trigger / Hysteresis Banding**.

#### 6. Cara Kerja Algoritma
1. Pada sistem threshold tunggal (misal $-65\text{ dBm}$): jika sinyal bernilai $-65.1$ lalu $-64.9$, sistem akan beralih antara "jauh" dan "dekat" setiap detik, memicu kepanikan suara bagi tunanetra.
2. Schmitt Trigger menggunakan 2 ambang batas berbeda untuk arah masuk dan arah keluar:
   * **Masuk ke zona NEAR:** Nilai RSSI harus $\ge -65\text{ dBm}$ (atau $d \le 1.8\text{ m}$).
   * **Keluar dari zona NEAR ke APPROACHING:** Nilai RSSI harus turun drastis melampaui histeresis hingga $< -72\text{ dBm}$ (atau $d \ge 2.8\text{ m}$).
3. Logika transisi:
   $$\text{State}_{t} = \begin{cases} \text{NEAR}, & \text{jika } RSSI \ge -65 \\ \text{APPROACHING}, & \text{jika } \text{State}_{t-1} = \text{NEAR} \land RSSI < -72 \\ \text{APPROACHING}, & \text{jika } \text{State}_{t-1} = \text{OUT} \land RSSI \ge -80 \\ \text{OUT\_OF\_RANGE}, & \text{jika } RSSI < -85 \end{cases}$$
4. Menerapkan konfirmasi temporal (*debounce duration*): status baru harus bertahan selama minimal 3 sampel berturut-turut sebelum status diakui sah berganti.

#### 7. Alasan Proses Dilakukan di Mobile
* Logika transisi keadaan ini adalah fondasi penentu tindakan aplikasi: apakah harus membunyikan suara, menghidupkan getaran, atau tetap senyap.
* Eksekusi di mobile memastikan transisi terjadi secara deterministik dalam orde $< 10\text{ ms}$.

#### 8. Output yang Dihasilkan
Enum transisi status kedekatan:
```typescript
{
  beaconId: "1_102",
  previousState: "APPROACHING",
  currentState: "NEAR_ARRIVED",
  transitionTriggered: true
}
```

---

### PROSES 6: Perangkingan Multi-Beacon & Resolusi Konflik Kontekstual

#### 1. Nama Proses
**Multi-Criteria Decision Making (MCDM) Spatial Conflict Resolver**

#### 2. Bagian Sistem yang Melakukan Proses
**Spatial Arbitration Layer / Context Arbiter**

#### 3. Data / Input yang Diproses
* Daftar beberapa beacon yang bersamaan berada dalam status `NEAR_ARRIVED` atau `APPROACHING` (vektor kandidat $B = \{b_1, b_2, \dots, b_k\}$).
* Atribut masing-masing kandidat:
  * RSSI terfilter ($RSSI_i$)
  * Flag bahaya kritis ($isDanger_i \in \{0, 1\}$)
  * Tren pergerakan arah ($trend_i \in [-1, 1]$)
  * Waktu sejak dibunyikan terakhir kali ($\Delta t_{last\_speak}$)

#### 4. Compute / Perhitungan yang Dilakukan
* Normalisasi min-max untuk setiap kriteria.
* Perhitungan skor utilitas berbobot (*Weighted Sum Scoring Function*):
  $$Score_i = w_d \cdot D_i + w_r \cdot R_i + w_t \cdot T_i + w_c \cdot C_i$$
  di mana $\sum w = 1.0$.

#### 5. Algoritma atau Metode yang Digunakan
* **Simple Additive Weighting (SAW) / MCDM Rule-Based Scoring**.

#### 6. Cara Kerja Algoritma
1. Di koridor kampus yang padat, penyandang disabilitas netra bisa mendeteksi pintu lab, toilet, dan tangga turun sekaligus dalam satu waktu. Jika semua dibacakan bersamaan, pengguna mengalami kebingungan kognitif (*cognitive overload*).
2. Sistem menetapkan bobot hierarki prioritas:
   * **Bahaya Fisik ($D_i$, bobot $0.45$):** Jika $isDanger = true$ (misal: bibir tangga turun), skor bahaya maksimal ($1.0$). Keselamatan jiwa selalu nomor 1.
   * **Kedekatan Sinyal ($R_i$, bobot $0.25$):** Dihitung dari normalisasi RSSI.
   * **Tren Mendekat ($T_i$, bobot $0.20$):** Sinyal yang trennya makin menguat diberi skor tinggi (pengguna sedang berjalan ke arahnya).
   * **Kesegaran Riwayat ($C_i$, bobot $0.10$):** Penanda yang belum dibacakan mendapat skor lebih tinggi dibanding yang baru saja diulang.
3. Objek dengan $\max(Score_i)$ dipilih sebagai *Primary Active Landmark*.

#### 7. Alasan Proses Dilakukan di Mobile
* Keputusan pemilihan objek terpenting harus sinkron dengan orientasi spasial pengguna detik itu juga di lapangan tanpa jeda server.

#### 8. Output yang Dihasilkan
Objek beacon terpilih tunggal yang berhak diproses untuk pemicuan pesan suara (`winningBeaconId`).

---

### PROSES 7: Estimasi Vektor Tren Pergerakan (Trajectory Slope Estimation)

#### 1. Nama Proses
**Sliding Window Linear Regression Slope for Approaching Trajectory**

#### 2. Bagian Sistem yang Melakukan Proses
**Motion & Trajectory Estimation Layer**

#### 3. Data / Input yang Diproses
* Deret waktu berisi pasangan nilai $(t_i, RSSI_i)$ untuk $k$ titik sampel terakhir (misal $k = 8$ sampel dalam rentang 3–5 detik terakhir).

#### 4. Compute / Perhitungan yang Dilakukan
* Perhitungan statistik kovariansi dan variansi waktu menggunakan metode kuadrat terkecil (*Ordinary Least Squares - OLS*):
  $$\beta = \frac{\sum_{i=1}^k (t_i - \bar{t})(RSSI_i - \bar{RSSI})}{\sum_{i=1}^k (t_i - \bar{t})^2}$$

#### 5. Algoritma atau Metode yang Digunakan
* **Linear Regression Slope Analysis (Ordinary Least Squares - OLS)**.

#### 6. Cara Kerja Algoritma
1. Gradien kemiringan garis regresi ($\beta$) merefleksikan kecepatan perubahan daya sinyal terhadap waktu ($\frac{d(RSSI)}{dt}$):
   * $\beta > +1.5\text{ dBm/detik} \implies$ Pengguna sedang **bergerak mendekat (Approaching)** ke suar.
   * $\beta < -1.5\text{ dBm/detik} \implies$ Pengguna sedang **bergerak menjauh (Departing)** dari suar.
   * $-1.5 \le \beta \le +1.5 \implies$ Pengguna sedang **stasioner / bergerak sejajar lintasan (Stationary / Tangential)**.
2. Hasil ini digunakan untuk memvalidasi pemicu suara: pesan petunjuk arah masuk hanya relevan jika pengguna sedang mendekat, bukan saat pengguna sudah melewatinya dan menjauh.

#### 7. Alasan Proses Dilakukan di Mobile
* Membutuhkan histori sampel instan lokal dengan dependensi waktu nyata presisi tinggi ($\Delta t$ lokal).

#### 8. Output yang Dihasilkan
Klasifikasi arah lintasan:
```json
{
  "beaconId": "1_101",
  "slope": 2.14,
  "motionIntent": "APPROACHING",
  "confidence": 0.88
}
```

---

### PROSES 8: Manajemen Siklus Scan Adaptif & Optimasi Daya (Dynamic BLE Duty Cycling)

#### 1. Nama Proses
**Context-Aware Adaptive BLE Duty Cycle Controller**

#### 2. Bagian Sistem yang Melakukan Proses
**Power Management & Hardware Abstraction Layer / `BleScannerService`**

#### 3. Data / Input yang Diproses
* Status pergerakan pengguna dari sensor gerak (apakah pengguna diam / duduk vs sedang berjalan kaki).
* Persentase sisa baterai ponsel ($BatteryLevel\%$).
* Densitas beacon aktif dalam jangkauan (jumlah suar aktif).

#### 4. Compute / Perhitungan yang Dilakukan
* Kalkulasi interval waktu pemindaian (*Scan Window* dan *Scan Interval*):
  $$\text{DutyCycle} = \frac{\text{ScanWindow}}{\text{ScanInterval}} \times 100\%$$
* Penentuan profil scan berbasis aturan ambang batas (*heuristic state adaptation*).

#### 5. Algoritma atau Metode yang Digunakan
* **Heuristic Adaptive Duty Cycling Control (Rule-Based Control System)**.

#### 6. Cara Kerja Algoritma
1. Pemindaian BLE tanpa jeda (*continuous Low Latency scan*) menguras baterai ponsel tuna netra dalam 3–4 jam, padahal ponsel adalah alat bantu krusial mereka sepanjang hari.
2. Algoritma mengevaluasi 3 mode dinamis:
   * **Mode Siaga/Diam (User Stationary):** Scan diatur ke mode hemat daya (`ScanInterval = 3000 ms`, `ScanWindow = 500 ms`, duty cycle $\approx 16.7\%$).
   * **Mode Navigasi Aktif (User Walking):** Jika sensor mendeteksi langkah kaki, scan beralih otomatis ke *Low Latency* (`ScanInterval = 1000 ms`, `ScanWindow = 1000 ms`, duty cycle $100\%$) agar tidak ada penanda terlewat.
   * **Mode Bahaya Terdeteksi (Hazard Near):** Tetap pada performa maksimum sampai zona bahaya berhasil dilewati.
3. Jika baterai $< 15\%$, sistem menerapkan pembatasan *duty cycle* maksimal $50\%$ secara cerdas dengan memprioritaskan peringatan bahaya.

#### 7. Alasan Proses Dilakukan di Mobile
* Mengatur langsung modul radio Bluetooth dan subsistem daya baterai lokal pada smartphone pengguna.

#### 8. Output yang Dihasilkan
Konfigurasi parameter scan native: `{ scanMode: ScanMode.LowLatency, reportDelay: 0 }` atau `{ scanMode: ScanMode.Balanced, reportDelay: 1000 }`.

---

### PROSES 9: Pencarian Indeks Landmark Lokal O(1) & Token Parsing

#### 1. Nama Proses
**Offline Composite Key Hash Table Indexing & Template String Tokenizer**

#### 2. Bagian Sistem yang Melakukan Proses
**Context Resolver Layer / `LandmarkRegistry` Store**

#### 3. Data / Input yang Diproses
* Composite Identifier string: `Major_Minor` (misal `"1_102"`).
* Dataset lokal offline berformat key-value hash (JSON / SQLite indexed table).
* Variabel konteks dinamis (jarak terestimasi $d$, status arah lintasan).

#### 4. Compute / Perhitungan yang Dilakukan
* Hashing string composite key untuk pengambilan data dalam kompleksitas waktu konstan $O(1)$.
* String interpolation / template token substitution untuk menyisipkan informasi dinamis ke dalam kalimat panduan (misal mengganti `{distance}` dengan `"dua meter"`).

#### 5. Algoritma atau Metode yang Digunakan
* **Hash-Map Composite Indexing ($O(1)$) & Deterministic Token Replacement Parsing**.

#### 6. Cara Kerja Algoritma
1. ID beacon diekstrak menjadi string unik: `key = String(major) + "_" + String(minor)`.
2. Pencarian cepat pada tabel memori hash lokal:
   $$\text{Record} = \text{LandmarksHashTable}[\text{key}]$$
3. Jika rekaman ditemukan, parser memeriksa token dinamis dalam string deskripsi:
   $$\text{FinalSpeechText} = \text{RegexReplace}(\text{template}, /\{(\w+)\}/g, \text{contextValues})$$
   Contoh: template `"Perhatian, tangga turun {distance} di depan Anda"` diubah seketika menjadi `"Perhatian, tangga turun dua meter di depan Anda"`.

#### 7. Alasan Proses Dilakukan di Mobile
* Menjamin operasi sistem **100% Offline (Zero Internet Dependency)**. Mahasiswa tuna netra tetap dapat menavigasi gedung kampus meskipun berada di area basement atau lorong tanpa sinyal seluler/Wi-Fi.

#### 8. Output yang Dihasilkan
Payload data landmark siap saji:
```json
{
  "name": "Tangga Turun Gedung A",
  "spokenText": "Perhatian, anak tangga turun dua meter di depan Anda.",
  "isDanger": true,
  "hapticPattern": "HEAVY_ALERT"
}
```

---

### PROSES 10: Deteksi Langkah & Aktivitas Pengguna via Akselerometer (Step Detection & Motion State)

#### 1. Nama Proses
**Accelerometer Vector Magnitude Peak Detection & Pedestrian Dead Reckoning (PDR)**

#### 2. Bagian Sistem yang Melakukan Proses
**Sensory Fusion Layer / `MotionDetector`**

#### 3. Data / Input yang Diproses
* Aliran data akselerasi 3-sumbu dari sensor internal smartphone: $(a_x, a_y, a_z)$ pada frekuensi $50\text{ Hz}$.

#### 4. Compute / Perhitungan yang Dilakukan
* Kalkulasi besaran magnitudo percepatan total (norm vektor euclidean):
  $$|a_t| = \sqrt{a_{x,t}^2 + a_{y,t}^2 + a_{z,t}^2}$$
* Normalisasi gravitasi: $|a_{clean}| = ||a_t| - 9.80665|$.
* Pencarian puncak gelombang (*Peak Detection*) dengan ambang batas adaptif.

#### 5. Algoritma atau Metode yang Digunakan
* **Windowed Peak Detection with Dynamic Thresholding & Zero-Crossing Rate**.

#### 6. Cara Kerja Algoritma
1. Gerakan melangkah manusia menghasilkan osilasi naik-turun pada pusat massa tubuh dengan ritme tipikal $1.2\text{–}2.5\text{ Hz}$.
2. Vektor magnitudo percepatan dihitung untuk menghilangkan pengaruh orientasi smartphone (apakah dipegang tegak, di saku, atau miring).
3. Sinyal dilewatkan ke filter *low-pass* sederhana untuk meredam getaran tangan gemetar.
4. Algoritma mendeteksi puncak gelombang lokal ($P_t$): suatu titik dianggap sebagai satu langkah kaki jika:
   $$P_t > P_{t-1} \land P_t > P_{t+1} \land P_t > \text{Threshold}_{step} \land (t_{current} - t_{last\_step}) > 300\text{ ms}$$
5. Jika tidak ada langkah terdeteksi selama $> 5$ detik, status pengguna berubah menjadi `STATIONARY`.

#### 7. Alasan Proses Dilakukan di Mobile
* Data akselerometer dihasilkan langsung oleh sensor hardware pada ponsel dengan sampling rate tinggi ($50\text{ Hz}$). Mengolah data ini di ponsel memungkinkan efisiensi daya radio (Proses 8) dan validasi apakah tuna netra sedang melangkah saat peringatan dibunyikan.

#### 8. Output yang Dihasilkan
Status mobilitas pengguna: `{ isMoving: true, stepCount: 42, cadence: 1.8 }`.

---

## 4. Matriks Ringkasan 10 Proses Komputasi

| No | Nama Proses | Input Utama | Algoritma / Metode | Kompleksitas Waktu & Memori | Alasan di Mobile |
|:---|:---|:---|:---|:---|:---|
| **1** | BLE Raw Deserialization & Bitmask Parsing | Base64 BLE Manufacturer Data | Bitwise Masking & Pattern Match | $\mathcal{O}(1)$ time, $\mathcal{O}(1)$ mem | Ekstraksi paket radio instan tanpa transmisi jaringan |
| **2** | Penghalusan Sinyal RSSI Adaptif | Raw RSSI stream, $\Delta t$ | Adaptive EMA Filtering | $\mathcal{O}(1)$ time, $\mathcal{O}(1)$ mem | Reduksi noise multi-path per paket radio ($<10\text{ ms}$) |
| **3** | Eliminasi Outlier Sinyal Ekstrem | Buffer geser $N=7$ RSSI | Rolling Median & Hampel Filter | $\mathcal{O}(N \log N)$, $\mathcal{O}(N)$ mem | Mencegah alarm palsu sebelum masuk ke sistem utama |
| **4** | Estimasi Jarak Propagasi Radio | Smoothed RSSI, TxPower, $n$ | Log-Distance Path Loss Model | $\mathcal{O}(1)$ time, $\mathcal{O}(1)$ mem | Konversi sinyal radio ke skala jarak metrik secara real-time |
| **5** | State Machine Proximity & Histeresis | Jarak $d$ / RSSI, State saat ini | FSM with Schmitt Trigger | $\mathcal{O}(1)$ time, $\mathcal{O}(1)$ mem | Menghilangkan osilasi status audio di batas threshold |
| **6** | Perangkingan Multi-Beacon | Vektor kandidat beacon aktif | MCDM Weighted Sum Model (SAW) | $\mathcal{O}(K)$ time ($K \le 10$) | Memilih suar paling penting/kritis saat sinyal tumpang tindih |
| **7** | Estimasi Tren Arah Pergerakan | Deret waktu $(t_i, RSSI_i)$ | Linear Regression Slope (OLS) | $\mathcal{O}(K)$ time ($K \le 8$) | Menentukan apakah pengguna sedang mendekat vs menjauh |
| **8** | Optimasi Siklus Scan Daya Adaptif | Status gerak IMU, level baterai | Heuristic Duty Cycle Control | $\mathcal{O}(1)$ time, $\mathcal{O}(1)$ mem | Menghemat baterai tuna netra tanpa mengorbankan keselamatan |
| **9** | Indeks Landmark Lokal & Token Parser | ID Beacon, parameter kontekstual | Hash-Map $O(1)$ & Regex Tokenizer | $\mathcal{O}(1)$ lookup, $\mathcal{O}(L)$ string | Operasi mandiri 100% offline di area tanpa sinyal internet |
| **10**| Deteksi Langkah via Akselerometer | Tri-axial IMU $(a_x, a_y, a_z)$ | Windowed Vector Peak Detection | $\mathcal{O}(1)$ per sample | Sensor internal lokal untuk membedakan pengguna diam vs jalan |

---

## 5. Rencana Integrasi & Roadmap Implementasi Kode

Berikut adalah langkah-langkah implementasi rancangan komputasi ini ke dalam codebase React Native yang ada di `mobile_app`:

### Komponen 1: Peningkatan Modul Utilitas Sinyal (`mobile_app/src/utils/`)
* **`EmaFilter.ts` (Upgrade)**: Menambahkan varian *Adaptive EMA* dengan parameter $\alpha$ dinamis yang menyesuaikan besaran lonjakan sinyal.
* **`HampelFilter.ts` (Baru)**: Mengimplementasikan rolling buffer median untuk membuang anomali sinyal sebelum masuk ke EMA.
* **`PathLossEstimator.ts` (Baru)**: Mengimplementasikan rumus Log-Distance Path Loss dengan kalibrasi parameter lingkungan $n$.

### Komponen 2: Mesin Logika Keputusan (`mobile_app/src/services/` & `hooks/`)
* **`ProximityFsm.ts` (Baru)**: Menggantikan evaluasi `if (smoothedRssi >= NEAR_THRESHOLD)` statis dengan Finite State Machine berpola Schmitt Trigger histeresis ganda.
* **`BeaconArbiter.ts` (Baru)**: Mengimplementasikan pembobotan MCDM jika terdapat beberapa beacon dalam radius dekat sekaligus.
* **`useProximityEngine.ts` (Refactor)**: Mengintegrasikan seluruh pipeline (Proses 1 s.d. 9) ke dalam hook reaktif utama.

### Komponen 3: Sensor Fusion & Battery Optimizer (Opsional / Tahap Lanjutan)
* **`MotionDetector.ts` (Baru)**: Memanfaatkan sensor akselerometer bawaan perangkat (`expo-sensors`) untuk deteksi langkah dan adaptasi duty cycle BLE.

---

## 6. Rencana Verifikasi & Validasi (Verification Plan)

### A. Pengujian Otomatis (Automated Unit Tests)
1. **Unit Test Filter Matematika**:
   * Uji `AdaptiveEmaFilter` terhadap deret data RSSI sintetis dengan noise Gaussian.
   * Uji `HampelFilter` terhadap injeksi data lonjakan anomali (misal $-30\text{ dBm}$ di tengah rata-rata $-80\text{ dBm}$) untuk memastikan nilai outlier tereduksi.
   * Uji rumus `PathLossEstimator` terhadap nilai batas (jarak $\le 0.5\text{ m}$ hingga $\ge 20\text{ m}$).
2. **Unit Test FSM & Histeresis**:
   * Simulasikan nilai sinyal yang berfluktuasi di sekitar batas (misal $-66 \to -64 \to -66 \to -64$) untuk memastikan state tidak berkedip (*no chattering*).
3. **Unit Test MCDM Arbiter**:
   * Simulasikan 2 beacon bersamaan (satu informasi umum $-60\text{ dBm}$, satu bahaya tangga $-68\text{ dBm}$). Verifikasi bahwa beacon bahaya tangga selalu keluar sebagai prioritas utama.

### B. Pengujian Manual & Verifikasi Lapangan (Field Testing)
1. **Uji Latensi Respons**:
   * Bawa smartphone mendekati Raspberry Pi Zero 2 W yang memancarkan beacon dari jarak 10 meter menuju 1 meter.
   * Amati apakah pengumuman audio berbunyi tepat ketika pengguna melintasi jarak 1.5–2 meter tanpa jeda terasa.
2. **Uji Anti-Spam / Cooldown**:
   * Berdiri diam di dekat beacon selama 60 detik. Pastikan TTS tidak mengulang pesan yang sama secara berulang-ulang tanpa alasan.
3. **Uji Offline Total**:
   * Aktifkan mode pesawat (*Airplane Mode*) dengan Bluetooth tetap menyala. Pastikan navigasi, parsing, dan suara TTS tetap berfungsi 100% normal tanpa koneksi internet.

