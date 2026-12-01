import { Ionicons } from '@expo/vector-icons';
import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { Colors, Typography } from '../theme';

interface ScanningStageProps {
  landmarkCount?: number;
}

/**
 * Tampilan State Pemindaian Aktif dengan animasi radar pulsa halus.
 * Memberi umpan balik visual yang tenang dan jelas tanpa elemen dekoratif berlebihan.
 */
export function ScanningStage({ landmarkCount = 5 }: ScanningStageProps) {
  const pulse = useSharedValue(0);

  useEffect(() => {
    pulse.value = withRepeat(
      withTiming(1, { duration: 1800, easing: Easing.out(Easing.ease) }),
      -1,
      false,
    );
  }, [pulse]);

  const outerRingStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 0.75 + pulse.value * 0.55 }],
    opacity: 0.55 * (1 - pulse.value),
  }));

  return (
    <View
      style={styles.card}
      accessibilityRole="text"
      accessibilityLabel="Memindai lingkungan sekitar. Berjalan menyusuri koridor untuk mendeteksi suar landmark."
      accessibilityLiveRegion="polite"
    >
      <View style={styles.radarContainer} accessible={false} importantForAccessibility="no">
        <Animated.View style={[styles.pulseRing, outerRingStyle]} />
        <View style={styles.staticRing} />
        <View style={styles.coreCircle}>
          <Ionicons name="radio-outline" size={30} color={Colors.primary} />
        </View>
      </View>

      <Text style={styles.overline}>PEMINDAIAN BLE AKTIF</Text>
      <Text style={styles.title}>Mencari Suar Landmark</Text>
      <Text style={styles.subtitle}>
        Berjalan menyusuri koridor. Panduan suara berbunyi otomatis saat mendekati titik lokasi.
      </Text>

      <View style={styles.metaBar}>
        <View style={styles.metaItem}>
          <Ionicons
            name="hardware-chip-outline"
            size={14}
            color={Colors.primary}
            accessible={false}
            importantForAccessibility="no"
          />
          <Text style={styles.metaText}>AltBeacon 0xBEAC</Text>
        </View>
        <View style={styles.metaDivider} />
        <View style={styles.metaItem}>
          <Ionicons
            name="location-outline"
            size={14}
            color={Colors.primary}
            accessible={false}
            importantForAccessibility="no"
          />
          <Text style={styles.metaText}>{landmarkCount} Titik Terdaftar</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 14,
    paddingVertical: 28,
    paddingHorizontal: 22,
    borderWidth: 1.5,
    borderColor: Colors.primaryBorder,
    alignItems: 'center',
  },
  radarContainer: {
    width: 112,
    height: 112,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  pulseRing: {
    position: 'absolute',
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 2,
    borderColor: Colors.primaryAccent,
    backgroundColor: 'rgba(21, 128, 61, 0.08)',
  },
  staticRing: {
    position: 'absolute',
    width: 82,
    height: 82,
    borderRadius: 41,
    borderWidth: 1,
    borderColor: Colors.primaryBorder,
  },
  coreCircle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: Colors.primarySurface,
    borderWidth: 1.5,
    borderColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  overline: {
    ...Typography.overline,
    color: Colors.primary,
    marginBottom: 6,
  },
  title: {
    ...Typography.h2,
    color: Colors.textPrimary,
    textAlign: 'center',
  },
  subtitle: {
    ...Typography.body,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: 8,
  },
  metaBar: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 22,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: Colors.divider,
    width: '100%',
    justifyContent: 'center',
    gap: 12,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metaDivider: {
    width: 1,
    height: 14,
    backgroundColor: Colors.border,
  },
  metaText: {
    ...Typography.caption,
    color: Colors.textSecondary,
    fontWeight: '600',
  },
});
