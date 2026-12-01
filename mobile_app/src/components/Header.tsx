import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Colors, Typography } from '../theme';

interface HeaderProps {
  isScanning: boolean;
  statusText: string;
  isDanger?: boolean;
}

/**
 * Header bar hijau tua dengan nama aplikasi dan badge status.
 * Berubah menjadi merah saat mode bahaya aktif.
 */
export function Header({ isScanning, statusText, isDanger = false }: HeaderProps) {
  return (
    <View
      style={[styles.container, isDanger && styles.containerDanger]}
      accessibilityRole="header"
    >
      <Text style={styles.title}>SIGAP-NETRA</Text>
      <View style={styles.statusRow}>
        <View
          style={[
            styles.statusDot,
            isScanning ? styles.dotActive : styles.dotInactive,
            isDanger && styles.dotDanger,
          ]}
        />
        <Text style={styles.statusText} accessibilityLiveRegion="polite">
          {isDanger ? 'Peringatan Aktif' : statusText}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: Colors.primary,
    paddingTop: 20,
    paddingBottom: 20,
    paddingHorizontal: 24,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
  },
  containerDanger: {
    backgroundColor: Colors.danger,
  },
  title: {
    ...Typography.h1,
    color: Colors.textOnPrimary,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: 8,
  },
  dotActive: {
    backgroundColor: '#A5D6A7', // Hijau muda terang di atas hijau tua
  },
  dotInactive: {
    backgroundColor: '#FFFFFF80', // Putih semi-transparan
  },
  dotDanger: {
    backgroundColor: '#FFCDD2', // Merah muda terang di atas merah tua
  },
  statusText: {
    ...Typography.caption,
    color: Colors.textOnPrimary,
    opacity: 0.9,
  },
});
