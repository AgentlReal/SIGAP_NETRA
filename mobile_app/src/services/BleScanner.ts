import { BleManager, Device, ScanMode, State } from 'react-native-ble-plx';
import * as Location from 'expo-location';
import { Platform, PermissionsAndroid, Alert } from 'react-native';
import * as DeviceInfo from 'expo-device';

export class BleScannerService {
  private manager: BleManager;
  private isScanning: boolean = false;
  
  constructor() {
    this.manager = new BleManager();
  }

  public async requestPermissions(): Promise<boolean> {
    if (Platform.OS === 'android') {
      // 1. Minta izin Lokasi (diperlukan untuk BLE scan di hampir semua versi Android)
      const { status: locationStatus } = await Location.requestForegroundPermissionsAsync();
      if (locationStatus !== 'granted') {
        console.warn('Location permission denied');
        return false;
      }

      // 2. Minta izin spesifik Bluetooth untuk Android 12+ (API Level 31+)
      if (DeviceInfo.platformApiLevel && DeviceInfo.platformApiLevel >= 31) {
        const granted = await PermissionsAndroid.requestMultiple([
          PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
          PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
        ]);

        if (
          granted[PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN] !== PermissionsAndroid.RESULTS.GRANTED ||
          granted[PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT] !== PermissionsAndroid.RESULTS.GRANTED
        ) {
          console.warn('Bluetooth 12+ permissions denied');
          return false;
        }
      }
    }
    return true;
  }

  /**
   * Cek apakah Bluetooth menyala, jika tidak coba nyalakan (hanya Android)
   */
  private async ensureBluetoothState(): Promise<boolean> {
    const state = await this.manager.state();
    if (state === State.PoweredOff) {
      if (Platform.OS === 'android') {
        try {
          await this.manager.enable();
          return true;
        } catch (e) {
          console.warn("User menolak untuk menyalakan Bluetooth");
          return false;
        }
      } else {
        Alert.alert("Bluetooth Mati", "Harap nyalakan Bluetooth melalui pengaturan perangkat Anda.");
        return false;
      }
    }
    return state === State.PoweredOn;
  }

  /**
   * Mulai melakukan scanning
   * @param onDeviceFound Callback yang dieksekusi saat device terdeteksi
   */
  public async startScanning(onDeviceFound: (device: Device) => void) {
    if (this.isScanning) return;
    
    // Pastikan Bluetooth menyala sebelum melakukan scan
    const isBluetoothOn = await this.ensureBluetoothState();
    if (!isBluetoothOn) {
      console.warn("Gagal memulai scan karena Bluetooth mati.");
      return;
    }
    
    this.manager.startDeviceScan(
      null, // null = scan semua UUID
      { scanMode: ScanMode.LowLatency },
      (error, device) => {
        if (error) {
          console.error("BLE Scan Error:", error);
          if (error.message.includes("powered off")) {
            Alert.alert("Bluetooth Mati", "Bluetooth Anda mati selama pemindaian.");
            this.stopScanning();
          }
          return;
        }
        
        if (device) {
          onDeviceFound(device);
        }
      }
    );
    this.isScanning = true;
  }

  public stopScanning() {
    this.manager.stopDeviceScan();
    this.isScanning = false;
  }

  public destroy() {
    this.manager.destroy();
  }
}

// Export singleton instance
export const bleScanner = new BleScannerService();
