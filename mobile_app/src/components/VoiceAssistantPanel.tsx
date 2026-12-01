import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { VoiceAssistantStatus } from '../hooks/useVoiceAssistant';
import { Colors, Typography } from '../theme';

interface QuickPrompt {
  label: string;
  query: string;
  hint: string;
}

const QUICK_PROMPTS: readonly QuickPrompt[] = [
  {
    label: 'Di mana saya?',
    query: 'Di mana saya sekarang?',
    hint: 'Menanyakan posisi landmark terdekat Anda saat ini.',
  },
  {
    label: 'Terdekat',
    query: 'Mana landmark terdekat?',
    hint: 'Menanyakan tiga fasilitas terdekat dari lokasi Anda.',
  },
  {
    label: 'Cek bahaya',
    query: 'Ada bahaya di sekitar?',
    hint: 'Memeriksa jarak dan arah ke titik bahaya seperti tangga turun.',
  },
  {
    label: 'Semua titik',
    query: 'Apa saja landmark yang ada?',
    hint: 'Mendengarkan daftar seluruh landmark yang terdaftar.',
  },
];

const STATUS_LABELS: Record<VoiceAssistantStatus, string> = {
  idle: 'Siap',
  listening: 'Mendengarkan suara Anda...',
  processing: 'Memproses pertanyaan...',
  speaking: 'Membacakan jawaban...',
};

interface VoiceTranscriptCardProps {
  status: VoiceAssistantStatus;
  transcript: string | null;
  response: string | null;
  onStop: () => void;
}

/**
 * Kartu transkrip & jawaban Asisten Suara Offline.
 * Hanya muncul di area konten utama saat ada interaksi aktif atau hasil jawaban.
 */
export function VoiceTranscriptCard({
  status,
  transcript,
  response,
  onStop,
}: VoiceTranscriptCardProps) {
  const isBusy = status !== 'idle';
  if (!isBusy && !transcript && !response) {
    return null;
  }

  const summaryLabel =
    transcript && response
      ? `Asisten Suara Offline. Pertanyaan Anda: ${transcript}. Jawaban asisten: ${response}`
      : response
        ? `Asisten Suara Offline. ${response}`
        : `Asisten Suara Offline. ${STATUS_LABELS[status]}`;

  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View
          style={styles.headerLeft}
          accessible={false}
          importantForAccessibility="no-hide-descendants"
        >
          <Ionicons
            name={status === 'listening' ? 'mic' : 'chatbubble-ellipses-outline'}
            size={15}
            color={status === 'listening' ? Colors.danger : Colors.primary}
          />
          <Text style={styles.headerTitle}>ASISTEN SUARA OFFLINE</Text>
        </View>

        {isBusy && (
          <TouchableOpacity
            style={styles.stopButton}
            onPress={onStop}
            accessibilityRole="button"
            accessibilityLabel="Hentikan asisten suara"
          >
            <Text style={styles.stopButtonText}>Hentikan</Text>
          </TouchableOpacity>
        )}
      </View>

      <View accessible={true} accessibilityLabel={summaryLabel}>
        {isBusy && !response && (
          <Text style={[styles.liveStatus, status === 'listening' && styles.liveStatusListening]}>
            {STATUS_LABELS[status]}
          </Text>
        )}

        {transcript && (
          <View style={styles.queryBlock}>
            <Text style={styles.fieldLabel}>Pertanyaan:</Text>
            <Text style={styles.transcriptText}>{`"${transcript}"`}</Text>
          </View>
        )}

        {response && (
          <View style={styles.answerBlock}>
            <Text style={styles.fieldLabel}>Jawaban:</Text>
            <Text style={styles.responseText}>{response}</Text>
          </View>
        )}
      </View>
    </View>
  );
}

interface VoiceQuickPromptsProps {
  onPromptPress: (query: string) => void;
}

/**
 * Grid 2x2 ringkas bebas emoji di atas dock aksi.
 * Seluruh 4 pertanyaan inti terlihat langsung tanpa perlu geser horizontal di layar 360dp.
 */
export function VoiceQuickPrompts({ onPromptPress }: VoiceQuickPromptsProps) {
  return (
    <View style={styles.promptGridWrapper}>
      <View style={styles.promptGrid}>
        {QUICK_PROMPTS.map((item) => (
          <TouchableOpacity
            key={item.label}
            style={styles.promptCell}
            onPress={() => onPromptPress(item.query)}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel={`Tanyakan: ${item.query}`}
            accessibilityHint={item.hint}
          >
            <Text style={styles.promptCellText} numberOfLines={1}>
              {item.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 12,
    padding: 16,
    marginTop: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    borderLeftWidth: 4,
    borderLeftColor: Colors.primary,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
    gap: 8,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerTitle: {
    ...Typography.overline,
    color: Colors.primaryDark,
  },
  stopButton: {
    backgroundColor: Colors.dangerSurface,
    borderWidth: 1,
    borderColor: Colors.dangerBorder,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  stopButtonText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.danger,
  },
  liveStatus: {
    ...Typography.bodyBold,
    color: Colors.primary,
    marginVertical: 4,
  },
  liveStatusListening: {
    color: Colors.danger,
  },
  queryBlock: {
    marginBottom: 8,
  },
  answerBlock: {
    marginTop: 2,
  },
  fieldLabel: {
    ...Typography.caption,
    color: Colors.textSecondary,
    fontWeight: '600',
  },
  transcriptText: {
    ...Typography.body,
    color: Colors.textPrimary,
    fontStyle: 'italic',
    marginTop: 2,
  },
  responseText: {
    ...Typography.bodyBold,
    color: Colors.primaryDark,
    marginTop: 2,
  },
  promptGridWrapper: {
    backgroundColor: Colors.surface,
    borderTopWidth: 1,
    borderTopColor: Colors.divider,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 4,
  },
  promptGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  promptCell: {
    width: '48.5%',
    flexGrow: 1,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 8,
    minHeight: 44,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  promptCellText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
});
