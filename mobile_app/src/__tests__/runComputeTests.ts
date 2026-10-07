import { EmaFilter, AdaptiveEmaFilter } from '../utils/EmaFilter.ts';
import { HampelFilter } from '../utils/HampelFilter.ts';
import { PathLossEstimator } from '../utils/PathLossEstimator.ts';
import { TrajectoryEstimator } from '../utils/TrajectoryEstimator.ts';
import { ProximityFsm } from '../services/ProximityFsm.ts';
import { BeaconArbiter } from '../services/BeaconArbiter.ts';
import type { BeaconCandidate } from '../services/BeaconArbiter.ts';

function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(`[ASSERTION FAILED]: ${message}`);
  }
  console.log(`  ✓ ${message}`);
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
  // Masukkan baseline sinyal sekitar -80 dBm
  hampel.filter(-80);
  hampel.filter(-81);
  hampel.filter(-79);
  hampel.filter(-80);
  hampel.filter(-80);
  hampel.filter(-81);

  // Injeksi sinyal anomali lonjakan liar (-30 dBm)
  const filteredOutlier = hampel.filter(-30);
  assert(filteredOutlier <= -75, `Outlier -30 dBm berhasil ditolak dan diganti median (~${filteredOutlier})`);

  // Sinyal normal berikutnya
  const normal = hampel.filter(-79);
  assert(normal === -79, 'Sinyal wajar berikutnya lolos tanpa distorsi');
}

// 3. Test Path Loss Estimator
console.log('\n[TEST 3] Pengujian PathLossEstimator');
{
  const estimator = new PathLossEstimator({ pathLossExponent: 2.5 });
  
  // RSSI sama dengan TxPower (-59 dBm) harus menghasilkan ~1.0 meter
  const d1 = estimator.estimateDistance(-59, -59);
  assert(Math.abs(d1 - 1.0) < 0.05, `Jarak pada TxPower harus 1.0 meter (didapat: ${d1.toFixed(2)}m)`);

  // RSSI lebih lemah (-75 dBm) harus menghasilkan jarak lebih jauh
  const dFar = estimator.estimateDistance(-75, -59);
  assert(dFar > 3.0, `Sinyal -75 dBm harus berjarak > 3m (didapat: ${dFar.toFixed(2)}m)`);

  // Format pengucapan TTS
  assert(estimator.formatSpokenDistance(0.8) === 'kurang dari satu meter', 'Format jarak < 1m benar');
  assert(estimator.formatSpokenDistance(2.1) === 'sekitar 2 meter', 'Format jarak 2.1m benar');
}

// 4. Test Trajectory Estimator
console.log('\n[TEST 4] Pengujian TrajectoryEstimator');
{
  const trajectory = new TrajectoryEstimator(8, 0.8);
  const baseTime = Date.now();

  // Simulasi pengguna berjalan mendekati suar (RSSI naik setiap detik)
  trajectory.addSample(-85, baseTime);
  trajectory.addSample(-82, baseTime + 1000);
  trajectory.addSample(-78, baseTime + 2000);
  const resultApproach = trajectory.addSample(-72, baseTime + 3000);

  assert(resultApproach.slope > 0, `Kemiringan garis regresi harus positif (${resultApproach.slope.toFixed(2)} dBm/s)`);
  assert(resultApproach.intent === 'APPROACHING', `Intent harus APPROACHING (didapat: ${resultApproach.intent})`);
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

  // Dekati area APPROACHING (-80 dBm)
  fsm.update(-80);
  const rApproach = fsm.update(-80);
  assert(rApproach.currentState === 'APPROACHING', 'Beralih ke APPROACHING setelah 2 sampel konfirmasi');

  // Masuk ke NEAR (-70 dBm)
  fsm.update(-70);
  const rNear = fsm.update(-70);
  assert(rNear.currentState === 'NEAR_ARRIVED', 'Beralih ke NEAR_ARRIVED');
  assert(rNear.isTriggerArrival === true, 'Pemicu kedatangan (isTriggerArrival) aktif');

  // Fluktuasi kecil ke -74 dBm (TETAP DI NEAR_ARRIVED karena histeresis exit di -78 dBm)
  fsm.update(-74);
  const rFluctuation = fsm.update(-74);
  assert(rFluctuation.currentState === 'NEAR_ARRIVED', 'Histeresis mencegah osilasi keluar pada -74 dBm');

  // Mundur jauh ke -82 dBm (baru keluar ke APPROACHING)
  fsm.update(-82);
  const rExit = fsm.update(-82);
  assert(rExit.currentState === 'APPROACHING', 'Keluar ke APPROACHING setelah turun melampaui histeresis -78 dBm');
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
      rssi: -62, // Sinyal lebih kuat
      isDanger: false,
      intent: 'APPROACHING',
      lastSpokenTime: now - 15000,
    },
    {
      beaconId: '1_102',
      name: 'Tangga Turun',
      rssi: -70, // Sinyal sedikit lebih lemah
      isDanger: true, // BAHAYA TANGGA
      intent: 'APPROACHING',
      lastSpokenTime: now - 25000,
    },
  ];

  const winner = arbiter.selectPrimaryBeacon(candidates, now);
  assert(winner !== null && winner.beaconId === '1_102', 'Tangga Turun (isDanger = true) harus dimenangkan oleh Arbiter');
}

console.log('\n======================================================');
console.log('✅ SEMUA PENGUJIAN KOMPUTASI MOBILE BERHASIL 100%! ✅');
console.log('======================================================\n');
