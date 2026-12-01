/**
 * Spatial Calculator — Euclidean Distance, 8-Wind Compass Bearing & Relative Body Direction
 *
 * Menghitung jarak dan arah mata angin (serta arah relatif hadap tubuh / jarum jam)
 * antara dua titik dalam sistem koordinat kartesius 2D lokal (meter).
 *
 * Sumbu: +X = Timur, +Y = Utara
 */

export interface Position2D {
  /** Posisi horizontal dalam meter (+Timur, -Barat) */
  x: number;
  /** Posisi vertikal dalam meter (+Utara, -Selatan) */
  y: number;
}

export type CompassBearing =
  | 'Utara'
  | 'Timur Laut'
  | 'Timur'
  | 'Tenggara'
  | 'Selatan'
  | 'Barat Daya'
  | 'Barat'
  | 'Barat Laut';

export interface SpatialResult {
  /** Jarak Euclidean dalam meter (dibulatkan ke bilangan bulat terdekat) */
  distance: number;
  /** Nama arah mata angin bahasa Indonesia */
  bearing: CompassBearing;
  /** Simbol panah arah */
  bearingEmoji: string;
  /** Sudut azimuth dalam derajat [0, 360) relatif terhadap sumbu Utara (+Y) */
  azimuthDegrees: number;
}

export interface RelativeDirectionResult {
  /** Sudut relatif dari arah hadap pengguna [0, 360) searah jarum jam */
  relativeAngle: number;
  /** Posisi jarum jam (1 s.d. 12), di mana 12 = lurus di depan */
  clockHour: number;
  /** Frasa arah relatif yang mudah dipahami pengguna tunanetra */
  phrase: string;
}

const COMPASS_SECTORS: readonly {
  min: number;
  max: number;
  name: CompassBearing;
  emoji: string;
}[] = [
  { min: 22.5, max: 67.5, name: 'Timur Laut', emoji: '↗️' },
  { min: 67.5, max: 112.5, name: 'Timur', emoji: '➡️' },
  { min: 112.5, max: 157.5, name: 'Tenggara', emoji: '↘️' },
  { min: 157.5, max: 202.5, name: 'Selatan', emoji: '⬇️' },
  { min: 202.5, max: 247.5, name: 'Barat Daya', emoji: '↙️' },
  { min: 247.5, max: 292.5, name: 'Barat', emoji: '⬅️' },
  { min: 292.5, max: 337.5, name: 'Barat Laut', emoji: '↖️' },
];

export class SpatialCalculator {
  /**
   * Menghitung jarak Euclidean antara dua posisi 2D (meter).
   */
  public computeDistance(from: Position2D, to: Position2D): number {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    return Math.round(Math.sqrt(dx * dx + dy * dy));
  }

  /**
   * Menghitung sudut azimuth (derajat) dari sumbu Utara (+Y), searah jarum jam.
   */
  public computeAzimuth(from: Position2D, to: Position2D): number {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    if (dx === 0 && dy === 0) {
      return 0;
    }
    const radians = Math.atan2(dx, dy);
    const rawDegrees = (radians * 180) / Math.PI;
    return ((rawDegrees % 360) + 360) % 360;
  }

  /**
   * Mengonversi sudut azimuth ke label arah mata angin 8-sektor.
   */
  public azimuthToBearing(azimuth: number): { name: CompassBearing; emoji: string } {
    const normalized = ((azimuth % 360) + 360) % 360;
    if (normalized >= 337.5 || normalized < 22.5) {
      return { name: 'Utara', emoji: '⬆️' };
    }
    for (const sector of COMPASS_SECTORS) {
      if (normalized >= sector.min && normalized < sector.max) {
        return { name: sector.name, emoji: sector.emoji };
      }
    }
    return { name: 'Utara', emoji: '⬆️' };
  }

  /**
   * Mengonversi azimuth absolut dan heading kompas pengguna menjadi arah relatif tubuh & jarum jam.
   */
  public computeRelativeDirection(
    targetAzimuthDegrees: number,
    userHeadingDegrees: number,
  ): RelativeDirectionResult {
    const relativeAngle = (((targetAzimuthDegrees - userHeadingDegrees) % 360) + 360) % 360;
    const clockHour = Math.round(relativeAngle / 30) % 12 || 12;

    let zoneLabel: string;
    if (relativeAngle >= 337.5 || relativeAngle < 22.5) {
      zoneLabel = 'lurus di depan Anda';
    } else if (relativeAngle < 67.5) {
      zoneLabel = 'serong kanan depan';
    } else if (relativeAngle < 112.5) {
      zoneLabel = 'di sebelah kanan Anda';
    } else if (relativeAngle < 157.5) {
      zoneLabel = 'serong kanan belakang';
    } else if (relativeAngle < 202.5) {
      zoneLabel = 'di belakang Anda';
    } else if (relativeAngle < 247.5) {
      zoneLabel = 'serong kiri belakang';
    } else if (relativeAngle < 292.5) {
      zoneLabel = 'di sebelah kiri Anda';
    } else {
      zoneLabel = 'serong kiri depan';
    }

    return {
      relativeAngle,
      clockHour,
      phrase: `${zoneLabel} (arah jam ${clockHour})`,
    };
  }

  /**
   * Menghitung jarak, sudut azimuth, dan arah mata angin dari origin ke target.
   */
  public compute(from: Position2D, to: Position2D): SpatialResult {
    const distance = this.computeDistance(from, to);
    const azimuthDegrees = this.computeAzimuth(from, to);
    const bearing = this.azimuthToBearing(azimuthDegrees);

    return {
      distance,
      bearing: bearing.name,
      bearingEmoji: bearing.emoji,
      azimuthDegrees,
    };
  }
}
