import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Colors, Typography } from '../theme';

interface HeaderProps {
  isScanning: boolean;
  statusText: string;
  isDanger?: boolean;
}

/**
 * Header bar arsitektural ringkas dan kontras tinggi.
 * Menampilkan identitas sistem dan badge status koneksi BLE.
 */
export function Header({ isScanning, statusText, isDanger = false }: HeaderProps) {
  const badgeLabel = isDanger ? 'BAHAYA' : isScanning ? 'MEMINDAI' : 'SIAP';
  const badgeIcon: React.ComponentProps<typeof Ionicons>['name'] = isDanger
    ? 'warning'
    : isScanning
      ? 'radio'
      : 'bluetooth';

  return (
    <View
      style={[styles.container, isDanger && styles.containerDanger]}
      accessibilityRole="header"
    >
      <View style={styles.topRow}>
        <View style={styles.brandBlock}>
          <Text style={styles.title}>SIGAP-NETRA</Text>
          <Text style={styles.subtitle}>NAVIGASI BLE · OFFLINE</Text>
        </View>

        <View
          style={[
            styles.badge,
            isScanning && !isDanger && styles.badgeActive,
            isDanger && styles.badgeDanger,
          ]}
        >
          <Ionicons
            name={badgeIcon}
            size={14}
            color={Colors.textOnPrimary}
            style={styles.badgeIcon}
            accessible={false}
            importantForAccessibility="no"
          />
          <Text style={styles.badgeText}>{badgeLabel}</Text>
        </View>
      </View>

      <View style={styles.statusRow}>
        <View
          style={[
            styles.statusDot,
            isScanning ? styles.dotActive : styles.dotInactive,
            isDanger && styles.dotDanger,
          ]}
        />
        <Text
          style={styles.statusText}
          numberOfLines={2}
          accessibilityLiveRegion="polite"
        >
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
    gap: 12,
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
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    paddingHorizontal: 10,
    paddingVertical: 5,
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
