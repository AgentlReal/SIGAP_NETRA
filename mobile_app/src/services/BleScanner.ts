import { BleManager, Device, ScanMode } from 'react-native-ble-plx';
import * as Location from 'expo-location';
import { Platform } from 'react-native';

export class BleScannerService {
  private manager: BleManager;
  private isScanning: boolean = false;
  
  // RADIUS_NETWORKS_COMPANY_ID (AltBeacon): 0x0118 (Little Endian: 18 01)
  // Tapi untuk mempermudah, kita akan mendengarkan semua device yang punya mfg data, 
  // lalu kita filter secara manual di layer atas, atau setidaknya mem-filter device 
  // yang memiliki payload cukup panjang.

  constructor() {
    this.manager = new BleManager();
  }

  public async requestPermissions(): Promise<boolean> {
    if (Platform.OS === 'android') {
      const { status: locationStatus } = await Location.requestForegroundPermissionsAsync();
      if (locationStatus !== 'granted') {
        console.warn('Location permission denied');
        return false;
      }
    }
    return true;
  }

  /**
   * Mulai melakukan scanning
   * @param onDeviceFound Callback yang dieksekusi saat device terdeteksi
   */
  public startScanning(onDeviceFound: (device: Device) => void) {
    if (this.isScanning) return;
    
    this.manager.startDeviceScan(
      null, // null = scan semua UUID
      { scanMode: ScanMode.LowLatency },
      (error, device) => {
        if (error) {
          console.error("BLE Scan Error:", error);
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
