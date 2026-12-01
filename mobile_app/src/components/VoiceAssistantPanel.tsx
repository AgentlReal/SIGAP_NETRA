import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { VoiceAssistantStatus } from '../hooks/useVoiceAssistant';
import { Colors, Typography } from '../theme';

interface VoiceAssistantPanelProps {
  status: VoiceAssistantStatus;
  transcript: string | null;
  response: string | null;
  onChipPress: (query: string) => void;
  onStop: () => void;
}

interface SimulationChip {
  icon: string;
  label: string;
  query: string;
}

const SIMULATION_CHIPS: readonly SimulationChip[] = [
  { icon: '📍', label: 'Landmark Terdekat', query: 'Mana landmark terdekat?' },
  { icon: '📋', label: 'Semua Landmark', query: 'Apa saja landmark yang ada?' },
  { icon: '🚽', label: 'Di mana Toilet', query: 'Di mana toilet?' },
  { icon: '🪜', label: 'Di mana Tangga', query: 'Di mana tangga turun?' },
];

const STATUS_LABELS: Record<VoiceAssistantStatus, string> = {
  idle: 'Siap Tanya Suara',
  listening: 'Mendengarkan suara...',
  processing: 'Memproses pertanyaan...',
  speaking: 'Membacakan jawaban...',
};

/**
 * Panel Asisten Suara Offline:
 * - Menampilkan status, transkrip pertanyaan, dan jawaban asisten
 * - Menyediakan 4 Quick Simulation Chips untuk uji cepat tanpa mikrofon
 */
export function VoiceAssistantPanel({
  status,
  transcript,
  response,
  onChipPress,
  onStop,
}: VoiceAssistantPanelProps) {
  const isBusy = status !== 'idle';

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>💬 Asisten Suara Offline</Text>
        <View style={styles.headerRight}>
          <Text style={[styles.statusBadge, isBusy && styles.statusBadgeActive]}>
            {STATUS_LABELS[status]}
          </Text>
          {isBusy && (
            <TouchableOpacity
              style={styles.stopChip}
              onPress={onStop}
              accessibilityRole="button"
              accessibilityLabel="Hentikan asisten suara"
            >
              <Text style={styles.stopChipText}>Stop</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Area Transkrip & Jawaban */}
      {(transcript || response) && (
        <View
          style={styles.responseBox}
          accessibilityLiveRegion="assertive"
          accessibilityRole="text"
          accessibilityLabel={
            transcript && response
              ? `Pertanyaan Anda: ${transcript}. Jawaban: ${response}`
              : response ?? transcript ?? ''
          }
        >
          {transcript && (
            <View style={styles.transcriptBlock}>
              <Text style={styles.sectionLabel}>Anda bertanya:</Text>
              <Text style={styles.transcriptText}>{`"${transcript}"`}</Text>
            </View>
          )}
          {response && (
            <View style={styles.answerBlock}>
              <Text style={styles.sectionLabel}>Jawaban Asisten:</Text>
              <Text style={styles.responseText}>{response}</Text>
            </View>
          )}
        </View>
      )}

      {/* Quick Simulation Chips */}
      <Text style={styles.chipsHeading}>Pertanyaan Cepat:</Text>
      <View style={styles.chipsGrid}>
        {SIMULATION_CHIPS.map((chip) => (
          <TouchableOpacity
            key={chip.label}
            style={styles.chip}
            onPress={() => onChipPress(chip.query)}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel={`Tanyakan: ${chip.query}`}
          >
            <Text style={styles.chipIcon}>{chip.icon}</Text>
            <Text style={styles.chipText}>{chip.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

interface VoiceMicFabProps {
  status: VoiceAssistantStatus;
  onStartListening: () => void;
  onStop: () => void;
}

const FAB_META: Record<
  VoiceAssistantStatus,
  { icon: string; bg: string; label: string; hint: string }
> = {
  idle: {
    icon: '🎤',
    bg: Colors.primary,
    label: 'Tekan untuk bertanya dengan suara',
    hint: 'Mengaktifkan mikrofon untuk menanyakan lokasi landmark secara offline.',
  },
  listening: {
    icon: '⏹️',
    bg: Colors.danger,
    label: 'Sedang mendengarkan. Tekan untuk membatalkan',
    hint: 'Mikrofon sedang aktif merekam pertanyaan Anda.',
  },
  processing: {
    icon: '⏳',
    bg: Colors.warning,
    label: 'Sedang memproses pertanyaan',
    hint: 'Mohon tunggu sebentar.',
  },
  speaking: {
    icon: '🔊',
    bg: Colors.primaryLight,
    label: 'Sedang membacakan jawaban. Tekan untuk menghentikan',
    hint: 'Menghentikan suara jawaban asisten.',
  },
};

/**
 * Floating Action Button (FAB) Mikrofon di pojok kanan bawah.
 * Posisi konsisten di seluruh state untuk memudahkan akses pengguna tunanetra.
 */
export function VoiceMicFab({ status, onStartListening, onStop }: VoiceMicFabProps) {
  const meta = FAB_META[status];
  const isIdle = status === 'idle';

  const handlePress = () => {
    if (isIdle) {
      onStartListening();
    } else {
      onStop();
    }
  };

  return (
    <TouchableOpacity
      style={[
        styles.fab,
        { backgroundColor: meta.bg },
        status === 'listening' && styles.fabListeningRing,
      ]}
      onPress={handlePress}
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityLabel={meta.label}
      accessibilityHint={meta.hint}
      accessibilityState={{ busy: status === 'processing' }}
    >
      <Text style={styles.fabIcon}>{meta.icon}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 16,
    marginTop: 20,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  title: {
    ...Typography.h3,
    color: Colors.primaryDark,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusBadge: {
    ...Typography.caption,
    color: Colors.textSecondary,
    backgroundColor: Colors.background,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  statusBadgeActive: {
    color: Colors.primaryDark,
    backgroundColor: Colors.primarySurface,
    borderColor: Colors.primaryLight,
    fontWeight: '600',
  },
  stopChip: {
    backgroundColor: Colors.danger,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  stopChipText: {
    ...Typography.caption,
    color: Colors.textOnDanger,
    fontWeight: '700',
  },
  responseBox: {
    backgroundColor: Colors.background,
    borderRadius: 12,
    padding: 14,
    marginBottom: 14,
    borderLeftWidth: 4,
    borderLeftColor: Colors.primary,
  },
  transcriptBlock: {
    marginBottom: 8,
  },
  answerBlock: {
    marginTop: 2,
  },
  sectionLabel: {
    ...Typography.caption,
    color: Colors.textSecondary,
    fontWeight: '600',
    marginBottom: 2,
  },
  transcriptText: {
    ...Typography.body,
    color: Colors.textPrimary,
    fontStyle: 'italic',
  },
  responseText: {
    ...Typography.bodyBold,
    color: Colors.primaryDark,
    lineHeight: 23,
  },
  chipsHeading: {
    ...Typography.caption,
    color: Colors.textSecondary,
    fontWeight: '600',
    marginBottom: 8,
  },
  chipsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.primarySurface,
    borderWidth: 1,
    borderColor: Colors.primaryLight,
    borderRadius: 20,
    paddingVertical: 10,
    paddingHorizontal: 14,
    minHeight: 44,
  },
  chipIcon: {
    fontSize: 15,
    marginRight: 6,
  },
  chipText: {
    ...Typography.caption,
    color: Colors.primaryDark,
    fontWeight: '700',
  },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 24,
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
  },
  fabListeningRing: {
    borderWidth: 4,
    borderColor: Colors.dangerLight,
  },
  fabIcon: {
    fontSize: 30,
  },
});
