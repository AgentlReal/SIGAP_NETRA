import os
import sys
import json
import time
import subprocess
import logging

# Setup Logging
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')

CONFIG_FILE = os.path.join(os.path.dirname(__file__), 'config.json')

def load_config():
    if not os.path.exists(CONFIG_FILE):
        logging.error(f"Config file {CONFIG_FILE} not found!")
        sys.exit(1)
    with open(CONFIG_FILE, 'r') as f:
        return json.load(f)

def format_hex_string(uuid_str):
    """Mengubah string UUID 'E2C56DB5-DFFB-48D2-B060-D0F5A71096E0' menjadi list of hex string 'E2 C5 6D...' """
    clean_uuid = uuid_str.replace('-', '')
    if len(clean_uuid) != 32:
        logging.error("UUID tidak valid, harus 32 karakter hexadecimal (tanpa tanda hubung).")
        sys.exit(1)
    return [clean_uuid[i:i+2] for i in range(0, len(clean_uuid), 2)]

def int_to_hex(value, num_bytes):
    """Mengubah integer menjadi list of hex string berdasarkan jumlah byte yang ditentukan."""
    hex_str = f"{value:0{num_bytes * 2}X}"
    return [hex_str[i:i+2] for i in range(0, len(hex_str), 2)]

def run_command(command):
    """Menjalankan perintah shell dan mereturn status."""
    try:
        logging.info(f"Executing: {' '.join(command)}")
        # Menggunakan capture_output untuk menangkap pesan error asli dari hciconfig
        result = subprocess.run(command, check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        return True
    except subprocess.CalledProcessError as e:
        logging.error(f"Command failed: {e}")
        if e.stderr:
            logging.error(f"Error output: {e.stderr.strip()}")
        return False

def setup_bluetooth():
    """Membawa interface hci0 up dan mematikan mode scan untuk efisiensi daya."""
    # Pastikan bluetooth tidak diblokir oleh rfkill (sering terjadi di RPi)
    run_command(['sudo', 'rfkill', 'unblock', 'bluetooth'])
    time.sleep(1) # Beri waktu sejenak agar interface siap
    
    run_command(['sudo', 'hciconfig', 'hci0', 'up'])
    run_command(['sudo', 'hciconfig', 'hci0', 'noscan'])

def broadcast_altbeacon(uuid_hex, major_hex, minor_hex):
    """
    Membangun dan mengirimkan paket AltBeacon menggunakan hcitool.
    Sesuai spesifikasi AltBeacon:
    - OGF = 0x08, OCF = 0x0008
    - Panjang total (Command Param Length) = 0x1F (31 bytes)
    - Flags: 02 01 1A (LE General Discoverable Mode, BR/EDR Not Supported)
    - Mfg Data Length: 0x1B (27 bytes value + 1 byte type = 28 bytes total length for this AD structure)
    - Data Type: 0xFF (Manufacturer Specific Data)
    - Mfg ID: 0x18 0x01 (Radius Networks)
    - Beacon Code: 0xBE 0xAC
    - Beacon ID (20 bytes) = UUID (16) + Major (2) + Minor (2)
    - Reference RSSI = 0xC5 (-59 dBm hardcoded sesuai kesepakatan)
    - Reserved = 0x00
    """
    
    # Header & Flags
    cmd_header = ['sudo', 'hcitool', '-i', 'hci0', 'cmd', '0x08', '0x0008']
    param_length = ['1F']
    flags = ['02', '01', '1A']
    
    # Manufacturer Specific Data
    mfg_ad_length = ['1B']
    mfg_ad_type = ['FF']
    mfg_id = ['18', '01'] # Radius Networks Company Identifier
    beacon_code = ['BE', 'AC']
    
    # Identitas & RSSI
    rssi_hex = ['C5'] # Hardcode -59 dBm dalam Two's Complement
    reserved_hex = ['00']
    
    # Gabungkan semua komponen data advertensi
    ad_data = (param_length + flags + mfg_ad_length + mfg_ad_type + 
               mfg_id + beacon_code + uuid_hex + major_hex + minor_hex + 
               rssi_hex + reserved_hex)
    
    full_command = cmd_header + ad_data
    
    # Jalankan perintah ke HCI controller
    if run_command(full_command):
        logging.info("Paket advertensi AltBeacon berhasil diinjeksi.")
        
        # Atur interval advertensi menjadi 100ms (10 kali per detik)
        # HCI Command: OGF 0x08, OCF 0x0006 (LE Set Advertising Parameters)
        # Interval: 0x00A0 (160 * 0.625ms = 100ms). Disusun dalam Little Endian -> A0 00
        adv_params_cmd = [
            'sudo', 'hcitool', '-i', 'hci0', 'cmd', '0x08', '0x0006',
            'A0', '00', # Min interval 100ms
            'A0', '00', # Max interval 100ms
            '03',       # Type: Non-connectable undirected
            '00', '00', '00', '00', '00', '00', '00', '00', # Address params
            '07',       # Channel map (All channels)
            '00'        # Filter policy
        ]
        run_command(adv_params_cmd)
        
        # Atur agar device mulai memancarkan (advertising) dengan interval spesifik (leadv 3)
        run_command(['sudo', 'hciconfig', 'hci0', 'leadv', '3'])
    else:
        logging.error("Gagal menginjeksi paket AltBeacon.")

def main():
    logging.info("Memulai SIGAP-NETRA Beacon Service (AltBeacon)...")
    config = load_config()
    
    uuid_hex = format_hex_string(config['uuid'])
    major_hex = int_to_hex(config['major'], 2)
    minor_hex = int_to_hex(config['minor'], 2)
    
    logging.info(f"Target UUID:   {config['uuid']}")
    logging.info(f"Target Major:  {config['major']}")
    logging.info(f"Target Minor:  {config['minor']}")
    logging.info(f"TxPower (Ref): -59 dBm (Hardcoded)")
    
    setup_bluetooth()
    broadcast_altbeacon(uuid_hex, major_hex, minor_hex)
    
    # Skrip akan terus hidup untuk menjaga service systemd tetap berjalan.
    # Kita tidak perlu mengirim ulang data jika controller sudah diset 'leadv', 
    # karena controller Bluetooth pada RPi akan terus memancarkannya secara hardware-level.
    # Namun, kita tetap dalam loop untuk menjaga daemon hidup.
    try:
        while True:
            time.sleep(3600) # Tidur, tidak membebani CPU
    except KeyboardInterrupt:
        logging.info("Service dihentikan oleh user.")
        # Matikan advertising saat keluar
        run_command(['sudo', 'hciconfig', 'hci0', 'noleadv'])
        sys.exit(0)

if __name__ == "__main__":
    main()
