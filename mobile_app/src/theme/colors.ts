/**
 * Palet Warna SIGAP-NETRA
 * Tema hijau-putih sesuai identitas visual poster kampus inklusif.
 * Semua kombinasi teks/latar belakang memenuhi rasio kontras WCAG AA (4.5:1).
 */
export const Colors = {
  // Primary Green Palette
  primary: '#1B6B3A',        // Hijau tua utama (header, aksen utama)
  primaryLight: '#4CAF50',   // Hijau terang (badge aktif, indikator sukses)
  primaryDark: '#145A2E',    // Hijau sangat tua (teks penekanan)
  primarySurface: '#E8F5E9', // Hijau sangat muda (background kartu navigasi)

  // Danger / Warning
  danger: '#D32F2F',         // Merah bahaya utama
  dangerDark: '#B71C1C',     // Merah tua (teks bahaya)
  dangerLight: '#FFEBEE',    // Merah muda (background alert bahaya)
  dangerSurface: '#FFF3E0',  // Oranye muda (background peringatan)
  warning: '#F57C00',        // Oranye peringatan

  // Neutral
  background: '#FFFFFF',     // Latar belakang utama
  surface: '#F5F5F5',        // Latar belakang kartu/elemen sekunder
  textPrimary: '#1A1A1A',   // Teks utama (hampir hitam)
  textSecondary: '#666666',  // Teks sekunder / deskripsi
  textOnPrimary: '#FFFFFF',  // Teks di atas warna primer hijau
  textOnDanger: '#FFFFFF',   // Teks di atas warna bahaya merah
  border: '#E0E0E0',         // Garis pembatas halus
  divider: '#EEEEEE',        // Garis pemisah konten

  // Status
  active: '#4CAF50',         // Indikator aktif (hijau)
  inactive: '#9E9E9E',       // Indikator tidak aktif (abu-abu)
} as const;
