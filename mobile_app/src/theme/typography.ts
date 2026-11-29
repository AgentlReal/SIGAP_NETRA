/**
 * Skala Tipografi SIGAP-NETRA
 * Ukuran font besar dan bobot tebal untuk keterbacaan aksesibel.
 */
export const Typography = {
  /** Judul utama app (SIGAP-NETRA) */
  h1: { fontSize: 28, fontWeight: '800' as const, letterSpacing: 1.5 },
  /** Judul section / kartu */
  h2: { fontSize: 22, fontWeight: '700' as const },
  /** Sub-judul / label utama */
  h3: { fontSize: 18, fontWeight: '600' as const },
  /** Teks body standar */
  body: { fontSize: 16, fontWeight: '400' as const, lineHeight: 24 },
  /** Teks body tebal */
  bodyBold: { fontSize: 16, fontWeight: '700' as const },
  /** Caption / teks kecil */
  caption: { fontSize: 14, fontWeight: '400' as const },
  /** Angka jarak besar (0.8 m, 1.8 m) */
  distance: { fontSize: 52, fontWeight: '900' as const, letterSpacing: -1 },
  /** Label unit jarak (m) */
  distanceUnit: { fontSize: 28, fontWeight: '700' as const },
  /** Teks tombol aksi */
  button: { fontSize: 20, fontWeight: '800' as const, letterSpacing: 1 },
} as const;
