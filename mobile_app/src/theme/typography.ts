/**
 * Skala Tipografi SIGAP-NETRA
 * Hirarki tegas dengan tabular-nums untuk pembacaan angka jarak real-time.
 */
export const Typography = {
  /** Nama merek di header */
  brand: { fontSize: 19, fontWeight: '800' as const, letterSpacing: 1.4 },
  /** Label overline kapital untuk kategori/telemetri */
  overline: {
    fontSize: 11,
    fontWeight: '700' as const,
    letterSpacing: 1.1,
    textTransform: 'uppercase' as const,
  },
  /** Judul utama */
  h1: { fontSize: 25, fontWeight: '800' as const, letterSpacing: -0.3, lineHeight: 31 },
  /** Judul kartu / landmark */
  h2: { fontSize: 21, fontWeight: '700' as const, letterSpacing: -0.2, lineHeight: 27 },
  /** Sub-judul */
  h3: { fontSize: 16.5, fontWeight: '700' as const, lineHeight: 22 },
  /** Teks body standar */
  body: { fontSize: 15, fontWeight: '400' as const, lineHeight: 22 },
  /** Teks body tebal */
  bodyBold: { fontSize: 15, fontWeight: '700' as const, lineHeight: 21 },
  /** Caption / metadata */
  caption: { fontSize: 13, fontWeight: '500' as const, lineHeight: 18 },
  /** Angka jarak utama (tabular-nums agar lebar digit stabil) */
  distance: {
    fontSize: 64,
    fontWeight: '900' as const,
    letterSpacing: -2,
    lineHeight: 68,
    fontVariant: ['tabular-nums'] as ('tabular-nums')[],
  },
  /** Label unit jarak (m) */
  distanceUnit: { fontSize: 24, fontWeight: '700' as const },
  /** Teks tombol dock utama */
  button: { fontSize: 15, fontWeight: '800' as const, letterSpacing: 0.6 },
} as const;
