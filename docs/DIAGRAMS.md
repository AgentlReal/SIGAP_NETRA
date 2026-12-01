# Dokumentasi Diagram Sistem SIGAP-NETRA

Kumpulan sumber diagram (Mermaid) dan berkas gambar hasil render beresolusi tinggi (`docs/diagrams/*.png`) untuk kebutuhan spesifikasi teknis dan proposal proyek.

## 1. Metode Pengembangan Sistem (Iterative Prototyping)

```mermaid
flowchart LR
    A["1. Analisis Kebutuhan<br/>& Observasi Lapangan"] --> B["2. Perancangan Sistem<br/>(BLE, FSM, UI Aksesibel)"]
    B --> C["3. Pembangunan Prototipe<br/>(RPi Beacon & App Expo)"]
    C --> D["4. Pengujian & Kalibrasi<br/>(RSSI, Histeresis, TTS)"]
    D --> E["5. Evaluasi &<br/>Penyempurnaan"]
    E -->|Umpan Balik Kalibrasi| B
    E -->|Siap Pakai| F["6. Implementasi Final<br/>& Dokumentasi"]
```

## 2. Arsitektur Sistem Offline-First

```mermaid
flowchart LR
    subgraph BEACON ["Perangkat Tambahan: Smart Beacon (Raspberry Pi Zero 2 W)"]
        CFG["config.json<br/>(UUID, Major, Minor, TxPower)"] --> PY["beacon_broadcaster.py<br/>(BlueZ HCI / systemd)"]
    end

    subgraph WIRELESS ["Jaringan Nirkabel: BLE 4.2 (Zero Internet)"]
        ADV["Paket AltBeacon 0xBEAC<br/>2.4 GHz Advertising @ 100 ms"]
    end

    subgraph MOBILE ["Perangkat Mobile Client (Android / iOS - React Native Expo)"]
        SCAN["BleScannerService<br/>(react-native-ble-plx)"] --> PARSE["AltBeaconParser<br/>(Cek >=25B & UUID)"]
        PARSE --> SIG["Signal Processing<br/>(Hampel -> Adaptive EMA -> LDPL & OLS)"]
        SIG --> DEC["Decision Engine<br/>(ProximityFsm -> BeaconArbiter SAW)"]
        DB["landmarks.json<br/>(Hash Table O(1) & Peta 2D)"] --> DEC
        VOICE["Offline Voice Assistant<br/>(STT id-ID -> IntentParser -> SpatialCalc)"] --> OUT
        DB --> VOICE
        DEC --> OUT["SpeechCoordinator (Preemptive)<br/>-> TTS (expo-speech) & Haptics + UI TalkBack"]
    end

    PY --> ADV --> SCAN
```

## 3. Use Case Diagram

```mermaid
flowchart LR
    User(("Pengguna<br/>Disabilitas Netra"))
    Beacon(("Smart Beacon<br/>RPi Zero 2 W"))

    subgraph SYS ["Sistem Navigasi SIGAP-NETRA"]
        UC1(["UC-01: Mulai / Hentikan Navigasi"])
        UC2(["UC-02: Validasi Izin, GPS & Bluetooth"])
        UC3(["UC-03: Pindai & Filter Sinyal AltBeacon"])
        UC4(["UC-04: Terima Panduan Suara Kontekstual"])
        UC5(["UC-05: Terima Peringatan Bahaya Haptik & Audio"])
        UC6(["UC-06: Tanya Asisten Suara Offline (STT)"])
        UC7(["UC-07: Gunakan Pertanyaan Cepat (Chips)"])
    end

    User --> UC1
    User --> UC4
    User --> UC6
    User --> UC7
    UC1 -. "<<include>>" .-> UC2
    UC1 -. "<<include>>" .-> UC3
    UC3 -. "<<include>>" .-> UC4
    UC5 -. "<<extend>>" .-> UC4
    Beacon --> UC3
```

## 4. Activity Diagram Alur Utama

```mermaid
flowchart TD
    Start((Mulai)) --> TapStart["Pengguna menekan 'Mulai Navigasi Kampus'"]
    TapStart --> CheckPerm{"Izin Lokasi, GPS,<br/>& Bluetooth Aktif?"}
    CheckPerm -->|Tidak| WarnAudio["Umumkan pesan gangguan via TTS + Haptik<br/>& hentikan status memindai"]
    WarnAudio --> EndNode((Selesai))
    CheckPerm -->|Ya| ScanLoop["Pindai paket BLE & validasi AltBeacon UUID"]
    ScanLoop --> Signal["Hampel Filter -> Adaptive EMA -> LDPL -> OLS"]
    Signal --> FsmArbiter["ProximityFsm (Histeresis) -> MCDM BeaconArbiter"]
    FsmArbiter --> InRange{"Ada kandidat di zona<br/>APPROACHING / NEAR?"}
    InRange -->|Tidak| ClearUI["Kosongkan landmark aktif -> Mode Memindai"]
    ClearUI --> ScanLoop
    InRange -->|Ya| UpdateUI["Perbarui UI Landmark, Jarak, & Status Bahaya"]
    UpdateUI --> NearCheck{"State = NEAR_ARRIVED<br/>& Cooldown 20s terpenuhi?"}
    NearCheck -->|Tidak| ScanLoop
    NearCheck -->|Ya| Arbitrate["SpeechCoordinator:<br/>DANGER preemptive vs NAVIGATION"]
    Arbitrate --> Speak["Putar TTS (id-ID) + Getaran Haptik"]
    Speak --> ScanLoop
```

## 5. Struktur Data Lokal (`landmarks.json`) & Pemetaan Paket

```mermaid
erDiagram
    ALTBEACON_PACKET ||--|| LANDMARK_REGISTRY : "dipetakan via major_minor"
    LANDMARK_REGISTRY ||--o| BEACON_RUNTIME_STATE : "memiliki state aktif"

    ALTBEACON_PACKET {
        string companyId "0x18 0x01"
        string beaconCode "0xBE 0xAC"
        string uuid "16-byte SIGAP UUID"
        int major "UInt16 BE"
        int minor "UInt16 BE"
        int txPower "Int8 (-59 dBm)"
        int rawRssi "dBm"
    }

    LANDMARK_REGISTRY {
        string beaconId PK "Format major_minor"
        string name "Nama landmark"
        string description "Pesan TTS + token {distance}"
        boolean isDanger "Flag bahaya kritis"
        string_array aliases "Kata kunci STT"
        json position "Koordinat {x, y} meter"
    }

    BEACON_RUNTIME_STATE {
        string beaconId FK
        float smoothedRssi "Hasil Hampel + Adaptive EMA"
        float distance "Estimasi LDPL (meter)"
        string fsmState "OUT_OF_RANGE | APPROACHING | NEAR_ARRIVED"
        string motionIntent "APPROACHING | DEPARTING | STATIONARY"
        long lastSpokenTime "Timestamp cooldown (ms)"
    }
```
