# SIGAP-NETRA - Beacon Module (Hardware & Firmware Layer)

Direktori ini berisi konfigurasi, skrip, dan dokumentasi untuk unit pemancar suar digital (**Smart Beacon / BLE Beacon**) menggunakan **Raspberry Pi Zero 2 W**. Berdasarkan spesifikasi, modul ini menggunakan protokol **AltBeacon**.

## Ringkasan Modul
- **Target Hardware:** Raspberry Pi Zero 2 W (BCM2710A1, Quad-core 64-bit ARM Cortex-A53, BLE 4.2).
- **Operating System:** Raspberry Pi OS Lite (64-bit) headless.
- **Bluetooth Stack:** BlueZ (via interaksi command-line antarmuka HCI).
- **Protokol Beacon:** AltBeacon (UUID, Major, Minor, TxPower: Hardcoded -59 dBm).

## Struktur File

1. `beacon_broadcaster.py`: Skrip inti Python yang membungkus antarmuka BlueZ (`hcitool`) untuk mengirim paket advertensi **AltBeacon**.
2. `config.json`: Penyimpan konfigurasi identitas UUID Global (digunakan untuk seluruh kampus), Major (ID Gedung), dan Minor (ID Titik). Format ini di-*load* oleh skrip Python setiap kali dimulai.
3. `sigap-beacon.service`: Konfigurasi layanan daemon OS (`systemd`) agar pemancar hidup secara mandiri sejak Raspberry Pi melakukan proses *boot*.
4. `setup.sh`: Skrip instalasi otomatis untuk memasang dependensi (`python3`, `bluez`), meletakkan file ke `/opt/sigap-netra/beacon`, dan mengaktifkan layanan systemd.

## Panduan Instalasi (Pada Raspberry Pi)

1. Pindahkan seluruh isi direktori ini ke dalam Raspberry Pi Zero 2 W Anda.
2. Navigasikan ke dalam folder menggunakan terminal:
   ```bash
   cd path/to/beacon
   ```
3. Sesuaikan file `config.json` untuk merefleksikan identitas titik ini. Contoh:
   - `major`: 1 (Misal: Gedung A)
   - `minor`: 101 (Misal: Lantai 1, Titik 1)
4. Jalankan skrip setup (membutuhkan koneksi internet dan akses `sudo`):
   ```bash
   chmod +x setup.sh
   sudo ./setup.sh
   ```
5. Periksa status layanan untuk memastikan pemancar berjalan normal:
   ```bash
   systemctl status sigap-beacon.service
   ```
   
> **Note**: Setiap kali Anda mengubah `config.json` di masa mendatang, Anda cukup me-restart layanannya dengan perintah: `sudo systemctl restart sigap-beacon.service`.
