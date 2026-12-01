import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Colors, Typography } from '../theme';
import type { MotionIntent } from '../utils/TrajectoryEstimator';

interface LandmarkTelemetryProps {
  name: string;
  distanceText: string | null;
  distanceNumeric: number | null;
  intent: MotionIntent;
  isDanger?: boolean;
  onReplay?: () => void;
}

const INTENT_META: Record<
  MotionIntent,
  { icon: React.ComponentProps<typeof Ionicons>['name']; label: string }
> = {
  APPROACHING: { icon: 'arrow-down-outline', label: 'Mendekat' },
  DEPARTING: { icon: 'arrow-up-outline', label: 'Menjauh' },
  STATIONARY: { icon: 'pause-outline', label: 'Stasioner' },
  UNKNOWN: { icon: 'locate-outline', label: 'Terdeteksi' },
};

/**
 * Kartu Telemetri Spasial Terpadu (Normal & Mode Bahaya)
 *
 * Menggabungkan nama lokasi, arah gerak, angka jarak tabular-nums,
 * bar kedekatan visual, serta dukungan Tap-to-Replay untuk penyandang disabilitas netra.
 */
export function LandmarkTelemetry({
  name,
  distanceText,
  distanceNumeric,
  intent,
  isDanger = false,
  onReplay,
}: LandmarkTelemetryProps) {
  const intentMeta = INTENT_META[intent];
  const formattedDistance = distanceNumeric != null ? distanceNumeric.toFixed(1) : '--';

  const proximityRatio =
    distanceNumeric != null
      ? Math.max(0.08, Math.min(1, 1 - (distanceNumeric - 0.5) / 9.5))
      : 0.2;

  const accessibilitySummary = isDanger
    ? `Peringatan bahaya. Waspada area risiko di depan: ${name}. Jarak ${distanceText ?? 'dekat'}. Arah ${intentMeta.label}.`
    : `Tujuan terdeteksi: ${name}. Jarak ${distanceText ?? 'tidak diketahui'}. Arah ${intentMeta.label}.`;

  return (
    <TouchableOpacity
      style={[styles.card, isDanger && styles.cardDanger]}
      onPress={onReplay}
      disabled={!onReplay}
      activeOpacity={0.86}
      accessibilityRole={onReplay ? 'button' : isDanger ? 'alert' : 'text'}
      accessibilityLabel={accessibilitySummary}
      accessibilityHint={
        onReplay ? 'Ketuk dua kali untuk mendengarkan ulang deskripsi lokasi ini.' : undefined
      }
    >
      {/* Top Banner Status */}
      <View
        style={[styles.topBand, isDanger && styles.topBandDanger]}
        accessible={false}
        importantForAccessibility="no-hide-descendants"
      >
        <View style={styles.bandLeft}>
          <Ionicons
            name={isDanger ? 'alert-circle' : 'navigate-circle-outline'}
            size={18}
            color={isDanger ? Colors.textOnDanger : Colors.primary}
            accessible={false}
            importantForAccessibility="no"
          />
          <Text style={[styles.bandTitle, isDanger && styles.bandTitleDanger]}>
            {isDanger ? 'PERINGATAN BAHAYA' : 'TITIK TERDETEKSI'}
          </Text>
        </View>

        <View style={[styles.intentPill, isDanger && styles.intentPillDanger]}>
          <Ionicons
            name={intentMeta.icon}
            size={13}
            color={isDanger ? Colors.textOnDanger : Colors.primaryDark}
            accessible={false}
            importantForAccessibility="no"
          />
          <Text style={[styles.intentText, isDanger && styles.intentTextDanger]}>
            {intentMeta.label}
          </Text>
        </View>
      </View>

      {/* Main Content */}
      <View style={styles.body}>
        {isDanger && (
          <Text style={styles.hazardSub}>WASPADA AREA RISIKO DI DEPAN</Text>
        )}
        <Text style={[styles.landmarkName, isDanger && styles.landmarkNameDanger]}>
          {name}
        </Text>

        <View style={styles.metricBlock}>
          <Text style={[styles.metricOverline, isDanger && styles.metricOverlineDanger]}>
            ESTIMASI JARAK
          </Text>
          <View style={styles.distanceRow}>
            <Text style={[styles.distanceValue, isDanger && styles.distanceValueDanger]}>
              {formattedDistance}
            </Text>
            <Text style={[styles.distanceUnit, isDanger && styles.distanceValueDanger]}>
              {' m'}
            </Text>
          </View>
        </View>

        {/* Proximity Range Bar */}
        <View
          style={styles.meterSection}
          accessible={false}
          importantForAccessibility="no-hide-descendants"
        >
          <View style={[styles.meterTrack, isDanger && styles.meterTrackDanger]}>
            <View
              style={[
                styles.meterFill,
                isDanger && styles.meterFillDanger,
                { width: `${Math.round(proximityRatio * 100)}%` },
              ]}
            />
          </View>
          <View style={styles.meterLabels}>
            <Text style={styles.meterLabelText}>Jauh</Text>
            <Text style={[styles.meterLabelText, isDanger && styles.meterLabelDanger]}>
              Dekat (Zona Suara)
            </Text>
          </View>
        </View>

        <View style={[styles.footerRow, isDanger && styles.footerRowDanger]}>
          <Ionicons
            name="volume-medium-outline"
            size={15}
            color={isDanger ? Colors.dangerDark : Colors.primary}
            accessible={false}
            importantForAccessibility="no"
          />
          <Text style={[styles.footerText, isDanger && styles.footerTextDanger]}>
            Ketuk kartu untuk dengar ulang · Jeda otomatis 20 dtk
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: Colors.primary,
    overflow: 'hidden',
  },
  cardDanger: {
    backgroundColor: Colors.dangerSurface,
    borderWidth: 2,
    borderColor: Colors.danger,
  },
  topBand: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.primarySurface,
    paddingVertical: 11,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: Colors.primaryBorder,
    gap: 8,
  },
  topBandDanger: {
    backgroundColor: Colors.danger,
    borderBottomColor: Colors.dangerDark,
  },
  bandLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flexShrink: 1,
  },
  bandTitle: {
    ...Typography.overline,
    color: Colors.primaryDark,
    fontSize: 11.5,
  },
  bandTitleDanger: {
    color: Colors.textOnDanger,
    fontSize: 12,
  },
  intentPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    paddingVertical: 4,
    paddingHorizontal: 9,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: Colors.primaryBorder,
    gap: 4,
  },
  intentPillDanger: {
    backgroundColor: Colors.dangerDark,
    borderColor: 'rgba(255, 255, 255, 0.35)',
  },
  intentText: {
    ...Typography.caption,
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  intentTextDanger: {
    color: Colors.textOnDanger,
  },
  body: {
    padding: 20,
  },
  hazardSub: {
    ...Typography.overline,
    color: Colors.danger,
    marginBottom: 4,
  },
  landmarkName: {
    ...Typography.h1,
    color: Colors.textPrimary,
  },
  landmarkNameDanger: {
    color: Colors.dangerDark,
  },
  metricBlock: {
    marginTop: 18,
    marginBottom: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
    backgroundColor: Colors.background,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  metricOverline: {
    ...Typography.overline,
    color: Colors.textSecondary,
    marginBottom: 4,
  },
  metricOverlineDanger: {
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
  meterSection: {
    marginBottom: 16,
  },
  meterTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.surfaceMuted,
    overflow: 'hidden',
  },
  meterTrackDanger: {
    backgroundColor: '#FEE2E2',
  },
  meterFill: {
    height: '100%',
    borderRadius: 4,
    backgroundColor: Colors.primaryAccent,
  },
  meterFillDanger: {
    backgroundColor: Colors.danger,
  },
  meterLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 5,
  },
  meterLabelText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: Colors.textMuted,
  },
  meterLabelDanger: {
    color: Colors.dangerDark,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.divider,
  },
  footerRowDanger: {
    borderTopColor: Colors.dangerBorder,
  },
  footerText: {
    ...Typography.caption,
    color: Colors.textSecondary,
    flex: 1,
  },
  footerTextDanger: {
    color: Colors.dangerDark,
  },
});
