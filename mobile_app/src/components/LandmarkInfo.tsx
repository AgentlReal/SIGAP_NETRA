import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Colors, Typography } from '../theme';
import type { MotionIntent } from '../utils/TrajectoryEstimator';

interface LandmarkInfoProps {
  name: string;
  intent: MotionIntent;
  isDanger?: boolean;
}

const intentLabels: Record<MotionIntent, { icon: string; label: string }> = {
  APPROACHING: { icon: '⬇️', label: 'Mendekat' },
  DEPARTING: { icon: '⬆️', label: 'Menjauh' },
  STATIONARY: { icon: '⏸️', label: 'Di Sekitar' },
  UNKNOWN: { icon: '❓', label: '' },
};

/**
 * Menampilkan informasi landmark yang terdeteksi (nama + arah gerak).
 */
export function LandmarkInfo({ name, intent, isDanger = false }: LandmarkInfoProps) {
  const intentInfo = intentLabels[intent];

  return (
    <View
      style={[styles.container, isDanger && styles.containerDanger]}
      accessibilityRole="text"
      accessibilityLabel={`Landmark: ${name}. Arah: ${intentInfo.label || 'tidak diketahui'}`}
    >
      <View style={styles.row}>
        <Text style={styles.icon}>{isDanger ? '⚠️' : '📍'}</Text>
        <View style={styles.textCol}>
          <Text style={[styles.name, isDanger && styles.nameDanger]}>{name}</Text>
          {intent !== 'UNKNOWN' && (
            <Text style={[styles.intent, isDanger && styles.intentDanger]}>
              {intentInfo.icon} {intentInfo.label}
            </Text>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: Colors.primarySurface,
    borderRadius: 14,
    paddingVertical: 16,
    paddingHorizontal: 20,
    marginBottom: 12,
    borderLeftWidth: 4,
    borderLeftColor: Colors.primaryLight,
  },
  containerDanger: {
    backgroundColor: Colors.dangerLight,
    borderLeftColor: Colors.danger,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  icon: {
    fontSize: 24,
    marginRight: 14,
  },
  textCol: {
    flex: 1,
  },
  name: {
    ...Typography.h3,
    color: Colors.primaryDark,
  },
  nameDanger: {
    color: Colors.dangerDark,
  },
  intent: {
    ...Typography.caption,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  intentDanger: {
    color: Colors.danger,
  },
});
