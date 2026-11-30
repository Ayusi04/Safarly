import type { FullTripData, Trip } from '@shared/types';
import { apiRequest } from '@/lib/api';

const TRIPS_INDEX_KEY = 'safarly_trips_index';
const TRIP_DETAIL_PREFIX = 'safarly_trip_';

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

export function cacheFullTrip(fullTrip: FullTripData): void {
  writeJson(`${TRIP_DETAIL_PREFIX}${fullTrip.trip.id}`, fullTrip);
  const existing = readJson<Trip[]>(TRIPS_INDEX_KEY, []);
  const filtered = existing.filter((t) => t.id !== fullTrip.trip.id);
  writeJson(TRIPS_INDEX_KEY, [fullTrip.trip, ...filtered]);
}

export function removeCachedTrip(tripId: string): void {
  try {
    window.localStorage.removeItem(`${TRIP_DETAIL_PREFIX}${tripId}`);
  } catch {
    // ignore
  }
  const existing = readJson<Trip[]>(TRIPS_INDEX_KEY, []);
  writeJson(
    TRIPS_INDEX_KEY,
    existing.filter((t) => t.id !== tripId),
  );
}

export async function fetchTripsList(): Promise<Trip[]> {
  try {
    const list = await apiRequest<Trip[]>('/api/trips');
    writeJson(TRIPS_INDEX_KEY, list);
    return list;
  } catch {
    return readJson<Trip[]>(TRIPS_INDEX_KEY, []);
  }
}

export async function fetchFullTrip(tripId: string): Promise<FullTripData> {
  try {
    const data = await apiRequest<FullTripData>(`/api/trips/${encodeURIComponent(tripId)}`);
    cacheFullTrip(data);
    return data;
  } catch (err) {
    const cached = readJson<FullTripData | null>(`${TRIP_DETAIL_PREFIX}${tripId}`, null);
    if (cached) return cached;
    throw err;
  }
}
