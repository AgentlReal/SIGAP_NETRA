/**
 * Palet Warna SIGAP-NETRA — Tactile High-Contrast Assistive Utility
 *
 * Dirancang untuk rasio kontras tinggi (WCAG AAA/AA) bagi pengguna
 * disabilitas netra & low-vision tanpa warna pastel dekoratif berlebih.
 */
export const Colors = {
  // Primary Forest Slate
  primary: '#0D4F34',
  primaryDark: '#083623',
  primaryAccent: '#15803D',
  primarySurface: '#EEF5F0',
  primaryBorder: '#B7D4C1',

  // Hazard / Danger (High-Visibility Crimson & Amber)
  danger: '#B91C1C',
  dangerDark: '#7F1D1D',
  dangerSurface: '#FEF2F2',
  dangerBorder: '#FCA5A5',
  warning: '#B45309',
  warningSurface: '#FFFBEB',

  // Neutral Architectural Surfaces
  background: '#F7F8F7',
  surface: '#FFFFFF',
  surfaceMuted: '#EFEFEF',
  textPrimary: '#0B120E',
  textSecondary: '#4B5563',
  textMuted: '#6B7280',
  textOnPrimary: '#FFFFFF',
  textOnDanger: '#FFFFFF',
  border: '#D1D5DB',
  borderStrong: '#9CA3AF',
  divider: '#E5E7EB',

  // Status Dots
  active: '#22C55E',
  inactive: '#9CA3AF',
} as const;
