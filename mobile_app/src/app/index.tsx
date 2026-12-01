import React from 'react';
import { StyleSheet, Text, View, StatusBar, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useProximityEngine } from '../hooks/useProximityEngine';
import { useVoiceAssistant } from '../hooks/useVoiceAssistant';
import { Colors, Typography } from '../theme';
import { Header } from '../components/Header';
import { DistanceCard } from '../components/DistanceCard';
import { LandmarkInfo } from '../components/LandmarkInfo';
import { DangerAlert } from '../components/DangerAlert';
import { NavigationButton } from '../components/NavigationButton';
import { VoiceAssistantPanel, VoiceMicFab } from '../components/VoiceAssistantPanel';

export default function App() {
  const {
    isScanning,
    statusText,
    activeBeaconId,
    activeLandmark,
    activeDistance,
    activeDistanceNumeric,
    isDanger,
    motionIntent,
    startNavigation,
    stopNavigation,
  } = useProximityEngine();

  const voiceAssistant = useVoiceAssistant(activeBeaconId);

  return (
    <SafeAreaView
      style={[
        styles.safeArea,
        isDanger && !!activeLandmark && styles.safeAreaDanger,
      ]}
    >
      <StatusBar
        barStyle="light-content"
        backgroundColor={isDanger && activeLandmark ? Colors.danger : Colors.primary}
      />

      {/* Header */}
      <Header
        isScanning={isScanning}
        statusText={statusText}
        isDanger={isDanger && !!activeLandmark}
      />

      <View style={styles.bodyWrapper}>
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          {/* === STATE 1: Idle — Belum Navigasi === */}
          {!isScanning && (
            <View style={styles.idleContainer}>
              <View style={styles.welcomeCard}>
                <Text style={styles.welcomeIcon}>🧭</Text>
                <Text style={styles.welcomeTitle}>Navigasi Kampus</Text>
                <Text style={styles.welcomeSubtitle}>
                  Lebih aman, mandiri, dan aksesibel.
                </Text>
              </View>

              <View style={styles.guideCard}>
                <Text style={styles.guideTitle}>📋 Panduan Singkat:</Text>
                <Text style={styles.guideText}>
                  Sistem akan memandu arah lorong & bersuara otomatis melalui suara dan getaran.
                </Text>
                <View style={styles.guideSteps}>
                  <GuideStep number="1" text="Tekan tombol Mulai Navigasi" />
                  <GuideStep number="2" text="Berjalan mendekati titik landmark" />
                  <GuideStep number="3" text="Dengarkan panduan suara otomatis" />
                </View>
              </View>

              <NavigationButton
                isNavigating={false}
                onPress={startNavigation}
                style={styles.mainButton}
              />
            </View>
          )}

          {/* === STATE 2: Scanning — Memindai, Belum Ada Beacon === */}
          {isScanning && !activeLandmark && (
            <View style={styles.scanningContainer}>
              <View style={styles.scanningCard}>
                <Text style={styles.scanningIcon}>📡</Text>
                <Text style={styles.scanningTitle}>Memindai Lingkungan...</Text>
                <Text style={styles.scanningSubtitle}>
                  Berjalan mendekati titik-titik landmark untuk mendapatkan informasi lokasi.
                </Text>
              </View>

              <NavigationButton
                isNavigating={true}
                onPress={stopNavigation}
                style={styles.mainButton}
              />
            </View>
          )}

          {/* === STATE 3: Danger — Landmark Bahaya Terdeteksi === */}
          {isScanning && activeLandmark && isDanger && (
            <View style={styles.dangerContainer}>
              <DangerAlert landmarkName={activeLandmark} />

              <DistanceCard
                distanceText={activeDistance}
                distanceNumeric={activeDistanceNumeric}
                isDanger={true}
              />

              <LandmarkInfo
                name={activeLandmark}
                intent={motionIntent}
                isDanger={true}
              />

              <NavigationButton
                isNavigating={true}
                onPress={stopNavigation}
                style={styles.mainButton}
              />
            </View>
          )}

          {/* === STATE 4: Navigation — Landmark Normal Terdeteksi === */}
          {isScanning && activeLandmark && !isDanger && (
            <View style={styles.navigationContainer}>
              <View style={styles.detectedBadge}>
                <Text style={styles.detectedIcon}>✅</Text>
                <Text style={styles.detectedText}>Tujuan Terdeteksi</Text>
              </View>

              <LandmarkInfo
                name={activeLandmark}
                intent={motionIntent}
                isDanger={false}
              />

              <DistanceCard
                distanceText={activeDistance}
                distanceNumeric={activeDistanceNumeric}
                isDanger={false}
              />

              <NavigationButton
                isNavigating={true}
                onPress={stopNavigation}
                style={styles.mainButton}
              />
            </View>
          )}

          {/* Panel Asisten Suara Interaktif (Tersedia di semua state) */}
          <VoiceAssistantPanel
            status={voiceAssistant.status}
            transcript={voiceAssistant.transcript}
            response={voiceAssistant.response}
            onChipPress={voiceAssistant.processTextInput}
            onStop={voiceAssistant.stopAssistant}
          />
        </ScrollView>

        {/* FAB Mikrofon Konsisten di Pojok Kanan Bawah */}
        <VoiceMicFab
          status={voiceAssistant.status}
          onStartListening={voiceAssistant.startListening}
          onStop={voiceAssistant.stopAssistant}
        />
      </View>
    </SafeAreaView>
  );
}

/* --- Sub-Komponen Inline --- */

function GuideStep({ number, text }: { number: string; text: string }) {
  return (
    <View style={guideStepStyles.row}>
      <View style={guideStepStyles.numberCircle}>
        <Text style={guideStepStyles.numberText}>{number}</Text>
      </View>
      <Text style={guideStepStyles.text}>{text}</Text>
    </View>
  );
}

const guideStepStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
  },
  numberCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  numberText: {
    ...Typography.caption,
    color: Colors.textOnPrimary,
    fontWeight: '700',
  },
  text: {
    ...Typography.body,
    color: Colors.textPrimary,
    flex: 1,
  },
});

/* --- Styles Utama --- */

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    width: '100%',
    backgroundColor: Colors.primary, // Agar area di belakang status bar tetap hijau
  },
  safeAreaDanger: {
    backgroundColor: Colors.danger,
  },
  bodyWrapper: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scrollView: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  content: {
    padding: 20,
    paddingBottom: 112, // Ruang agar konten paling bawah tidak tertutup FAB mikrofon
    flexGrow: 1,
  },

  /* Idle State */
  idleContainer: {
    flex: 1,
    justifyContent: 'center',
  },
  welcomeCard: {
    alignItems: 'center',
    marginBottom: 24,
  },
  welcomeIcon: {
    fontSize: 48,
    marginBottom: 12,
  },
  welcomeTitle: {
    ...Typography.h2,
    color: Colors.primaryDark,
    textAlign: 'center',
  },
  welcomeSubtitle: {
    ...Typography.body,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: 6,
  },
  guideCard: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 20,
    marginBottom: 32,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  guideTitle: {
    ...Typography.h3,
    color: Colors.textPrimary,
    marginBottom: 8,
  },
  guideText: {
    ...Typography.body,
    color: Colors.textSecondary,
  },
  guideSteps: {
    marginTop: 8,
  },

  /* Scanning State */
  scanningContainer: {
    flex: 1,
    justifyContent: 'center',
  },
  scanningCard: {
    alignItems: 'center',
    backgroundColor: Colors.primarySurface,
    borderRadius: 20,
    padding: 40,
    marginBottom: 32,
    borderWidth: 1,
    borderColor: Colors.primaryLight,
  },
  scanningIcon: {
    fontSize: 56,
    marginBottom: 16,
  },
  scanningTitle: {
    ...Typography.h2,
    color: Colors.primaryDark,
    textAlign: 'center',
  },
  scanningSubtitle: {
    ...Typography.body,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: 10,
  },

  /* Danger State */
  dangerContainer: {
    flex: 1,
    justifyContent: 'center',
  },

  /* Navigation State */
  navigationContainer: {
    flex: 1,
    justifyContent: 'center',
  },
  detectedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.primarySurface,
    alignSelf: 'flex-start',
    borderRadius: 20,
    paddingVertical: 8,
    paddingHorizontal: 16,
    marginBottom: 16,
  },
  detectedIcon: {
    fontSize: 16,
    marginRight: 8,
  },
  detectedText: {
    ...Typography.bodyBold,
    color: Colors.primaryDark,
  },

  /* Shared */
  mainButton: {
    marginTop: 16,
  },
});
