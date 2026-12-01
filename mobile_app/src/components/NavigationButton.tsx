import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { VoiceAssistantStatus } from '../hooks/useVoiceAssistant';
import { Colors, Typography } from '../theme';

interface BottomActionDockProps {
  isNavigating: boolean;
  onToggleNavigation: () => void;
  voiceStatus: VoiceAssistantStatus;
  onStartVoice: () => void;
  onStopVoice: () => void;
}

const VOICE_BTN_META: Record<
  VoiceAssistantStatus,
  {
    icon: React.ComponentProps<typeof Ionicons>['name'];
    label: string;
    a11yLabel: string;
    a11yHint: string;
  }
> = {
  idle: {
    icon: 'mic-outline',
    label: 'TANYA SUARA',
    a11yLabel: 'Tanya dengan suara',
    a11yHint: 'Mengaktifkan mikrofon asisten suara offline.',
  },
  listening: {
    icon: 'stop-circle-outline',
    label: 'MEREKAM...',
    a11yLabel: 'Sedang mendengarkan. Ketuk untuk membatalkan',
    a11yHint: 'Mikrofon sedang merekam pertanyaan Anda.',
  },
  processing: {
    icon: 'hourglass-outline',
    label: 'MEMPROSES',
    a11yLabel: 'Sedang memproses pertanyaan',
    a11yHint: 'Mohon tunggu sebentar.',
  },
  speaking: {
    icon: 'volume-high-outline',
    label: 'HENTIKAN SUARA',
    a11yLabel: 'Sedang membacakan jawaban. Ketuk untuk menghentikan',
    a11yHint: 'Menghentikan suara jawaban asisten.',
  },
};

/**
 * Fixed Bottom Action Dock (Muscle-Memory Anchor)
 *
 * Menjaga tombol kontrol Navigasi (kiri) dan Tanya Suara (kanan) selalu berada
 * di posisi koordinat layar yang konstan di semua state aplikasi, dengan tinggi
 * target sentuh >= 68px dan tanpa menimpa konten di atasnya.
 */
export function BottomActionDock({
  isNavigating,
  onToggleNavigation,
  voiceStatus,
  onStartVoice,
  onStopVoice,
}: BottomActionDockProps) {
  const voiceMeta = VOICE_BTN_META[voiceStatus];
  const isVoiceIdle = voiceStatus === 'idle';
  const isVoiceBusy = !isVoiceIdle;

  const handleVoicePress = () => {
    if (isVoiceIdle) {
      onStartVoice();
    } else {
      onStopVoice();
    }
  };

  return (
    <View style={styles.dockContainer}>
      <TouchableOpacity
        style={[
          styles.navButton,
          isNavigating ? styles.navButtonStop : styles.navButtonStart,
        ]}
        onPress={onToggleNavigation}
        activeOpacity={0.82}
        accessibilityRole="button"
        accessibilityLabel={isNavigating ? 'Hentikan Navigasi' : 'Mulai Navigasi Kampus'}
        accessibilityHint={
          isNavigating
            ? 'Menghentikan pemindaian Bluetooth dan suara navigasi.'
            : 'Memulai pemindaian Bluetooth Low Energy untuk mendeteksi landmark sekitar.'
        }
      >
        <Ionicons
          name={isNavigating ? 'stop-circle-outline' : 'navigate-outline'}
          size={20}
          color={Colors.textOnPrimary}
          accessible={false}
          importantForAccessibility="no"
        />
        <Text style={styles.navButtonText}>
          {isNavigating ? 'HENTIKAN' : 'MULAI NAVIGASI'}
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={[
          styles.voiceButton,
          voiceStatus === 'listening' && styles.voiceButtonListening,
          voiceStatus === 'processing' && styles.voiceButtonProcessing,
          voiceStatus === 'speaking' && styles.voiceButtonSpeaking,
        ]}
        onPress={handleVoicePress}
        activeOpacity={0.82}
        accessibilityRole="button"
        accessibilityLabel={voiceMeta.a11yLabel}
        accessibilityHint={voiceMeta.a11yHint}
        accessibilityState={{ busy: voiceStatus === 'processing' }}
      >
        <Ionicons
          name={voiceMeta.icon}
          size={20}
          color={isVoiceBusy ? Colors.textOnPrimary : Colors.primary}
          accessible={false}
          importantForAccessibility="no"
        />
        <Text
          style={[
            styles.voiceButtonText,
            isVoiceBusy && styles.voiceButtonTextActive,
          ]}
          numberOfLines={1}
        >
          {voiceMeta.label}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  dockContainer: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  navButton: {
    flex: 1.25,
    minHeight: 68,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    gap: 8,
  },
  navButtonStart: {
    backgroundColor: Colors.primary,
  },
  navButtonStop: {
    backgroundColor: Colors.danger,
  },
  navButtonText: {
    ...Typography.button,
    color: Colors.textOnPrimary,
  },
  voiceButton: {
    flex: 1,
    minHeight: 68,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    gap: 6,
    backgroundColor: Colors.primarySurface,
    borderWidth: 1.5,
    borderColor: Colors.primary,
  },
  voiceButtonListening: {
    backgroundColor: Colors.danger,
    borderColor: Colors.dangerDark,
  },
  voiceButtonProcessing: {
    backgroundColor: Colors.warning,
    borderColor: Colors.warning,
  },
  voiceButtonSpeaking: {
    backgroundColor: Colors.primaryDark,
    borderColor: Colors.primaryDark,
  },
  voiceButtonText: {
    ...Typography.button,
    fontSize: 13.5,
    color: Colors.primary,
  },
  voiceButtonTextActive: {
    color: Colors.textOnPrimary,
  },
});
