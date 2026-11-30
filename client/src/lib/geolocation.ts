import type {
  Coordinates,
  GeocodeLocationResult,
  NearbyDiscoveryResult,
  ReverseGeocodeResult,
} from '@shared/types';
import { apiRequest } from './api';

export type LocationStatus =
  | 'idle'
  | 'requesting'
  | 'granted'
  | 'denied'
  | 'unavailable'
  | 'timeout'
  | 'unsupported'
  | 'insecure'
  | 'error';

export class GeolocationRequestError extends Error {
  status: LocationStatus;

  constructor(message: string, status: LocationStatus) {
    super(message);
    this.name = 'GeolocationRequestError';
    this.status = status;
  }
}

export interface GeolocationFix {
  coordinates: Coordinates;
  accuracyMeters: number | null;
  timestamp: number;
}

export function haversineKmClient(a: Coordinates, b: Coordinates): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  const km = 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return Math.round(km * 10) / 10;
}

export function isGeolocationContextAllowed(): {
  supported: boolean;
  secureContext: boolean;
  reason?: string;
  status?: LocationStatus;
} {
  if (typeof window === 'undefined' || !('geolocation' in navigator)) {
    return {
      supported: false,
      secureContext: false,
      status: 'unsupported',
      reason:
        'Your browser does not support GPS/device geolocation. Enter your city or landmark manually below.',
    };
  }

  const isLocalhost =
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1' ||
    window.location.hostname === '[::1]';

  if (!window.isSecureContext && !isLocalhost) {
    return {
      supported: true,
      secureContext: false,
      status: 'insecure',
      reason:
        'Device GPS access requires an HTTPS connection. Switch to HTTPS or enter your city manually below.',
    };
  }

  return { supported: true, secureContext: true };
}

export async function queryGeolocationPermissionState(): Promise<
  'granted' | 'denied' | 'prompt' | 'unknown'
> {
  if (typeof navigator === 'undefined' || !('permissions' in navigator)) {
    return 'unknown';
  }
  try {
    const status = await navigator.permissions.query({
      name: 'geolocation' as PermissionName,
    });
    return status.state;
  } catch {
    return 'unknown';
  }
}

export function mapPositionError(err: GeolocationPositionError | unknown): GeolocationRequestError {
  if (err && typeof err === 'object' && 'code' in err && typeof (err as GeolocationPositionError).code === 'number') {
    const geoErr = err as GeolocationPositionError;
    if (geoErr.code === 1) {
      return new GeolocationRequestError(
        'Location permission was denied. Enable location access in your browser site settings or enter your location manually.',
        'denied',
      );
    }
    if (geoErr.code === 2) {
      return new GeolocationRequestError(
        'Device GPS or location services appear to be disabled or unavailable right now. Turn on Location/GPS or enter your city manually.',
        'unavailable',
      );
    }
    if (geoErr.code === 3) {
      return new GeolocationRequestError(
        'Location request timed out while acquiring a GPS signal. Move near a window, retry, or enter your location manually.',
        'timeout',
      );
    }
  }
  return new GeolocationRequestError(
    err instanceof Error ? err.message : 'Unable to determine your current location right now.',
    'error',
  );
}

function getRawPosition(options: PositionOptions): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });
}

export async function getCurrentPositionWithFallback(): Promise<GeolocationFix> {
  const check = isGeolocationContextAllowed();
  if (!check.supported || !check.secureContext) {
    throw new GeolocationRequestError(
      check.reason || 'Geolocation unavailable.',
      check.status || 'unsupported',
    );
  }

  try {
    const pos = await getRawPosition({
      enableHighAccuracy: true,
      timeout: 11000,
      maximumAge: 45000,
    });
    return {
      coordinates: {
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
      },
      accuracyMeters: Number.isFinite(pos.coords.accuracy) ? Math.round(pos.coords.accuracy) : null,
      timestamp: pos.timestamp || Date.now(),
    };
  } catch (highAccErr) {
    const mapped = mapPositionError(highAccErr);
    // Do NOT retry if user explicitly denied permission
    if (mapped.status === 'denied') {
      throw mapped;
    }
    // Retry once with coarse/network geolocation if high accuracy GPS timed out or failed
    try {
      const coarsePos = await getRawPosition({
        enableHighAccuracy: false,
        timeout: 9000,
        maximumAge: 180000,
      });
      return {
        coordinates: {
          lat: coarsePos.coords.latitude,
          lng: coarsePos.coords.longitude,
        },
        accuracyMeters: Number.isFinite(coarsePos.coords.accuracy)
          ? Math.round(coarsePos.coords.accuracy)
          : null,
        timestamp: coarsePos.timestamp || Date.now(),
      };
    } catch (coarseErr) {
      throw mapPositionError(coarseErr);
    }
  }
}

export function watchLivePosition(
  onUpdate: (fix: GeolocationFix) => void,
  onError: (error: GeolocationRequestError) => void,
): () => void {
  const check = isGeolocationContextAllowed();
  if (!check.supported || !check.secureContext) {
    onError(
      new GeolocationRequestError(
        check.reason || 'Live tracking unavailable.',
        check.status || 'unsupported',
      ),
    );
    return () => {};
  }

  const watchId = navigator.geolocation.watchPosition(
    (pos) => {
      onUpdate({
        coordinates: {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        },
        accuracyMeters: Number.isFinite(pos.coords.accuracy)
          ? Math.round(pos.coords.accuracy)
          : null,
        timestamp: pos.timestamp || Date.now(),
      });
    },
    (err) => {
      onError(mapPositionError(err));
    },
    {
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 10000,
    },
  );

  return () => {
    navigator.geolocation.clearWatch(watchId);
  };
}

export async function reverseGeocodeCoordinates(
  coords: Coordinates,
): Promise<ReverseGeocodeResult> {
  return apiRequest<ReverseGeocodeResult>(
    `/api/destinations/reverse-geocode?lat=${encodeURIComponent(String(coords.lat))}&lng=${encodeURIComponent(String(coords.lng))}`,
  );
}

export async function geocodeManualLocation(query: string): Promise<GeocodeLocationResult> {
  return apiRequest<GeocodeLocationResult>(
    `/api/destinations/geocode?q=${encodeURIComponent(query.trim())}&scope=global`,
  );
}

export async function fetchNearbyPlaces(
  coords: Coordinates,
  radiusKm = 8,
): Promise<NearbyDiscoveryResult> {
  return apiRequest<NearbyDiscoveryResult>(
    `/api/destinations/nearby?lat=${encodeURIComponent(String(coords.lat))}&lng=${encodeURIComponent(String(coords.lng))}&radiusKm=${encodeURIComponent(String(radiusKm))}`,
  );
}

export async function detectCurrentIndiaLocation(): Promise<ReverseGeocodeResult> {
  const fix = await getCurrentPositionWithFallback();
  return reverseGeocodeCoordinates(fix.coordinates);
}
