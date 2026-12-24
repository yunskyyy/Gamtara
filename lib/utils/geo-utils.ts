export function calculateDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371; // Radius bumi dalam KM
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10; // Pembulatan 1 desimal
}

export const TERNATE_CENTER_LAT = 0.7893;
export const TERNATE_CENTER_LNG = 127.3871;

export type GeoResult =
  | { ok: true; lat: number; lng: number }
  | {
      ok: false;
      code: "UNSUPPORTED" | "INSECURE_CONTEXT" | "PERMISSION_DENIED" | "POSITION_UNAVAILABLE" | "TIMEOUT";
      message: string;
    };

function requestPosition(options: PositionOptions): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });
}

function mapGeolocationError(err: unknown): GeoResult {
  const geoErr = err as Partial<GeolocationPositionError> | null;
  if (geoErr?.code === 1) {
    return {
      ok: false,
      code: "PERMISSION_DENIED",
      message:
        "Izin akses lokasi ditolak oleh browser. Aktifkan izin lokasi pada pengaturan browser atau pilih titik kumpul bersama secara manual.",
    };
  }
  if (geoErr?.code === 2) {
    return {
      ok: false,
      code: "POSITION_UNAVAILABLE",
      message:
        "Sinyal GPS perangkat saat ini tidak tersedia. Pastikan GPS/Lokasi perangkat aktif atau pilih titik kumpul bersama secara manual.",
    };
  }
  if (geoErr?.code === 3) {
    return {
      ok: false,
      code: "TIMEOUT",
      message:
        "Pencarian lokasi GPS melebihi batas waktu (10 detik). Coba lagi di area terbuka atau pilih titik kumpul bersama secara manual.",
    };
  }
  return {
    ok: false,
    code: "POSITION_UNAVAILABLE",
    message:
      "Gagal mendeteksi lokasi perangkat. Anda tetap dapat memilih titik kumpul bersama secara manual.",
  };
}

/**
 * Mengambil koordinat GPS dengan pengecekan secure context, opsi timeout/cache,
 * dan fallback otomatis ke akurasi standar bila mode akurasi tinggi timeout.
 */
export async function getCurrentPositionWithFallback(): Promise<GeoResult> {
  if (typeof window === "undefined" || typeof navigator === "undefined" || !navigator.geolocation) {
    return {
      ok: false,
      code: "UNSUPPORTED",
      message: "Browser atau perangkat ini tidak mendukung GPS. Pilih titik kumpul bersama secara manual.",
    };
  }

  if (!window.isSecureContext) {
    return {
      ok: false,
      code: "INSECURE_CONTEXT",
      message:
        "Akses GPS memerlukan koneksi aman (HTTPS atau localhost). Silakan pilih titik kumpul bersama secara manual.",
    };
  }

  try {
    const pos = await requestPosition({
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 60000,
    });
    return { ok: true, lat: pos.coords.latitude, lng: pos.coords.longitude };
  } catch (err) {
    const geoErr = err as Partial<GeolocationPositionError> | null;
    // Jika gagal dengan TIMEOUT (code 3) atau POSITION_UNAVAILABLE (code 2),
    // coba ulang dengan enableHighAccuracy: false sebelum menyerah.
    if (geoErr?.code === 3 || geoErr?.code === 2) {
      try {
        const fallbackPos = await requestPosition({
          enableHighAccuracy: false,
          timeout: 10000,
          maximumAge: 60000,
        });
        return {
          ok: true,
          lat: fallbackPos.coords.latitude,
          lng: fallbackPos.coords.longitude,
        };
      } catch (fallbackErr) {
        return mapGeolocationError(fallbackErr);
      }
    }
    return mapGeolocationError(err);
  }
}
