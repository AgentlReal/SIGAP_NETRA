import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Colors, Typography } from '../theme';

interface DistanceCardProps {
  /** Jarak dalam format spoken string (e.g. "sekitar 2 meter") */
  distanceText: string | null;
  /** Jarak numerik dalam meter */
  distanceNumeric: number | null;
  /** Apakah landmark aktif berstatus bahaya */
  isDanger?: boolean;
}

/**
 * Kartu utama menampilkan angka jarak besar.
 * Hijau untuk landmark biasa, merah untuk landmark bahaya.
 */
export function DistanceCard({ distanceText, distanceNumeric, isDanger = false }: DistanceCardProps) {
  const formattedDistance = distanceNumeric != null
    ? distanceNumeric < 1
      ? distanceNumeric.toFixed(1)
      : distanceNumeric.toFixed(1)
    : '--';

  return (
    <View
      style={[styles.card, isDanger && styles.cardDanger]}
      accessibilityRole="text"
      accessibilityLabel={`Jarak ${isDanger ? 'bahaya ' : ''}${distanceText ?? 'tidak diketahui'}`}
      accessibilityLiveRegion="polite"
    >
      <Text style={[styles.label, isDanger && styles.labelDanger]}>
        {isDanger ? 'Jarak akurat proximity:' : 'Jarak ke tujuan:'}
      </Text>

      <View style={styles.distanceRow}>
        <Text style={[styles.distanceValue, isDanger && styles.distanceValueDanger]}>
          {formattedDistance}
        </Text>
        <Text style={[styles.distanceUnit, isDanger && styles.distanceValueDanger]}>
          {' m'}
        </Text>
      </View>

      <Text style={[styles.subtitle, isDanger && styles.subtitleDanger]}>
        Estimasi Sensor BLE & IMU
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.primarySurface,
    borderRadius: 20,
    paddingVertical: 28,
    paddingHorizontal: 24,
    alignItems: 'center',
    marginVertical: 16,
    borderWidth: 2,
    borderColor: Colors.primaryLight,
    elevation: 4,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
  },
  cardDanger: {
    backgroundColor: Colors.dangerLight,
    borderColor: Colors.danger,
    shadowColor: Colors.danger,
  },
  label: {
    ...Typography.caption,
    color: Colors.textSecondary,
    marginBottom: 4,
  },
  labelDanger: {
    color: Colors.danger,
  },
  distanceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  distanceValue: {
    ...Typography.distance,
    color: Colors.primary,
  },
  distanceUnit: {
    ...Typography.distanceUnit,
    color: Colors.primary,
  },
  distanceValueDanger: {
    color: Colors.danger,
  },
  subtitle: {
    ...Typography.caption,
    color: Colors.textSecondary,
    marginTop: 4,
  },
  subtitleDanger: {
    color: Colors.dangerDark,
    opacity: 0.7,
  },
});
