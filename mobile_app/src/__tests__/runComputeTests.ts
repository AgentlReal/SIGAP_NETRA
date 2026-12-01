import { Buffer } from 'buffer';
import { BeaconArbiter } from '../services/BeaconArbiter';
import type { BeaconCandidate } from '../services/BeaconArbiter';
import { ProximityFsm } from '../services/ProximityFsm';
import {
  parseAltBeaconManufacturerData,
  SIGAP_BEACON_UUID,
} from '../utils/AltBeaconParser';
import { AdaptiveEmaFilter } from '../utils/EmaFilter';
import { HampelFilter } from '../utils/HampelFilter';
import { PathLossEstimator } from '../utils/PathLossEstimator';
import { TrajectoryEstimator } from '../utils/TrajectoryEstimator';

function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(`[ASSERTION FAILED]: ${message}`);
  }
  console.log(`  ✓ ${message}`);
}

function buildAltBeaconBase64(
  uuidHex: string,
  major: number,
  minor: number,
  txPower: number,
  includeReserved = true,
): string {
  const bytes: number[] = [0x18, 0x01, 0xbe, 0xac];
  const clean = uuidHex.replace(/-/g, '');
  for (let i = 0; i < clean.length; i += 2) {
    bytes.push(parseInt(clean.slice(i, i + 2), 16));
  }
  bytes.push((major >> 8) & 0xff, major & 0xff);
  bytes.push((minor >> 8) & 0xff, minor & 0xff);
  bytes.push(txPower & 0xff);
  if (includeReserved) {
    bytes.push(0x00);
  }
  return Buffer.from(bytes).toString('base64');
}

console.log('=== MENJALANKAN PENGUJIAN UNIT KOMPUTASI MOBILE SIGAP-NETRA ===\n');

// 1. Test Adaptive EMA Filter
console.log('[TEST 1] Pengujian AdaptiveEmaFilter');
{
  const ema = new AdaptiveEmaFilter(0.2, 8.0);
  assert(ema.getCurrentValue() === null, 'Initial value harus null');

  const first = ema.filter(-80);
  assert(first === -80, 'Nilai pertama harus sama dengan input');

  // Input mendekati (deviasi kecil)
  const second = ema.filter(-79);
  assert(second < -79 && second > -80, 'Penghalusan deviasi kecil berjalan halus');

  // Lonjakan besar (deviasi besar, alpha dinamis membesar)
  const jump = ema.filter(-50);
  assert(jump > -70, 'Lonjakan besar direspons cepat oleh alpha adaptif');
}

// 2. Test Hampel Filter Outlier Rejection
console.log('\n[TEST 2] Pengujian HampelFilter Outlier Rejection');
{
  const hampel = new HampelFilter(7, 3.0);
  hampel.filter(-80);
  hampel.filter(-81);
  hampel.filter(-79);
  hampel.filter(-80);
  hampel.filter(-80);
  hampel.filter(-81);

  const filteredOutlier = hampel.filter(-30);
  assert(
    filteredOutlier <= -75,
    `Outlier -30 dBm berhasil ditolak dan diganti median (~${filteredOutlier})`,
  );

  const normal = hampel.filter(-79);
  assert(normal === -79, 'Sinyal wajar berikutnya lolos tanpa distorsi');
}

// 3. Test Path Loss Estimator
console.log('\n[TEST 3] Pengujian PathLossEstimator');
{
  const estimator = new PathLossEstimator({ pathLossExponent: 2.5 });

  const d1 = estimator.estimateDistance(-59, -59);
  assert(
    Math.abs(d1 - 1.0) < 0.05,
    `Jarak pada TxPower harus 1.0 meter (didapat: ${d1.toFixed(2)}m)`,
  );

  const dFar = estimator.estimateDistance(-75, -59);
  assert(dFar > 3.0, `Sinyal -75 dBm harus berjarak > 3m (didapat: ${dFar.toFixed(2)}m)`);

  assert(estimator.formatSpokenDistance(0.8) === 'kurang dari satu meter', 'Format jarak < 1m benar');
  assert(estimator.formatSpokenDistance(2.1) === 'sekitar 2 meter', 'Format jarak 2.1m benar');
}

// 4. Test Trajectory Estimator
console.log('\n[TEST 4] Pengujian TrajectoryEstimator');
{
  const trajectory = new TrajectoryEstimator(8, 0.8);
  const baseTime = Date.now();

  trajectory.addSample(-85, baseTime);
  trajectory.addSample(-82, baseTime + 1000);
  trajectory.addSample(-78, baseTime + 2000);
  const resultApproach = trajectory.addSample(-72, baseTime + 3000);

  assert(
    resultApproach.slope > 0,
    `Kemiringan garis regresi harus positif (${resultApproach.slope.toFixed(2)} dBm/s)`,
  );
  assert(
    resultApproach.intent === 'APPROACHING',
    `Intent harus APPROACHING (didapat: ${resultApproach.intent})`,
  );
}

// 5. Test Proximity FSM Schmitt Trigger Hysteresis
console.log('\n[TEST 5] Pengujian ProximityFsm dengan Kontrol Histeresis');
{
  const fsm = new ProximityFsm({
    nearEnterThreshold: -72,
    nearExitThreshold: -78,
    approachThreshold: -86,
    confirmationSamples: 2,
  });

  assert(fsm.getCurrentState() === 'OUT_OF_RANGE', 'State awal OUT_OF_RANGE');

  fsm.update(-80);
  const rApproach = fsm.update(-80);
  assert(rApproach.currentState === 'APPROACHING', 'Beralih ke APPROACHING setelah 2 sampel konfirmasi');

  fsm.update(-70);
  const rNear = fsm.update(-70);
  assert(rNear.currentState === 'NEAR_ARRIVED', 'Beralih ke NEAR_ARRIVED');
  assert(rNear.isTriggerArrival === true, 'Pemicu kedatangan (isTriggerArrival) aktif');

  fsm.update(-74);
  const rFluctuation = fsm.update(-74);
  assert(
    rFluctuation.currentState === 'NEAR_ARRIVED',
    'Histeresis mencegah osilasi keluar pada -74 dBm',
  );

  fsm.update(-82);
  const rExit = fsm.update(-82);
  assert(
    rExit.currentState === 'APPROACHING',
    'Keluar ke APPROACHING setelah turun melampaui histeresis -78 dBm',
  );
}

// 6. Test Multi-Beacon Arbiter (MCDM SAW)
console.log('\n[TEST 6] Pengujian BeaconArbiter Multi-Criteria Decision Making');
{
  const arbiter = new BeaconArbiter();
  const now = Date.now();

  const candidates: BeaconCandidate[] = [
    {
      beaconId: '1_101',
      name: 'Pintu Utama Lobi',
      rssi: -62,
      isDanger: false,
      intent: 'APPROACHING',
      lastSpokenTime: now - 15000,
    },
    {
      beaconId: '1_102',
      name: 'Tangga Turun',
      rssi: -70,
      isDanger: true,
      intent: 'APPROACHING',
      lastSpokenTime: now - 25000,
    },
  ];

  const winner = arbiter.selectPrimaryBeacon(candidates, now);
  assert(
    winner !== null && winner.beaconId === '1_102',
    'Tangga Turun (isDanger = true) harus dimenangkan oleh Arbiter',
  );
}

// 7. Test AltBeacon Binary Parser & UUID Filtering
console.log('\n[TEST 7] Pengujian AltBeaconParser (Buffer Bounds & UUID Validation)');
{
  const validBase64 = buildAltBeaconBase64(SIGAP_BEACON_UUID, 1, 102, -59, true);
  const parsed = parseAltBeaconManufacturerData(validBase64);
  assert(
    parsed !== null &&
      parsed.beaconId === '1_102' &&
      parsed.txPower === -59 &&
      parsed.uuid === SIGAP_BEACON_UUID,
    'Paket AltBeacon SIGAP-NETRA valid berhasil diparsing (1_102, -59 dBm)',
  );

  const foreignBase64 = buildAltBeaconBase64(
    'FFFFFFFF-FFFF-4FFF-8FFF-FFFFFFFFFFFF',
    1,
    102,
    -59,
    true,
  );
  assert(
    parseAltBeaconManufacturerData(foreignBase64) === null,
    'Paket AltBeacon dengan UUID pihak ketiga ditolak',
  );

  // Paket terpotong 24 byte (tanpa txPower di byte index 24)
  const truncated24 = Buffer.from(
    Buffer.from(validBase64, 'base64').subarray(0, 24),
  ).toString('base64');
  assert(
    parseAltBeaconManufacturerData(truncated24) === null,
    'Paket korup < 25 byte ditolak dengan aman tanpa out-of-bounds',
  );
}

console.log('\n======================================================');
console.log('✅ SEMUA PENGUJIAN KOMPUTASI MOBILE BERHASIL 100%! ✅');
console.log('======================================================\n');
