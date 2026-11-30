import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Coordinates, Destination, NearbyPlace } from '@shared/types';
import {
  fetchNearbyPlaces,
  geocodeManualLocation,
  GeolocationRequestError,
  getCurrentPositionWithFallback,
  haversineKmClient,
  isGeolocationContextAllowed,
  queryGeolocationPermissionState,
  reverseGeocodeCoordinates,
  watchLivePosition,
  type GeolocationFix,
  type LocationStatus,
} from '@/lib/geolocation';

export interface ActiveLocationState {
  coordinates: Coordinates;
  accuracyMeters: number | null;
  locality?: string;
  city: string;
  state: string;
  displayName: string;
  inIndia: boolean;
  matchedDestination: Destination | null;
  source: 'gps' | 'manual';
  updatedAt: number;
}

interface LocationContextValue {
  location: ActiveLocationState | null;
  status: LocationStatus;
  permissionState: 'granted' | 'denied' | 'prompt' | 'unknown';
  isLocating: boolean;
  isTrackingLive: boolean;
  errorMessage: string | null;
  geocodeWarning: string | null;
  nearbyPlaces: NearbyPlace[];
  nearbyLoading: boolean;
  nearbyError: string | null;
  nearbyRadiusKm: number;
  requestCurrentLocation: () => Promise<ActiveLocationState | null>;
  refreshLocation: () => Promise<ActiveLocationState | null>;
  startLiveTracking: () => void;
  stopLiveTracking: () => void;
  setManualLocation: (query: string) => Promise<ActiveLocationState | null>;
  refreshNearbyPlaces: (radiusKm?: number) => Promise<void>;
  clearLocation: () => void;
  dismissError: () => void;
}

const LocationContext = createContext<LocationContextValue | undefined>(undefined);

const MIN_LIVE_REFRESH_KM = 0.25;
const MIN_LIVE_REFRESH_MS = 20_000;

export function LocationProvider({ children }: { children: ReactNode }) {
  const [location, setLocation] = useState<ActiveLocationState | null>(null);
  const [status, setStatus] = useState<LocationStatus>('idle');
  const [permissionState, setPermissionState] = useState<
    'granted' | 'denied' | 'prompt' | 'unknown'
  >('unknown');
  const [isLocating, setIsLocating] = useState(false);
  const [isTrackingLive, setIsTrackingLive] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [geocodeWarning, setGeocodeWarning] = useState<string | null>(null);

  const [nearbyPlaces, setNearbyPlaces] = useState<NearbyPlace[]>([]);
  const [nearbyLoading, setNearbyLoading] = useState(false);
  const [nearbyError, setNearbyError] = useState<string | null>(null);
  const [nearbyRadiusKm, setNearbyRadiusKm] = useState(8);

  const watchCleanupRef = useRef<(() => void) | null>(null);
  const lastEnrichedRef = useRef<{ coords: Coordinates; timestamp: number } | null>(null);

  // Read-only permission state check (does NOT trigger a browser location prompt)
  useEffect(() => {
    void queryGeolocationPermissionState().then(setPermissionState);
  }, []);

  // Ensure watchPosition is always cleaned up if provider unmounts
  useEffect(() => {
    return () => {
      if (watchCleanupRef.current) {
        watchCleanupRef.current();
        watchCleanupRef.current = null;
      }
    };
  }, []);

  const loadNearbyForCoords = useCallback(async (coords: Coordinates, radiusKm = 8) => {
    setNearbyLoading(true);
    setNearbyError(null);
    setNearbyRadiusKm(radiusKm);
    try {
      const result = await fetchNearbyPlaces(coords, radiusKm);
      setNearbyPlaces(result.places);
    } catch (err) {
      setNearbyError(
        err instanceof Error
          ? err.message
          : 'Could not load nearby attractions and places right now.',
      );
    } finally {
      setNearbyLoading(false);
    }
  }, []);

  const enrichCoords = useCallback(
    async (
      fix: GeolocationFix,
      source: 'gps' | 'manual',
      forceRefresh = true,
      radiusKm = 8,
    ): Promise<ActiveLocationState> => {
      const prevEnriched = lastEnrichedRef.current;
      if (!forceRefresh && prevEnriched) {
        const movedKm = haversineKmClient(prevEnriched.coords, fix.coordinates);
        const elapsedMs = Date.now() - prevEnriched.timestamp;
        if (movedKm < MIN_LIVE_REFRESH_KM || elapsedMs < MIN_LIVE_REFRESH_MS) {
          let existingState: ActiveLocationState | null = null;
          setLocation((prev) => {
            if (!prev) return prev;
            existingState = {
              ...prev,
              coordinates: fix.coordinates,
              accuracyMeters: fix.accuracyMeters,
              updatedAt: fix.timestamp,
            };
            return existingState;
          });
          if (existingState) return existingState;
        }
      }

      lastEnrichedRef.current = { coords: fix.coordinates, timestamp: Date.now() };
      setGeocodeWarning(null);

      // Fetch reverse-geocoding and nearby places in parallel
      const [revOutcome, nearbyOutcome] = await Promise.allSettled([
        reverseGeocodeCoordinates(fix.coordinates),
        (async () => {
          setNearbyLoading(true);
          setNearbyError(null);
          return fetchNearbyPlaces(fix.coordinates, radiusKm);
        })(),
      ]);

      if (nearbyOutcome.status === 'fulfilled') {
        setNearbyPlaces(nearbyOutcome.value.places);
        setNearbyRadiusKm(radiusKm);
      } else {
        setNearbyError(
          nearbyOutcome.reason instanceof Error
            ? nearbyOutcome.reason.message
            : 'Nearby places temporarily unavailable.',
        );
      }
      setNearbyLoading(false);

      if (revOutcome.status === 'fulfilled') {
        const rev = revOutcome.value;
        const resolved: ActiveLocationState = {
          coordinates: fix.coordinates,
          accuracyMeters: fix.accuracyMeters,
          locality: rev.locality,
          city: rev.city,
          state: rev.state,
          displayName: rev.displayName,
          inIndia: rev.inIndia,
          matchedDestination: rev.matchedDestination,
          source,
          updatedAt: fix.timestamp,
        };
        setLocation(resolved);
        return resolved;
      }

      // Reverse-geocode failed, but GPS coordinates are still valid — keep GPS active on map!
      const fallbackWarning =
        revOutcome.reason instanceof Error
          ? revOutcome.reason.message
          : 'Address lookup is temporarily unavailable; displaying your live GPS coordinates on the map.';
      setGeocodeWarning(fallbackWarning);
      const inIndiaApprox =
        fix.coordinates.lat >= 6 &&
        fix.coordinates.lat <= 37.5 &&
        fix.coordinates.lng >= 68 &&
        fix.coordinates.lng <= 97.5;

      const coordsOnly: ActiveLocationState = {
        coordinates: fix.coordinates,
        accuracyMeters: fix.accuracyMeters,
        city: 'GPS Coordinates',
        state: inIndiaApprox ? 'India' : '',
        displayName: `${fix.coordinates.lat.toFixed(4)}, ${fix.coordinates.lng.toFixed(4)}`,
        inIndia: inIndiaApprox,
        matchedDestination: null,
        source,
        updatedAt: fix.timestamp,
      };
      setLocation(coordsOnly);
      return coordsOnly;
    },
    [],
  );

  const stopLiveTracking = useCallback(() => {
    if (watchCleanupRef.current) {
      watchCleanupRef.current();
      watchCleanupRef.current = null;
    }
    setIsTrackingLive(false);
  }, []);

  const requestCurrentLocation = useCallback(async (): Promise<ActiveLocationState | null> => {
    setIsLocating(true);
    setStatus('requesting');
    setErrorMessage(null);
    setGeocodeWarning(null);
    try {
      const fix = await getCurrentPositionWithFallback();
      setStatus('granted');
      setPermissionState('granted');
      return await enrichCoords(fix, 'gps', true, nearbyRadiusKm);
    } catch (err) {
      const mapped =
        err instanceof GeolocationRequestError
          ? err
          : new GeolocationRequestError(
              err instanceof Error ? err.message : 'Unable to fetch your current location.',
              'error',
            );
      setStatus(mapped.status);
      if (mapped.status === 'denied') {
        setPermissionState('denied');
      }
      setErrorMessage(mapped.message);
      return null;
    } finally {
      setIsLocating(false);
    }
  }, [enrichCoords, nearbyRadiusKm]);

  const refreshLocation = useCallback(async () => {
    if (location?.source === 'manual' && !isTrackingLive) {
      await loadNearbyForCoords(location.coordinates, nearbyRadiusKm);
      return location;
    }
    return requestCurrentLocation();
  }, [isTrackingLive, loadNearbyForCoords, location, nearbyRadiusKm, requestCurrentLocation]);

  const startLiveTracking = useCallback(() => {
    const check = isGeolocationContextAllowed();
    if (!check.supported || !check.secureContext) {
      setStatus(check.status || 'unsupported');
      setErrorMessage(check.reason || 'Live tracking is unavailable in this browser.');
      return;
    }

    if (watchCleanupRef.current) {
      watchCleanupRef.current();
      watchCleanupRef.current = null;
    }

    setErrorMessage(null);
    setIsLocating(true);
    setIsTrackingLive(true);
    setStatus('requesting');

    watchCleanupRef.current = watchLivePosition(
      (fix) => {
        setIsLocating(false);
        setStatus('granted');
        setPermissionState('granted');
        const shouldForce = !lastEnrichedRef.current;
        void enrichCoords(fix, 'gps', shouldForce, nearbyRadiusKm);
      },
      (geoErr) => {
        setIsLocating(false);
        setStatus(geoErr.status);
        setErrorMessage(geoErr.message);
        if (geoErr.status === 'denied') {
          setPermissionState('denied');
          stopLiveTracking();
        }
      },
    );
  }, [enrichCoords, nearbyRadiusKm, stopLiveTracking]);

  const setManualLocation = useCallback(
    async (rawQuery: string): Promise<ActiveLocationState | null> => {
      const query = rawQuery.trim();
      if (query.length < 2) {
        setErrorMessage('Enter at least 2 characters for a city, area, or landmark.');
        return null;
      }

      stopLiveTracking();
      setIsLocating(true);
      setErrorMessage(null);
      setGeocodeWarning(null);
      try {
        const geo = await geocodeManualLocation(query);
        const fix: GeolocationFix = {
          coordinates: geo.coordinates,
          accuracyMeters: null,
          timestamp: Date.now(),
        };
        lastEnrichedRef.current = { coords: geo.coordinates, timestamp: Date.now() };
        const inIndiaApprox =
          geo.coordinates.lat >= 6 &&
          geo.coordinates.lat <= 37.5 &&
          geo.coordinates.lng >= 68 &&
          geo.coordinates.lng <= 97.5;

        const manualState: ActiveLocationState = {
          coordinates: geo.coordinates,
          accuracyMeters: null,
          city: geo.placeName,
          state: geo.state,
          displayName: geo.displayName,
          inIndia: inIndiaApprox,
          matchedDestination: null,
          source: 'manual',
          updatedAt: Date.now(),
        };
        setLocation(manualState);
        setStatus('granted');
        await loadNearbyForCoords(fix.coordinates, nearbyRadiusKm);
        return manualState;
      } catch (err) {
        setStatus('error');
        setErrorMessage(
          err instanceof Error
            ? err.message
            : `Could not locate "${query}". Try a city and state name like "Pune, Maharashtra".`,
        );
        return null;
      } finally {
        setIsLocating(false);
      }
    },
    [loadNearbyForCoords, nearbyRadiusKm, stopLiveTracking],
  );

  const refreshNearbyPlaces = useCallback(
    async (radiusKm = nearbyRadiusKm) => {
      if (!location) return;
      await loadNearbyForCoords(location.coordinates, radiusKm);
    },
    [loadNearbyForCoords, location, nearbyRadiusKm],
  );

  const clearLocation = useCallback(() => {
    stopLiveTracking();
    lastEnrichedRef.current = null;
    setLocation(null);
    setNearbyPlaces([]);
    setNearbyError(null);
    setErrorMessage(null);
    setGeocodeWarning(null);
    setStatus('idle');
  }, [stopLiveTracking]);

  const dismissError = useCallback(() => {
    setErrorMessage(null);
    setGeocodeWarning(null);
  }, []);

  return (
    <LocationContext.Provider
      value={{
        location,
        status,
        permissionState,
        isLocating,
        isTrackingLive,
        errorMessage,
        geocodeWarning,
        nearbyPlaces,
        nearbyLoading,
        nearbyError,
        nearbyRadiusKm,
        requestCurrentLocation,
        refreshLocation,
        startLiveTracking,
        stopLiveTracking,
        setManualLocation,
        refreshNearbyPlaces,
        clearLocation,
        dismissError,
      }}
    >
      {children}
    </LocationContext.Provider>
  );
}

export function useLocation(): LocationContextValue {
  const ctx = useContext(LocationContext);
  if (!ctx) {
    throw new Error('useLocation must be used within LocationProvider');
  }
  return ctx;
}
