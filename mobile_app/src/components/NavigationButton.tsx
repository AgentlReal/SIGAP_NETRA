import React from 'react';
import { StyleSheet, Text, TouchableOpacity, ViewStyle } from 'react-native';
import { Colors, Typography } from '../theme';

interface NavigationButtonProps {
  /** Apakah sedang dalam mode navigasi aktif */
  isNavigating: boolean;
  onPress: () => void;
  style?: ViewStyle;
}

/**
 * Tombol aksi utama untuk mulai/hentikan navigasi.
 * Target sentuh besar (min 60px) untuk aksesibilitas tunanetra.
 */
export function NavigationButton({ isNavigating, onPress, style }: NavigationButtonProps) {
  return (
    <TouchableOpacity
      style={[
        styles.button,
        isNavigating ? styles.buttonStop : styles.buttonStart,
        style,
      ]}
      onPress={onPress}
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityLabel={isNavigating ? 'Hentikan Navigasi' : 'Mulai Navigasi Kampus'}
      accessibilityHint={
        isNavigating
          ? 'Akan menghentikan pemindaian dan mematikan suara.'
          : 'Akan memulai pemindaian Bluetooth untuk mendeteksi area sekitar.'
      }
    >
      <Text style={styles.buttonText}>
        {isNavigating ? 'HENTIKAN NAVIGASI' : 'MULAI NAVIGASI KAMPUS'}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    paddingVertical: 20,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 64,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
  },
  buttonStart: {
    backgroundColor: Colors.primary,
  },
  buttonStop: {
    backgroundColor: Colors.danger,
  },
  buttonText: {
    ...Typography.button,
    color: Colors.textOnPrimary,
  },
});
