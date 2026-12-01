import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useCallback, useMemo, useState } from 'react';
import { Platform, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Header } from '../components/Header';
import { LandmarkTelemetry } from '../components/LandmarkTelemetry';
import { BottomActionDock } from '../components/NavigationButton';
import { ScanningStage } from '../components/ScanningStage';
import { VoiceQuickPrompts, VoiceTranscriptCard } from '../components/VoiceAssistantPanel';
import landmarksData from '../data/landmarks.json';
import { useCompassHeading } from '../hooks/useCompassHeading';
import { useProximityEngine } from '../hooks/useProximityEngine';
import { useVoiceAssistant, VoiceAssistantStatus } from '../hooks/useVoiceAssistant';
import { speechCoordinator } from '../services/SpeechCoordinator';
import { Colors, Typography } from '../theme';
import type { MotionIntent } from '../utils/TrajectoryEstimator';

const LANDMARK_COUNT = Object.keys(landmarksData).length;
const SPEECH_RATES = [1.0, 1.25, 1.5, 0.85] as const;
const RATE_LABELS: Record<number, string> = {
  0.85: 'Kecepatan suara lambat',
  1.0: 'Kecepatan suara normal',
  1.25: 'Kecepatan suara cepat',
  1.5: 'Kecepatan suara sangat cepat',
};

type WebPreviewMode = 'scanning' | 'navigation' | 'danger' | null;

function getWebPreviewMode(): WebPreviewMode {
  if (Platform.OS !== 'web' || typeof window === 'undefined') {
    return null;
  }
  const param = new URLSearchParams(window.location.search).get('preview');
  if (param === 'scanning' || param === 'navigation' || param === 'danger') {
    return param;
  }
  return null;
}

export default function App() {
  const [rateIndex, setRateIndex] = useState(0);
  const speechRate = SPEECH_RATES[rateIndex];

  const engine = useProximityEngine(speechRate);
  const compassHeading = useCompassHeading();
  const previewMode = useMemo(() => getWebPreviewMode(), []);

  const effectiveActiveBeaconId =
    previewMode === 'navigation'
      ? '1_101'
      : previewMode === 'danger'
        ? '1_102'
        : engine.activeBeaconId;

  const activeDistance =
    previewMode === 'navigation'
      ? 'sekitar 1 meter'
      : previewMode === 'danger'
        ? 'sekitar 1 meter'
        : engine.activeDistance;

  const voiceAssistant = useVoiceAssistant(effectiveActiveBeaconId, {
    userHeadingDegrees: compassHeading,
    activeDistanceText: activeDistance,
  });

  const handleCycleSpeechRate = useCallback(() => {
    const nextIdx = (rateIndex + 1) % SPEECH_RATES.length;
    const nextRate = SPEECH_RATES[nextIdx];
    setRateIndex(nextIdx);
    speechCoordinator.setDefaultRate(nextRate);
    Haptics.selectionAsync();
    speechCoordinator.speak(RATE_LABELS[nextRate] ?? `Kecepatan suara ${nextRate} kali`, {
      priority: 'ASSISTANT',
      language: 'id-ID',
      rate: nextRate,
      skipHistory: true,
    });
  }, [rateIndex]);

  const isScanning = previewMode ? true : engine.isScanning;
  const isDanger = previewMode ? previewMode === 'danger' : engine.isDanger;
  const activeLandmark =
    previewMode === 'scanning'
      ? null
      : previewMode === 'navigation'
        ? 'Pintu Masuk Lobi Utama'
        : previewMode === 'danger'
          ? 'Tangga Turun Gedung A'
          : engine.activeLandmark;
  const activeDistanceNumeric =
    previewMode === 'navigation'
      ? 1.4
      : previewMode === 'danger'
        ? 1.1
        : engine.activeDistanceNumeric;
  const motionIntent: MotionIntent =
    previewMode === 'navigation' || previewMode === 'danger'
      ? 'APPROACHING'
      : engine.motionIntent;
  const statusText = previewMode ? 'Memindai Lingkungan...' : engine.statusText;

  const voiceStatus: VoiceAssistantStatus = voiceAssistant.status;
  const voiceTranscript =
    previewMode === 'navigation' && !voiceAssistant.transcript
      ? 'Di mana toilet?'
      : voiceAssistant.transcript;
  const voiceResponse =
    previewMode === 'navigation' && !voiceAssistant.response
      ? 'Toilet berjarak 13 meter serong kiri depan (arah jam 11) dari posisi Anda di Pintu Masuk Lobi Utama.'
      : voiceAssistant.response;

  const dangerActive = isScanning && isDanger && !!activeLandmark;

  return (
    <SafeAreaView
      style={[styles.safeArea, dangerActive && styles.safeAreaDanger]}
    >
      <StatusBar
        barStyle="light-content"
        backgroundColor={dangerActive ? Colors.danger : Colors.primary}
      />

      {/* Zona 1: Header Status Tetap + Pengaturan Tempo Suara */}
      <Header
        isScanning={isScanning}
        statusText={statusText}
        isDanger={dangerActive}
        speechRate={speechRate}
        onCycleSpeechRate={handleCycleSpeechRate}
      />

      {/* Zona 2: Main Telemetry Stage */}
      <View style={styles.stageWrapper}>
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.stageContent}
          showsVerticalScrollIndicator={false}
        >
          {/* STATE 1: Idle — Belum Navigasi */}
          {!isScanning && (
            <View style={styles.idleContainer}>
              <View style={styles.readinessBar}>
                <View style={styles.readinessLeft}>
                  <Ionicons
                    name="checkmark-circle"
                    size={16}
                    color={Colors.primaryAccent}
                    accessible={false}
                    importantForAccessibility="no"
                  />
                  <Text style={styles.readinessText}>Offline-First Siap</Text>
                </View>
                <Text style={styles.readinessCount}>
                  {compassHeading != null ? `${LANDMARK_COUNT} Titik · Kompas Aktif` : `${LANDMARK_COUNT} Titik Lokal`}
                </Text>
              </View>

              <View style={styles.heroHeader}>
                <Text style={styles.heroOverline}>PANDUAN LINGKUNGAN KAMPUS</Text>
                <Text style={styles.heroTitle}>Orientasi Ruang Mandiri Berbasis Suara</Text>
                <Text style={styles.heroSubtitle}>
                  Deteksi lokasi dan peringatan tangga secara otomatis melalui suar Bluetooth Low Energy tanpa koneksi internet.
                </Text>
              </View>

              <View style={styles.stepsCard}>
                <GuideStep
                  number="01"
                  title="Mulai Pemindaian"
                  description="Ketuk tombol Mulai Navigasi di kiri bawah layar."
                />
                <View style={styles.stepDivider} />
                <GuideStep
                  number="02"
                  title="Berjalan di Koridor"
                  description="Getaran dini aktif saat mendekati area tangga atau titik bahaya."
                />
                <View style={styles.stepDivider} />
                <GuideStep
                  number="03"
                  title="Dengar Ulang & Tanya Suara"
                  description="Ketuk kartu lokasi untuk dengar ulang atau gunakan Tanya Suara di kanan bawah."
                />
              </View>
            </View>
          )}

          {/* STATE 2: Scanning — Memindai, Belum Ada Suar */}
          {isScanning && !activeLandmark && (
            <View style={styles.centeredStage}>
              <ScanningStage
                landmarkCount={LANDMARK_COUNT}
                onReplay={engine.replayActiveLandmark}
              />
            </View>
          )}

          {/* STATE 3 & 4: Navigation Normal & Hazard Alert (Unified Telemetry + Tap-to-Replay) */}
          {isScanning && activeLandmark && (
            <View style={styles.centeredStage}>
              <LandmarkTelemetry
                name={activeLandmark}
                distanceText={activeDistance}
                distanceNumeric={activeDistanceNumeric}
                intent={motionIntent}
                isDanger={isDanger}
                onReplay={engine.replayActiveLandmark}
              />
            </View>
          )}

          {/* Kartu Transkrip & Jawaban Suara */}
          <VoiceTranscriptCard
            status={voiceStatus}
            transcript={voiceTranscript}
            response={voiceResponse}
            onStop={voiceAssistant.stopAssistant}
          />
        </ScrollView>

        {/* Zona 3: Grid 2x2 Quick Prompts + Fixed Bottom Action Dock */}
        <VoiceQuickPrompts onPromptPress={voiceAssistant.processTextInput} />
        <BottomActionDock
          isNavigating={isScanning}
          onToggleNavigation={isScanning ? engine.stopNavigation : engine.startNavigation}
          voiceStatus={voiceStatus}
          onStartVoice={voiceAssistant.startListening}
          onStopVoice={voiceAssistant.stopAssistant}
        />
      </View>
    </SafeAreaView>
  );
}

/* --- Sub-Komponen Inline --- */

function GuideStep({
  number,
  title,
  description,
}: {
  number: string;
  title: string;
  description: string;
}) {
  return (
    <View style={guideStyles.row} accessible={true}>
      <Text style={guideStyles.stepNumber}>{number}</Text>
      <View style={guideStyles.textCol}>
        <Text style={guideStyles.title}>{title}</Text>
        <Text style={guideStyles.desc}>{description}</Text>
      </View>
    </View>
  );
}

const guideStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 14,
    paddingHorizontal: 16,
    gap: 14,
  },
  stepNumber: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.primary,
    fontVariant: ['tabular-nums'],
    paddingTop: 2,
  },
  textCol: {
    flex: 1,
  },
  title: {
    ...Typography.bodyBold,
    color: Colors.textPrimary,
  },
  desc: {
    ...Typography.caption,
    color: Colors.textSecondary,
    marginTop: 2,
  },
});

/* --- Styles Utama --- */

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    width: '100%',
    backgroundColor: Colors.primary,
  },
  safeAreaDanger: {
    backgroundColor: Colors.danger,
  },
  stageWrapper: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scrollView: {
    flex: 1,
  },
  stageContent: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    flexGrow: 1,
    justifyContent: 'center',
  },
  centeredStage: {
    justifyContent: 'center',
  },

  /* Idle State */
  idleContainer: {
    gap: 14,
  },
  readinessBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.primarySurface,
    borderWidth: 1,
    borderColor: Colors.primaryBorder,
    borderRadius: 8,
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  readinessLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  readinessText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  readinessCount: {
    fontSize: 12.5,
    fontWeight: '600',
    color: Colors.primary,
  },
  heroHeader: {
    paddingHorizontal: 2,
  },
  heroOverline: {
    ...Typography.overline,
    color: Colors.primary,
    marginBottom: 6,
  },
  heroTitle: {
    ...Typography.h1,
    color: Colors.textPrimary,
  },
  heroSubtitle: {
    ...Typography.body,
    color: Colors.textSecondary,
    marginTop: 8,
  },
  stepsCard: {
    backgroundColor: Colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  stepDivider: {
    height: 1,
    backgroundColor: Colors.divider,
    marginHorizontal: 16,
  },
});
