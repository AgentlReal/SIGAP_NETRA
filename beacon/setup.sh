#!/bin/bash

# Pastikan script dijalankan sebagai root
if [ "$EUID" -ne 0 ]
  then echo "Harap jalankan script ini sebagai root (sudo ./setup.sh)"
  exit
fi

echo "Memulai Instalasi SIGAP-NETRA Beacon Broadcaster..."

# 1. Update sistem dan instal dependensi (Python 3 & BlueZ)
echo "Menginstal dependensi..."
apt-get update
apt-get install -y python3 bluez

# 2. Siapkan direktori opt
echo "Menyiapkan direktori /opt/sigap-netra/beacon..."
mkdir -p /opt/sigap-netra/beacon
cp beacon_broadcaster.py /opt/sigap-netra/beacon/
cp config.json /opt/sigap-netra/beacon/
chmod +x /opt/sigap-netra/beacon/beacon_broadcaster.py

# 3. Setup Systemd Service
echo "Mengonfigurasi layanan systemd..."
cp sigap-beacon.service /etc/systemd/system/
systemctl daemon-reload
systemctl enable sigap-beacon.service
systemctl restart sigap-beacon.service

echo "Instalasi Selesai!"
echo "Anda dapat melihat status layanan dengan: systemctl status sigap-beacon.service"
echo "Untuk melihat log: journalctl -u sigap-beacon.service -f"
