import { SpatialCalculator } from '../services/SpatialCalculator';
import { VoiceIntentParser } from '../services/VoiceIntentParser';
import { VoiceQueryService } from '../services/VoiceQueryService';

function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(`[ASSERTION FAILED]: ${message}`);
  }
  console.log(`  ✓ ${message}`);
}

console.log('=== MENJALANKAN PENGUJIAN UNIT VOICE ASSISTANT SIGAP-NETRA ===\n');

// 1. Test VoiceIntentParser
console.log('[TEST 1] Pengujian VoiceIntentParser (Offline Intent Classifier)');
{
  const parser = new VoiceIntentParser();
  const knownAliases = ['toilet', 'wc', 'tangga', 'tangga turun', 'pintu utama', 'kantin'];

  // Intent: NEAREST_LANDMARKS
  assert(
    parser.parse('Mana landmark terdekat?', knownAliases).intent === 'NEAREST_LANDMARKS',
    'Klasifikasi "Mana landmark terdekat?" -> NEAREST_LANDMARKS',
  );
  assert(
    parser.parse('Apa yang paling dekat di sini?', knownAliases).intent === 'NEAREST_LANDMARKS',
    'Klasifikasi "Apa yang paling dekat di sini?" -> NEAREST_LANDMARKS',
  );
  assert(
    parser.parse('Titik terdekat', knownAliases).intent === 'NEAREST_LANDMARKS',
    'Klasifikasi "Titik terdekat" -> NEAREST_LANDMARKS',
  );
  assert(
    parser.parse('Landmark paling dekat', knownAliases).intent === 'NEAREST_LANDMARKS',
    'Klasifikasi "Landmark paling dekat" -> NEAREST_LANDMARKS',
  );

  // Intent: LIST_ALL
  assert(
    parser.parse('Apa saja landmark yang ada?', knownAliases).intent === 'LIST_ALL',
    'Klasifikasi "Apa saja landmark yang ada?" -> LIST_ALL',
  );
  assert(
    parser.parse('Sebutkan semua tempat', knownAliases).intent === 'LIST_ALL',
    'Klasifikasi "Sebutkan semua tempat" -> LIST_ALL',
  );
  assert(
    parser.parse('Ada fasilitas apa saja di sini?', knownAliases).intent === 'LIST_ALL',
    'Klasifikasi "Ada fasilitas apa saja di sini?" -> LIST_ALL',
  );

  // Intent: FIND_SPECIFIC
  const toiletParsed = parser.parse('Di mana toilet?', knownAliases);
  assert(
    toiletParsed.intent === 'FIND_SPECIFIC' && toiletParsed.targetQuery === 'toilet',
    'Klasifikasi "Di mana toilet?" -> FIND_SPECIFIC (target: "toilet")',
  );

  const stairParsed = parser.parse('Arah ke tangga turun', knownAliases);
  assert(
    stairParsed.intent === 'FIND_SPECIFIC' && stairParsed.targetQuery === 'tangga turun',
    'Klasifikasi "Arah ke tangga turun" -> FIND_SPECIFIC (target: "tangga turun")',
  );

  const doorParsed = parser.parse('Berapa jarak ke pintu utama?', knownAliases);
  assert(
    doorParsed.intent === 'FIND_SPECIFIC' && doorParsed.targetQuery === 'pintu utama',
    'Klasifikasi "Berapa jarak ke pintu utama?" -> FIND_SPECIFIC (target: "pintu utama")',
  );

  const bareParsed = parser.parse('Toilet', knownAliases);
  assert(
    bareParsed.intent === 'FIND_SPECIFIC' && bareParsed.targetQuery === 'toilet',
    'Klasifikasi input alias singkat "Toilet" -> FIND_SPECIFIC',
  );

  // Intent: UNKNOWN
  assert(
    parser.parse('Berapa ramalan cuaca?', knownAliases).intent === 'UNKNOWN',
    'Klasifikasi "Berapa ramalan cuaca?" -> UNKNOWN',
  );
  assert(
    parser.parse('Berapa suhu ruangan?', knownAliases).intent === 'UNKNOWN',
    'Klasifikasi "Berapa suhu ruangan?" -> UNKNOWN',
  );
  assert(
    parser.parse('Siapa nama rektor?', knownAliases).intent === 'UNKNOWN',
    'Klasifikasi "Siapa nama rektor?" -> UNKNOWN',
  );
}

// 2. Test SpatialCalculator
console.log('\n[TEST 2] Pengujian SpatialCalculator (Euclidean & 8-Wind Bearing)');
{
  const calc = new SpatialCalculator();

  // Contoh spesifikasi: Pintu Utama (0,0) -> Toilet (-12,5) = 13m Barat Laut
  const doorToToilet = calc.compute({ x: 0, y: 0 }, { x: -12, y: 5 });
  assert(
    doorToToilet.distance === 13 && doorToToilet.bearing === 'Barat Laut',
    `Pintu Utama -> Toilet = ${doorToToilet.distance}m ${doorToToilet.bearing} (expected: 13m Barat Laut)`,
  );

  // Contoh spesifikasi: Pintu Utama (0,0) -> Tangga (8,14) = 16m Timur Laut
  const doorToStair = calc.compute({ x: 0, y: 0 }, { x: 8, y: 14 });
  assert(
    doorToStair.distance === 16 && doorToStair.bearing === 'Timur Laut',
    `Pintu Utama -> Tangga = ${doorToStair.distance}m ${doorToStair.bearing} (expected: 16m Timur Laut)`,
  );

  // Contoh spesifikasi: Tangga (8,14) -> Toilet (-12,5) = 22m Barat Daya
  const stairToToilet = calc.compute({ x: 8, y: 14 }, { x: -12, y: 5 });
  assert(
    stairToToilet.distance === 22 && stairToToilet.bearing === 'Barat Daya',
    `Tangga -> Toilet = ${stairToToilet.distance}m ${stairToToilet.bearing} (expected: 22m Barat Daya)`,
  );

  // Verifikasi semua 8 sektor mata angin kardinal & interkardinal
  assert(calc.compute({ x: 0, y: 0 }, { x: 0, y: 10 }).bearing === 'Utara', 'Arah (0,+10) = Utara');
  assert(calc.compute({ x: 0, y: 0 }, { x: 10, y: 10 }).bearing === 'Timur Laut', 'Arah (+10,+10) = Timur Laut');
  assert(calc.compute({ x: 0, y: 0 }, { x: 10, y: 0 }).bearing === 'Timur', 'Arah (+10,0) = Timur');
  assert(calc.compute({ x: 0, y: 0 }, { x: 10, y: -10 }).bearing === 'Tenggara', 'Arah (+10,-10) = Tenggara');
  assert(calc.compute({ x: 0, y: 0 }, { x: 0, y: -10 }).bearing === 'Selatan', 'Arah (0,-10) = Selatan');
  assert(calc.compute({ x: 0, y: 0 }, { x: -10, y: -10 }).bearing === 'Barat Daya', 'Arah (-10,-10) = Barat Daya');
  assert(calc.compute({ x: 0, y: 0 }, { x: -10, y: 0 }).bearing === 'Barat', 'Arah (-10,0) = Barat');
  assert(calc.compute({ x: 0, y: 0 }, { x: -10, y: 10 }).bearing === 'Barat Laut', 'Arah (-10,+10) = Barat Laut');
}

// 3. Test VoiceQueryService (7 Kasus Matriks Pengujian Spesifikasi)
console.log('\n[TEST 3] Pengujian VoiceQueryService (7 Skenario Matriks Spesifikasi)');
{
  const service = new VoiceQueryService();

  // Kasus 1: Terdekat tanpa sinyal beacon
  const case1 = service.processQuery('Mana landmark terdekat', null);
  assert(
    case1.intent === 'NEAREST_LANDMARKS' &&
      !case1.success &&
      case1.response.includes('belum terdeteksi'),
    'Kasus 1: Terdekat tanpa sinyal -> menolak sopan dengan pesan belum terdeteksi',
  );

  // Kasus 2: Terdekat dengan sinyal aktif 1_101 (Pintu Masuk Lobi Utama)
  const case2 = service.processQuery('Landmark paling dekat', '1_101');
  assert(
    case2.intent === 'NEAREST_LANDMARKS' &&
      case2.success &&
      case2.response.includes('Pintu Masuk Lobi Utama') &&
      case2.response.includes('Ruang Kelas 101, 9 meter') &&
      case2.response.includes('Toilet, 13 meter ke arah Barat Laut') &&
      case2.response.includes('Tangga Turun Gedung A, 16 meter ke arah Timur Laut'),
    'Kasus 2: Terdekat dengan sinyal 1_101 -> menyebutkan 3 landmark terdekat + jarak & arah',
  );

  // Kasus 3: Semua landmark tanpa perlu sinyal beacon
  const case3 = service.processQuery('Apa saja landmark yang ada', null);
  assert(
    case3.intent === 'LIST_ALL' &&
      case3.success &&
      case3.response.includes('ada 5:') &&
      case3.response.includes('Pintu Masuk Lobi Utama') &&
      case3.response.includes('Tangga Turun Gedung A') &&
      case3.response.includes('Toilet') &&
      case3.response.includes('Ruang Kelas 101') &&
      case3.response.includes('Kantin Gedung A'),
    'Kasus 3: Semua landmark -> menyebutkan kelima landmark terdaftar tanpa beacon',
  );

  // Kasus 4: Spesifik tanpa sinyal beacon
  const case4 = service.processQuery('Di mana toilet', null);
  assert(
    case4.intent === 'FIND_SPECIFIC' &&
      !case4.success &&
      case4.response.includes('Toilet') &&
      case4.response.includes('belum terdeteksi'),
    'Kasus 4: Spesifik tanpa sinyal -> mengenali target Toilet tapi meminta sinyal beacon',
  );

  // Kasus 5: Spesifik dengan sinyal aktif 1_102 (Tangga Turun Gedung A)
  const case5 = service.processQuery('Toilet di mana', '1_102');
  assert(
    case5.intent === 'FIND_SPECIFIC' &&
      case5.success &&
      case5.response.includes('Toilet berjarak 22 meter ke arah Barat Daya dari posisi Anda di Tangga Turun Gedung A'),
    'Kasus 5: Spesifik dengan sinyal 1_102 -> Toilet 22m Barat Daya dari Tangga Turun Gedung A',
  );

  // Kasus 6: Pengguna sudah di titik target (1_103)
  const case6 = service.processQuery('Di mana toilet', '1_103');
  assert(
    case6.intent === 'FIND_SPECIFIC' &&
      case6.success &&
      case6.response.includes('Anda saat ini sudah berada di Toilet'),
    'Kasus 6: Pengguna di titik target -> menyatakan sudah berada di Toilet',
  );

  // Kasus 7: Pertanyaan di luar lingkup
  const case7 = service.processQuery('Berapa ramalan cuaca', null);
  assert(
    case7.intent === 'UNKNOWN' &&
      !case7.success &&
      case7.response.includes('hanya dapat menjawab tiga pertanyaan'),
    'Kasus 7: Pertanyaan di luar lingkup -> memberikan edukasi audio 3 pertanyaan',
  );

  // Kasus tambahan: Target tidak terdaftar
  const notRegistered = service.processQuery('Di mana perpustakaan?', '1_101');
  assert(
    notRegistered.intent === 'FIND_SPECIFIC' &&
      !notRegistered.success &&
      notRegistered.response.includes('tidak terdaftar dalam sistem'),
    'Kasus Tambahan: Target tidak terdaftar -> pesan tidak terdaftar',
  );
}

console.log('\n======================================================');
console.log('✅ SEMUA PENGUJIAN VOICE ASSISTANT BERHASIL 100%! ✅');
console.log('======================================================\n');
