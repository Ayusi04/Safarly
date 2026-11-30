import type { Coordinates } from '../../../shared/types/index.js';

/**
 * Geographic bounds covering India (mainland + Andaman & Nicobar + Lakshadweep).
 */
export function isValidIndiaCoordinates(coords: Coordinates | null | undefined): coords is Coordinates {
  if (!coords) return false;
  const { lat, lng } = coords;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  return lat >= 6.0 && lat <= 37.5 && lng >= 68.0 && lng <= 97.5;
}

/**
 * Great-circle Haversine distance in kilometres rounded to 1 decimal place.
 */
export function haversineKm(a: Coordinates, b: Coordinates): number {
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

/**
 * Rough local urban/hill road transit estimate in minutes based on straight-line distance.
 */
export function estimateTravelMinutesFromKm(km: number, isHilly = false): number {
  if (km <= 0.4) return 5;
  if (km <= 1.2) return 10;
  const avgSpeedKmh = isHilly ? 20 : 28;
  return Math.max(8, Math.round((km / avgSpeedKmh) * 60 + 5));
}
