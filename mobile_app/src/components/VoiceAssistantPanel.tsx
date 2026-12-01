import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { VoiceAssistantStatus } from '../hooks/useVoiceAssistant';
import { Colors, Typography } from '../theme';

interface QuickPrompt {
  label: string;
  query: string;
}

const QUICK_PROMPTS: readonly QuickPrompt[] = [
  { label: 'Landmark terdekat', query: 'Mana landmark terdekat?' },
  { label: 'Semua titik', query: 'Apa saja landmark yang ada?' },
  { label: 'Arah toilet', query: 'Di mana toilet?' },
  { label: 'Arah tangga', query: 'Di mana tangga turun?' },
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

  return (
    <View
      style={styles.card}
      accessibilityLiveRegion="assertive"
      accessibilityRole="text"
      accessibilityLabel={
        transcript && response
          ? `Pertanyaan Anda: ${transcript}. Jawaban asisten: ${response}`
          : response ?? STATUS_LABELS[status]
      }
    >
      <View style={styles.cardHeader}>
        <View style={styles.headerLeft}>
          <Ionicons
            name={status === 'listening' ? 'mic' : 'chatbubble-ellipses-outline'}
            size={15}
            color={status === 'listening' ? Colors.danger : Colors.primary}
            accessible={false}
            importantForAccessibility="no"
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
  );
}

interface VoiceQuickPromptsProps {
  onPromptPress: (query: string) => void;
}

/**
 * Strip horizontal ringkas bebas emoji di atas dock aksi.
 * Memudahkan pengujian cepat atau interaksi satu sentuhan tanpa mikrofon.
 */
export function VoiceQuickPrompts({ onPromptPress }: VoiceQuickPromptsProps) {
  return (
    <View style={styles.promptStripWrapper}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.promptStripContent}
      >
        {QUICK_PROMPTS.map((item) => (
          <TouchableOpacity
            key={item.label}
            style={styles.promptPill}
            onPress={() => onPromptPress(item.query)}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel={`Tanyakan: ${item.query}`}
          >
            <Text style={styles.promptPillText}>{item.label}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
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
  promptStripWrapper: {
    backgroundColor: Colors.surface,
    borderTopWidth: 1,
    borderTopColor: Colors.divider,
    paddingVertical: 9,
  },
  promptStripContent: {
    paddingHorizontal: 16,
    gap: 8,
    alignItems: 'center',
  },
  promptPill: {
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    minHeight: 38,
    justifyContent: 'center',
  },
  promptPillText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
});
