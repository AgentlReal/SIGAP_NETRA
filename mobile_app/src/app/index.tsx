import React from 'react';
import { StyleSheet, Text, View, TouchableOpacity, SafeAreaView, StatusBar } from 'react-native';
import { useProximityEngine } from '../hooks/useProximityEngine';

export default function App() {
  const {
    isScanning,
    statusText,
    activeLandmark,
    activeDistance,
    motionIntent,
    startNavigation,
    stopNavigation,
  } = useProximityEngine();

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#121212" />
      
      <View style={styles.header}>
        <Text style={styles.title} accessibilityRole="header">
          SIGAP-NETRA
        </Text>
        <Text style={styles.subtitle}>
          Asisten Navigasi Ruangan
        </Text>
      </View>

      <View style={styles.statusContainer} accessibilityLiveRegion="polite">
        <Text style={styles.statusLabel}>Status Koneksi:</Text>
        <Text style={[styles.statusValue, isScanning ? styles.textActive : styles.textInactive]}>
          {statusText}
        </Text>

        {activeLandmark && (
          <View style={styles.landmarkCard} accessibilityLiveRegion="assertive">
            <Text style={styles.landmarkLabel}>Titik Terdekat:</Text>
            <Text style={styles.landmarkValue}>{activeLandmark}</Text>
            {activeDistance && (
              <Text style={styles.landmarkMeta}>Perkiraan Jarak: {activeDistance}</Text>
            )}
            {motionIntent && motionIntent !== 'UNKNOWN' && (
              <Text style={styles.landmarkMeta}>
                Arah Gerak: {motionIntent === 'APPROACHING' ? 'Mendekat ⬇️' : motionIntent === 'DEPARTING' ? 'Menjauh ⬆️' : 'Di Sekitar ⏸️'}
              </Text>
            )}
          </View>
        )}
      </View>

      <View style={styles.controlsContainer}>
        {!isScanning ? (
          <TouchableOpacity
            style={[styles.button, styles.buttonStart]}
            onPress={startNavigation}
            accessibilityRole="button"
            accessibilityLabel="Mulai Navigasi Lingkungan"
            accessibilityHint="Akan memulai pemindaian Bluetooth untuk mendeteksi area sekitar."
          >
            <Text style={styles.buttonText}>MULAI NAVIGASI</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={[styles.button, styles.buttonStop]}
            onPress={stopNavigation}
            accessibilityRole="button"
            accessibilityLabel="Hentikan Navigasi"
            accessibilityHint="Akan menghentikan pemindaian dan mematikan suara."
          >
            <Text style={styles.buttonText}>HENTIKAN</Text>
          </TouchableOpacity>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#121212', // Latar belakang gelap (kontras tinggi)
    padding: 20,
    justifyContent: 'space-between',
  },
  header: {
    marginTop: 40,
    alignItems: 'center',
  },
  title: {
    fontSize: 36,
    fontWeight: 'bold',
    color: '#FFFFFF',
    letterSpacing: 2,
  },
  subtitle: {
    fontSize: 18,
    color: '#BBBBBB',
    marginTop: 8,
  },
  statusContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  statusLabel: {
    fontSize: 20,
    color: '#888888',
    marginBottom: 8,
  },
  statusValue: {
    fontSize: 24,
    fontWeight: 'bold',
    textAlign: 'center',
    paddingHorizontal: 20,
  },
  textActive: {
    color: '#4CAF50', // Hijau terang
  },
  textInactive: {
    color: '#F44336', // Merah terang
  },
  landmarkCard: {
    marginTop: 40,
    padding: 24,
    backgroundColor: '#1E1E1E',
    borderRadius: 16,
    borderWidth: 2,
    borderColor: '#4CAF50',
    width: '100%',
    alignItems: 'center',
  },
  landmarkLabel: {
    fontSize: 18,
    color: '#BBBBBB',
    marginBottom: 8,
  },
  landmarkValue: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#FFFFFF',
    textAlign: 'center',
  },
  landmarkMeta: {
    fontSize: 16,
    color: '#81C784',
    marginTop: 6,
    fontWeight: '600',
    textAlign: 'center',
  },
  controlsContainer: {
    marginBottom: 40,
  },
  button: {
    paddingVertical: 24,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
  },
  buttonStart: {
    backgroundColor: '#2196F3', // Biru terang
  },
  buttonStop: {
    backgroundColor: '#F44336', // Merah peringatan
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: '900',
    letterSpacing: 1.5,
  },
});
