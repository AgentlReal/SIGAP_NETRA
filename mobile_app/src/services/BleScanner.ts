import * as DeviceInfo from 'expo-device';
import * as Location from 'expo-location';
import { PermissionsAndroid, Platform } from 'react-native';
import { BleManager, Device, ScanMode, State, Subscription } from 'react-native-ble-plx';

export type BleScanErrorReason =
  | 'PERMISSION_DENIED'
  | 'LOCATION_SERVICES_OFF'
  | 'BLUETOOTH_OFF'
  | 'BLUETOOTH_UNSUPPORTED'
  | 'SCAN_FAILED';

export interface PermissionCheckResult {
  granted: boolean;
  reason?: BleScanErrorReason;
  message?: string;
}

export type BleErrorCallback = (reason: BleScanErrorReason, message: string) => void;

export class BleScannerService {
  private manager: BleManager | null = null;
  private isScanning: boolean = false;
  private stateSubscription: Subscription | null = null;

  /**
   * Inisialisasi BleManager secara lazy agar aman saat diimpor di Web / unit test.
   */
  private getManager(): BleManager | null {
    if (Platform.OS === 'web') {
      return null;
    }
    if (!this.manager) {
      try {
        this.manager = new BleManager();
      } catch (error) {
        console.warn('BleManager gagal diinisialisasi (butuh Development Build):', error);
        return null;
      }
    }
    return this.manager;
  }

  /**
   * Memeriksa seluruh izin Bluetooth & Lokasi serta status aktif GPS Android.
   */
  public async requestPermissionsDetailed(): Promise<PermissionCheckResult> {
    if (Platform.OS === 'web') {
      return {
        granted: false,
        reason: 'BLUETOOTH_UNSUPPORTED',
        message: 'Pemindaian BLE hanya tersedia di aplikasi Android atau iOS.',
      };
    }

    if (Platform.OS === 'android') {
      // 1. Izin Lokasi (diperlukan Android untuk hasil pemindaian BLE)
      const { status: locationStatus } = await Location.requestForegroundPermissionsAsync();
      if (locationStatus !== 'granted') {
        console.warn('Location permission denied');
        return {
          granted: false,
          reason: 'PERMISSION_DENIED',
          message: 'Izin lokasi ditolak. Aktifkan izin lokasi untuk memindai beacon.',
        };
      }

      // 2. Pastikan Layanan Lokasi (GPS) aktif di perangkat Android
      try {
        const servicesEnabled = await Location.hasServicesEnabledAsync();
        if (!servicesEnabled) {
          return {
            granted: false,
            reason: 'LOCATION_SERVICES_OFF',
            message: 'Layanan lokasi nonaktif. Mohon nyalakan GPS atau lokasi perangkat Anda.',
          };
        }
      } catch {
        // Lanjutkan jika pemeriksaan layanan lokasi tidak tersedia
      }

      // 3. Izin Bluetooth spesifik Android 12+ (API Level 31+)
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
          return {
            granted: false,
            reason: 'PERMISSION_DENIED',
            message: 'Izin Bluetooth ditolak. Berikan izin perangkat sekitar untuk memulai navigasi.',
          };
        }
      }
    }

    return { granted: true };
  }

  public async requestPermissions(): Promise<boolean> {
    const result = await this.requestPermissionsDetailed();
    return result.granted;
  }

  /**
   * Menunggu state BleManager stabil jika baru diinisialisasi (Unknown / Resetting).
   */
  private async waitForStableBleState(manager: BleManager, timeoutMs = 2500): Promise<State> {
    const initialState = await manager.state();
    if (initialState !== State.Unknown && initialState !== State.Resetting) {
      return initialState;
    }

    return new Promise<State>((resolve) => {
      let settled = false;
      let sub: Subscription | null = null;

      const timer = setTimeout(async () => {
        if (settled) return;
        settled = true;
        sub?.remove();
        resolve(await manager.state());
      }, timeoutMs);

      sub = manager.onStateChange((newState) => {
        if (settled) return;
        if (newState !== State.Unknown && newState !== State.Resetting) {
          settled = true;
          clearTimeout(timer);
          sub?.remove();
          resolve(newState);
        }
      }, true);
    });
  }

  /**
   * Cek apakah Bluetooth menyala; jika mati coba nyalakan (Android < 13) atau laporkan error.
   */
  private async ensureBluetoothState(
    manager: BleManager,
    onError?: BleErrorCallback,
  ): Promise<boolean> {
    const state = await this.waitForStableBleState(manager);

    if (state === State.Unsupported || state === State.Unauthorized) {
      const message =
        state === State.Unauthorized
          ? 'Aplikasi tidak memiliki izin Bluetooth. Periksa pengaturan perangkat.'
          : 'Perangkat tidak mendukung Bluetooth Low Energy.';
      onError?.(state === State.Unauthorized ? 'PERMISSION_DENIED' : 'BLUETOOTH_UNSUPPORTED', message);
      return false;
    }

    if (state === State.PoweredOff) {
      if (Platform.OS === 'android') {
        try {
          await manager.enable();
          const postState = await this.waitForStableBleState(manager, 2000);
          if (postState === State.PoweredOn) {
            return true;
          }
        } catch {
          // Android 13+ melarang enable() terprogram atau user menolak
        }
      }

      onError?.(
        'BLUETOOTH_OFF',
        'Bluetooth perangkat dalam keadaan mati. Mohon nyalakan Bluetooth terlebih dahulu.',
      );
      return false;
    }

    if (state !== State.PoweredOn) {
      onError?.('BLUETOOTH_OFF', 'Modul Bluetooth belum siap. Silakan coba beberapa saat lagi.');
      return false;
    }

    return true;
  }

  /**
   * Mulai melakukan pemindaian BLE.
   * Mengembalikan true jika pemindaian berhasil dimulai, false jika gagal.
   */
  public async startScanning(
    onDeviceFound: (device: Device) => void,
    onError?: BleErrorCallback,
  ): Promise<boolean> {
    if (this.isScanning) return true;

    const manager = this.getManager();
    if (!manager) {
      onError?.(
        'BLUETOOTH_UNSUPPORTED',
        'Modul Bluetooth native tidak tersedia pada platform atau mode berjalan saat ini.',
      );
      return false;
    }

    const isBluetoothOn = await this.ensureBluetoothState(manager, onError);
    if (!isBluetoothOn) {
      console.warn('Gagal memulai scan karena Bluetooth tidak aktif/siap.');
      return false;
    }

    // Pantau perubahan status Bluetooth secara real-time selama pemindaian aktif
    this.stateSubscription?.remove();
    this.stateSubscription = manager.onStateChange((newState) => {
      if (this.isScanning && (newState === State.PoweredOff || newState === State.Unauthorized)) {
        this.stopScanning();
        onError?.(
          newState === State.PoweredOff ? 'BLUETOOTH_OFF' : 'PERMISSION_DENIED',
          newState === State.PoweredOff
            ? 'Koneksi Bluetooth terputus karena Bluetooth perangkat dimatikan.'
            : 'Izin Bluetooth dicabut saat pemindaian berlangsung.',
        );
      }
    }, false);

    try {
      manager.startDeviceScan(
        null, // Scan seluruh paket advertensi lalu filter AltBeacon di parser
        { scanMode: ScanMode.LowLatency },
        (error, device) => {
          if (error) {
            console.error('BLE Scan Error:', error);
            const msg = (error.message || '').toLowerCase();
            if (msg.includes('powered off') || msg.includes('bluetooth')) {
              this.stopScanning();
              onError?.(
                'BLUETOOTH_OFF',
                'Pemindaian berhenti karena Bluetooth perangkat dimatikan.',
              );
            } else if (msg.includes('location')) {
              this.stopScanning();
              onError?.(
                'LOCATION_SERVICES_OFF',
                'Pemindaian terhenti karena layanan lokasi perangkat dimatikan.',
              );
            } else {
              this.stopScanning();
              onError?.('SCAN_FAILED', 'Terjadi gangguan pada pemindaian sinyal Bluetooth.');
            }
            return;
          }

          if (device) {
            onDeviceFound(device);
          }
        },
      );
      this.isScanning = true;
      return true;
    } catch (error) {
      console.error('Gagal memanggil startDeviceScan:', error);
      this.stopScanning();
      onError?.('SCAN_FAILED', 'Gagal memulai pemindaian Bluetooth.');
      return false;
    }
  }

  public stopScanning(): void {
    this.stateSubscription?.remove();
    this.stateSubscription = null;
    try {
      this.manager?.stopDeviceScan();
    } catch {
      // Abaikan jika scan sudah berhenti
    }
    this.isScanning = false;
  }

  public destroy(): void {
    this.stopScanning();
    try {
      this.manager?.destroy();
    } catch {
      // Abaikan
    }
    this.manager = null;
  }
}

// Export singleton instance
export const bleScanner = new BleScannerService();
