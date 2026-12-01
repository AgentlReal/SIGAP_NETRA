import json
import logging
import os
import signal
import subprocess
import sys
import time

# Setup Logging
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')

CONFIG_FILE = os.path.join(os.path.dirname(__file__), 'config.json')
DEFAULT_TX_POWER = -59


def load_config():
    if not os.path.exists(CONFIG_FILE):
        logging.error(f"Config file {CONFIG_FILE} not found!")
        sys.exit(1)
    with open(CONFIG_FILE, 'r', encoding='utf-8') as f:
        return json.load(f)


def format_hex_string(uuid_str):
    """Mengubah string UUID 'E2C56DB5-DFFB-48D2-B060-D0F5A71096E0' menjadi list of hex string 'E2 C5 6D...'"""
    clean_uuid = uuid_str.replace('-', '')
    if len(clean_uuid) != 32:
        logging.error("UUID tidak valid, harus 32 karakter hexadecimal (tanpa tanda hubung).")
        sys.exit(1)
    try:
        int(clean_uuid, 16)
    except ValueError:
        logging.error("UUID mengandung karakter non-hexadecimal.")
        sys.exit(1)
    return [clean_uuid[i:i + 2].upper() for i in range(0, len(clean_uuid), 2)]


def int_to_hex(value, num_bytes):
    """Mengubah integer tak bertanda menjadi list of hex string Big-Endian."""
    max_val = (1 << (num_bytes * 8)) - 1
    if not isinstance(value, int) or value < 0 or value > max_val:
        logging.error(f"Nilai {value} di luar rentang 0..{max_val}.")
        sys.exit(1)
    hex_str = f"{value:0{num_bytes * 2}X}"
    return [hex_str[i:i + 2] for i in range(0, len(hex_str), 2)]


def signed_int8_to_hex(value):
    """Mengubah signed integer 8-bit (-100..0 dBm) menjadi representasi Two's Complement hex."""
    if not isinstance(value, int) or value < -100 or value > 0:
        logging.error(f"txPower {value} harus berupa integer antara -100 dan 0 dBm.")
        sys.exit(1)
    return [f"{value & 0xFF:02X}"]


def run_command(command):
    """Menjalankan perintah shell dan mereturn status."""
    try:
        logging.info(f"Executing: {' '.join(command)}")
        subprocess.run(command, check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        return True
    except subprocess.CalledProcessError as e:
        logging.error(f"Command failed: {e}")
        if e.stderr:
            logging.error(f"Error output: {e.stderr.strip()}")
        return False


def setup_bluetooth():
    """Membawa interface hci0 up, menghentikan advertising lama, dan mematikan mode scan."""
    run_command(['sudo', 'rfkill', 'unblock', 'bluetooth'])
    time.sleep(1)

    run_command(['sudo', 'hciconfig', 'hci0', 'up'])
    # Pastikan advertising sebelumnya dimatikan agar HCI Set Advertising Params tidak ditolak
    run_command(['sudo', 'hciconfig', 'hci0', 'noleadv'])
    run_command(['sudo', 'hciconfig', 'hci0', 'noscan'])


def broadcast_altbeacon(uuid_hex, major_hex, minor_hex, rssi_hex):
    """
    Membangun dan mengirimkan paket AltBeacon menggunakan hcitool.
    Sesuai spesifikasi AltBeacon:
    - OGF = 0x08, OCF = 0x0008
    - Panjang total (Command Param Length) = 0x1F (31 bytes)
    - Flags: 02 01 1A (LE General Discoverable Mode, BR/EDR Not Supported)
    - Mfg Data Length: 0x1B (27 bytes value + 1 byte type = 28 bytes total AD structure)
    - Data Type: 0xFF (Manufacturer Specific Data)
    - Mfg ID: 0x18 0x01 (Radius Networks)
    - Beacon Code: 0xBE 0xAC
    - Beacon ID (20 bytes) = UUID (16) + Major (2) + Minor (2)
    - Reference RSSI = Two's Complement (default -59 dBm / 0xC5)
    - Reserved = 0x00
    """
    cmd_header = ['sudo', 'hcitool', '-i', 'hci0', 'cmd', '0x08', '0x0008']
    param_length = ['1F']
    flags = ['02', '01', '1A']

    mfg_ad_length = ['1B']
    mfg_ad_type = ['FF']
    mfg_id = ['18', '01']  # Radius Networks Company Identifier
    beacon_code = ['BE', 'AC']
    reserved_hex = ['00']

    ad_data = (
        param_length
        + flags
        + mfg_ad_length
        + mfg_ad_type
        + mfg_id
        + beacon_code
        + uuid_hex
        + major_hex
        + minor_hex
        + rssi_hex
        + reserved_hex
    )

    # Atur interval advertensi 100ms sebelum mengaktifkan leadv
    adv_params_cmd = [
        'sudo', 'hcitool', '-i', 'hci0', 'cmd', '0x08', '0x0006',
        'A0', '00',  # Min interval 100ms
        'A0', '00',  # Max interval 100ms
        '03',        # Type: Non-connectable undirected
        '00', '00', '00', '00', '00', '00', '00', '00',
        '07',        # Channel map (All channels)
        '00',        # Filter policy
    ]

    if not run_command(adv_params_cmd):
        logging.error("Gagal mengatur parameter advertensi BLE.")
        sys.exit(1)

    if run_command(cmd_header + ad_data):
        logging.info("Paket advertensi AltBeacon berhasil diinjeksi.")
        if not run_command(['sudo', 'hciconfig', 'hci0', 'leadv', '3']):
            logging.error("Gagal mengaktifkan mode LE advertising.")
            sys.exit(1)
    else:
        logging.error("Gagal menginjeksi paket AltBeacon.")
        sys.exit(1)


def shutdown_advertising(signum=None, _frame=None):
    """Mematikan BLE advertising secara bersih saat SIGINT/SIGTERM (systemctl stop/restart)."""
    logging.info(f"Menerima sinyal penghentian ({signum}), menonaktifkan advertising hci0...")
    run_command(['sudo', 'hciconfig', 'hci0', 'noleadv'])
    sys.exit(0)


def main():
    signal.signal(signal.SIGINT, shutdown_advertising)
    signal.signal(signal.SIGTERM, shutdown_advertising)

    logging.info("Memulai SIGAP-NETRA Beacon Service (AltBeacon)...")
    config = load_config()

    uuid_hex = format_hex_string(config['uuid'])
    major_hex = int_to_hex(config['major'], 2)
    minor_hex = int_to_hex(config['minor'], 2)
    tx_power = config.get('txPower', DEFAULT_TX_POWER)
    rssi_hex = signed_int8_to_hex(tx_power)

    logging.info(f"Target UUID:   {config['uuid']}")
    logging.info(f"Target Major:  {config['major']}")
    logging.info(f"Target Minor:  {config['minor']}")
    logging.info(f"TxPower (Ref): {tx_power} dBm (0x{rssi_hex[0]})")

    setup_bluetooth()
    broadcast_altbeacon(uuid_hex, major_hex, minor_hex, rssi_hex)

    while True:
        time.sleep(3600)


if __name__ == "__main__":
    main()
