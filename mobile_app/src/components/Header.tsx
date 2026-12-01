import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import type { NavigationStopReason } from '../hooks/useProximityEngine';
import { Colors, Typography } from '../theme';

interface HeaderProps {
  isScanning: boolean;
  statusText: string;
  isDanger?: boolean;
  stopReason?: NavigationStopReason;
  speechRate?: number;
  onCycleSpeechRate?: () => void;
}

/**
 * Header bar arsitektural ringkas dan kontras tinggi.
 * Menampilkan identitas sistem, tombol tempo suara TTS, dan badge status koneksi BLE.
 */
export function Header({
  isScanning,
  statusText,
  isDanger = false,
  stopReason = 'initial',
  speechRate = 1.0,
  onCycleSpeechRate,
}: HeaderProps) {
  const badgeLabel = isDanger
    ? 'BAHAYA'
    : isScanning
      ? 'MEMINDAI'
      : stopReason === 'user_paused'
        ? 'DIJEDA'
        : stopReason === 'error'
          ? 'TERHENTI'
          : 'SIAP';

  const badgeIcon: React.ComponentProps<typeof Ionicons>['name'] = isDanger
    ? 'warning'
    : isScanning
      ? 'radio'
      : stopReason === 'user_paused'
        ? 'pause-circle'
        : stopReason === 'error'
          ? 'alert-circle'
          : 'bluetooth';

  const rateText = `${speechRate % 1 === 0 ? speechRate.toFixed(1) : Number(speechRate.toFixed(2))}x`;

  return (
    <View style={[styles.container, isDanger && styles.containerDanger]}>
      <View style={styles.topRow}>
        <View style={styles.brandBlock}>
          <Text style={styles.title} accessibilityRole="header">
            SIGAP-NETRA
          </Text>
          <Text style={styles.subtitle}>NAVIGASI BLE · OFFLINE</Text>
        </View>

        <View style={styles.rightControls}>
          {onCycleSpeechRate && (
            <TouchableOpacity
              style={[styles.rateButton, isDanger && styles.rateButtonDanger]}
              onPress={onCycleSpeechRate}
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityLabel={`Kecepatan suara ${rateText}. Ketuk dua kali untuk mengubah tempo bicara.`}
            >
              <Ionicons
                name="speedometer-outline"
                size={13}
                color={Colors.textOnPrimary}
                accessible={false}
                importantForAccessibility="no"
              />
              <Text style={styles.rateText}>{rateText}</Text>
            </TouchableOpacity>
          )}

          <View
            style={[
              styles.badge,
              isScanning && !isDanger && styles.badgeActive,
              isDanger && styles.badgeDanger,
            ]}
            accessible={true}
            accessibilityLabel={`Status pemindaian: ${badgeLabel}`}
          >
            <Ionicons
              name={badgeIcon}
              size={14}
              color={Colors.textOnPrimary}
              style={styles.badgeIcon}
              accessible={false}
              importantForAccessibility="no"
            />
            <Text
              style={styles.badgeText}
              accessible={false}
              importantForAccessibility="no"
            >
              {badgeLabel}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.statusRow}>
        <View
          style={[
            styles.statusDot,
            isScanning ? styles.dotActive : styles.dotInactive,
            isDanger && styles.dotDanger,
          ]}
          accessible={false}
          importantForAccessibility="no-hide-descendants"
        />
        <Text style={styles.statusText} numberOfLines={2}>
          {isDanger ? 'Peringatan bahaya aktif di sekitar Anda' : statusText}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: Colors.primary,
    paddingTop: 14,
    paddingBottom: 14,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: Colors.primaryDark,
  },
  containerDanger: {
    backgroundColor: Colors.danger,
    borderBottomColor: Colors.dangerDark,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  brandBlock: {
    flex: 1,
  },
  title: {
    ...Typography.brand,
    color: Colors.textOnPrimary,
  },
  subtitle: {
    ...Typography.overline,
    color: 'rgba(255, 255, 255, 0.72)',
    marginTop: 2,
  },
  rightControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  rateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    paddingHorizontal: 9,
    paddingVertical: 6,
    minHeight: 32,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
    gap: 4,
  },
  rateButtonDanger: {
    backgroundColor: Colors.dangerDark,
    borderColor: 'rgba(255, 255, 255, 0.35)',
  },
  rateText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textOnPrimary,
    fontVariant: ['tabular-nums'],
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    minHeight: 32,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
  },
  badgeActive: {
    backgroundColor: 'rgba(34, 197, 94, 0.22)',
    borderColor: 'rgba(134, 239, 172, 0.5)',
  },
  badgeDanger: {
    backgroundColor: Colors.dangerDark,
    borderColor: 'rgba(255, 255, 255, 0.45)',
  },
  badgeIcon: {
    marginRight: 5,
  },
  badgeText: {
    ...Typography.overline,
    color: Colors.textOnPrimary,
    fontSize: 10.5,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.14)',
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 8,
  },
  dotActive: {
    backgroundColor: '#86EFAC',
  },
  dotInactive: {
    backgroundColor: 'rgba(255, 255, 255, 0.55)',
  },
  dotDanger: {
    backgroundColor: '#FECACA',
  },
  statusText: {
    ...Typography.caption,
    color: 'rgba(255, 255, 255, 0.92)',
    flex: 1,
  },
});
