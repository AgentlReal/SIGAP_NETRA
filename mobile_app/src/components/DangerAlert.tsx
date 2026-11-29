import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Colors, Typography } from '../theme';

interface DangerAlertProps {
  landmarkName: string;
}

/**
 * Banner peringatan bahaya full-width.
 * Muncul di atas konten saat landmark bahaya (tangga, dll) terdeteksi.
 */
export function DangerAlert({ landmarkName }: DangerAlertProps) {
  return (
    <View
      style={styles.container}
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
      accessibilityLabel={`Peringatan bahaya. Waspada turunan di depan. Lokasi: ${landmarkName}`}
    >
      <Text style={styles.icon}>⚠️</Text>
      <Text style={styles.title}>PERINGATAN BAHAYA</Text>
      <Text style={styles.subtitle}>WASPADA TURUNAN DI DEPAN</Text>
      <View style={styles.locationRow}>
        <Text style={styles.locationLabel}>Lokasi:</Text>
        <Text style={styles.locationValue}>{landmarkName}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: Colors.danger,
    borderRadius: 16,
    paddingVertical: 20,
    paddingHorizontal: 24,
    marginBottom: 16,
    alignItems: 'center',
    elevation: 6,
    shadowColor: Colors.danger,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
  },
  icon: {
    fontSize: 36,
    marginBottom: 8,
  },
  title: {
    ...Typography.h2,
    color: Colors.textOnDanger,
    textAlign: 'center',
  },
  subtitle: {
    ...Typography.bodyBold,
    color: Colors.textOnDanger,
    opacity: 0.9,
    marginTop: 4,
    textAlign: 'center',
  },
  locationRow: {
    flexDirection: 'row',
    marginTop: 12,
    alignItems: 'center',
  },
  locationLabel: {
    ...Typography.caption,
    color: Colors.textOnDanger,
    opacity: 0.8,
    marginRight: 6,
  },
  locationValue: {
    ...Typography.bodyBold,
    color: Colors.textOnDanger,
  },
});
