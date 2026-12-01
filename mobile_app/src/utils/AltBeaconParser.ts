import { Buffer } from 'buffer';

/** UUID Global resmi jaringan suar SIGAP-NETRA (harus sama dengan beacon/config.json) */
export const SIGAP_BEACON_UUID = 'E2C56DB5-DFFB-48D2-B060-D0F5A71096E0';

const ALTBEACON_MIN_BYTES = 25; // 2 (mfgId) + 2 (code) + 16 (uuid) + 2 (major) + 2 (minor) + 1 (txPower)
const DEFAULT_TX_POWER = -59;

export interface ParsedAltBeacon {
  uuid: string;
  major: number;
  minor: number;
  beaconId: string;
  txPower: number;
}

/**
 * Mengubah string UUID berformat strip menjadi 32 karakter hex huruf kecil.
 */
export function normalizeUuid(uuid: string): string {
  return uuid.replace(/-/g, '').toLowerCase();
}

/**
 * Memformat 16 byte buffer menjadi UUID standar 8-4-4-4-12 huruf besar.
 */
function formatUuidBytes(bytes: Uint8Array): string {
  const hex = Buffer.from(bytes).toString('hex').toUpperCase();
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

/**
 * Deserialisasi paket Manufacturer Data AltBeacon (Base64).
 *
 * Tata letak byte:
 * - [0..1]   : Company ID Radius Networks / Broadcom (0x18, 0x01)
 * - [2..3]   : AltBeacon Code (0xBE, 0xAC)
 * - [4..19]  : Beacon UUID (16 byte)
 * - [20..21] : Major ID (UInt16 Big-Endian)
 * - [22..23] : Minor ID (UInt16 Big-Endian)
 * - [24]     : Reference TxPower pada 1 meter (Int8 Two's Complement)
 * - [25]     : Reserved byte (opsional)
 */
export function parseAltBeaconManufacturerData(
  base64Data: string,
  expectedUuid: string = SIGAP_BEACON_UUID,
): ParsedAltBeacon | null {
  if (!base64Data) return null;

  let mfgData: Buffer;
  try {
    mfgData = Buffer.from(base64Data, 'base64');
  } catch {
    return null;
  }

  if (mfgData.length < ALTBEACON_MIN_BYTES) {
    return null;
  }

  // Validasi header Radius Networks (0x18, 0x01) & AltBeacon Code (0xBE, 0xAC)
  if (
    mfgData[0] !== 0x18 ||
    mfgData[1] !== 0x01 ||
    mfgData[2] !== 0xbe ||
    mfgData[3] !== 0xac
  ) {
    return null;
  }

  const rawUuidHex = Buffer.from(mfgData.subarray(4, 20)).toString('hex').toLowerCase();
  if (expectedUuid && rawUuidHex !== normalizeUuid(expectedUuid)) {
    return null;
  }

  const major = mfgData.readUInt16BE(20);
  const minor = mfgData.readUInt16BE(22);
  const rawTxPower = mfgData.readInt8(24);
  const txPower = rawTxPower < 0 && rawTxPower >= -100 ? rawTxPower : DEFAULT_TX_POWER;

  return {
    uuid: formatUuidBytes(mfgData.subarray(4, 20)),
    major,
    minor,
    beaconId: `${major}_${minor}`,
    txPower,
  };
}
