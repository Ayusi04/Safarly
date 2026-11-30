import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Clock,
  ExternalLink,
  LocateFixed,
  MapPin,
  Maximize2,
  Minus,
  Navigation,
  Plus,
  Route,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Coordinates, NearbyCategory } from '@shared/types';
import { DestinationImage } from '@/components/ui/DestinationImage';
import { haversineKmClient } from '@/lib/geolocation';

export interface MapStopMarker {
  id: string;
  label: string;
  subtitle?: string;
  coordinates: Coordinates;
  orderNumber?: number;
  isActive?: boolean;
  kind?: NearbyCategory;
  imageUrl?: string | null;
  description?: string;
  locationLabel?: string;
  category?: string;
  estimatedTimeMinutes?: number;
  distanceFromPrevKm?: number;
  travelTimeFromPrevMin?: number;
  distanceFromUserKm?: number;
  costLabel?: string;
  coordinatesVerified?: boolean;
}

export interface MapUserLocation {
  coordinates: Coordinates;
  accuracyMeters?: number | null;
  label?: string;
  isTrackingLive?: boolean;
}

interface TripRouteMapProps {
  center: Coordinates;
  markers: MapStopMarker[];
  userLocation?: MapUserLocation | null;
  heightClassName?: string;
  drawRouteLine?: boolean;
  markerPalette?: 'itinerary' | 'nearby';
  selectedMarkerId?: string | null;
  onSelectMarker?: (marker: MapStopMarker | null) => void;
}

export function buildGoogleMapsLink(coords: Coordinates, label?: string): string {
  const query = label ? `${coords.lat},${coords.lng} (${label})` : `${coords.lat},${coords.lng}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export function buildGoogleMapsDirectionsLink(coords: Coordinates): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${coords.lat},${coords.lng}`;
}

function formatDurationMinutes(minutes?: number): string {
  if (!minutes || minutes <= 0) return 'Flexible';
  if (minutes < 60) return `${minutes} min`;
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
}

function getMarkerColors(
  marker: MapStopMarker,
  isSelected: boolean,
  palette: 'itinerary' | 'nearby',
): { bg: string; text: string } {
  if (isSelected) return { bg: '#D87543', text: '#ffffff' };
  if (palette === 'nearby' && marker.kind) {
    if (marker.kind === 'restaurant') return { bg: '#C2592B', text: '#ffffff' };
    if (marker.kind === 'hotel') return { bg: '#B45309', text: '#ffffff' };
    if (marker.kind === 'transport') return { bg: '#0F766E', text: '#ffffff' };
    return { bg: '#173B32', text: '#ffffff' };
  }
  if (marker.isActive) return { bg: '#E6B85C', text: '#173B32' };
  return { bg: '#173B32', text: '#ffffff' };
}

export function TripRouteMap({
  center,
  markers,
  userLocation = null,
  heightClassName = 'h-72 sm:h-80',
  drawRouteLine = true,
  markerPalette = 'itinerary',
  selectedMarkerId,
  onSelectMarker,
}: TripRouteMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const placesLayerRef = useRef<L.LayerGroup | null>(null);
  const userLayerRef = useRef<L.LayerGroup | null>(null);
  const leafletMarkersRef = useRef<Map<string, L.Marker>>(new Map());
  const hasFittedUserOnceRef = useRef(false);
  const [internalSelectedId, setInternalSelectedId] = useState<string | null>(null);
  const [hasTileError, setHasTileError] = useState(false);

  const activeSelectedId =
    selectedMarkerId !== undefined ? selectedMarkerId : internalSelectedId;

  const validMarkers = useMemo(
    () =>
      markers.filter(
        (m) => Number.isFinite(m.coordinates.lat) && Number.isFinite(m.coordinates.lng),
      ),
    [markers],
  );

  const selectedMarker = useMemo(
    () => validMarkers.find((m) => m.id === activeSelectedId) ?? null,
    [validMarkers, activeSelectedId],
  );

  const selectMarker = useCallback(
    (marker: MapStopMarker | null) => {
      if (selectedMarkerId === undefined) {
        setInternalSelectedId(marker ? marker.id : null);
      }
      onSelectMarker?.(marker);
    },
    [onSelectMarker, selectedMarkerId],
  );

  const fitAllPins = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;

    const points: [number, number][] = validMarkers.map((m) => [
      m.coordinates.lat,
      m.coordinates.lng,
    ]);
    if (
      userLocation &&
      Number.isFinite(userLocation.coordinates.lat) &&
      Number.isFinite(userLocation.coordinates.lng)
    ) {
      points.push([userLocation.coordinates.lat, userLocation.coordinates.lng]);
    }

    if (points.length === 1) {
      map.setView(points[0], 14);
    } else if (points.length > 1) {
      const bounds = L.latLngBounds(points);
      map.fitBounds(bounds, { padding: [38, 38], maxZoom: 15 });
    } else {
      map.setView([center.lat, center.lng], 12);
    }
  }, [center.lat, center.lng, userLocation, validMarkers]);

  const recenterOnUser = useCallback(() => {
    const map = mapRef.current;
    if (!map || !userLocation) return;
    map.setView(
      [userLocation.coordinates.lat, userLocation.coordinates.lng],
      Math.max(map.getZoom(), 15),
      { animate: true },
    );
  }, [userLocation]);

  // Initialize Leaflet map and dedicated layer groups once
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [center.lat, center.lng],
      zoom: 12,
      scrollWheelZoom: false,
      zoomControl: false,
    });

    const maptilerApiKey = import.meta.env.VITE_MAPTILER_API_KEY || '';
    const tileUrl = maptilerApiKey
      ? `https://api.maptiler.com/maps/streets-v2/{z}/{x}/{y}.png?key=${maptilerApiKey}`
      : 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png';

    const attribution = maptilerApiKey
      ? '&copy; <a href="https://www.maptiler.com/copyright/" target="_blank">MapTiler</a> &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap contributors</a>'
      : '&copy; <a href="https://carto.com/attributions">CARTO</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>';

    const tileLayer = L.tileLayer(tileUrl, {
      attribution,
      maxZoom: 19,
      subdomains: 'abcd',
    });

    tileLayer.on('tileerror', () => {
      setHasTileError(true);
    });

    tileLayer.addTo(map);

    placesLayerRef.current = L.layerGroup().addTo(map);
    userLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      placesLayerRef.current = null;
      userLayerRef.current = null;
    };
  }, []);

  // Render place markers & route polyline when markers/selection change
  useEffect(() => {
    const map = mapRef.current;
    const layer = placesLayerRef.current;
    if (!map || !layer) return;

    leafletMarkersRef.current.clear();
    layer.clearLayers();

    if (validMarkers.length > 0) {
      const latLngs: [number, number][] = [];

      validMarkers.forEach((m, idx) => {
        const pos: [number, number] = [m.coordinates.lat, m.coordinates.lng];
        latLngs.push(pos);

        const badgeNum = m.orderNumber ?? idx + 1;
        const isSelected = m.id === activeSelectedId;
        const { bg, text } = getMarkerColors(m, isSelected, markerPalette);
        const scale = isSelected ? 'transform:scale(1.18);' : '';

        const icon = L.divIcon({
          className: 'safarly-map-pin',
          html: `<div style="width:30px;height:30px;border-radius:9999px;background:${bg};color:${text};border:2.5px solid #ffffff;box-shadow:0 3px 10px rgba(0,0,0,0.34);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:12px;cursor:pointer;transition:transform 0.15s ease;${scale}">${badgeNum}</div>`,
          iconSize: [30, 30],
          iconAnchor: [15, 15],
        });

        const marker = L.marker(pos, { icon }).addTo(layer);
        marker.on('click', () => {
          selectMarker(m);
        });
        marker.bindTooltip(`${badgeNum}. ${m.label}`, {
          direction: 'top',
          offset: [0, -14],
        });
        leafletMarkersRef.current.set(m.id, marker);
      });

      if (drawRouteLine && latLngs.length > 1) {
        L.polyline(latLngs, {
          color: '#D87543',
          weight: 3,
          opacity: 0.78,
          dashArray: '6 6',
        }).addTo(layer);
      }

      if (!activeSelectedId) {
        fitAllPins();
      }
    } else if (!userLocation) {
      map.setView([center.lat, center.lng], 12);
    }
  }, [
    activeSelectedId,
    center.lat,
    center.lng,
    drawRouteLine,
    fitAllPins,
    markerPalette,
    selectMarker,
    userLocation,
    validMarkers,
  ]);

  // Render distinct blue user location marker & accuracy circle cleanly without wiping place pins
  useEffect(() => {
    const map = mapRef.current;
    const userLayer = userLayerRef.current;
    if (!map || !userLayer) return;

    userLayer.clearLayers();
    if (!userLocation) {
      hasFittedUserOnceRef.current = false;
      return;
    }

    const { lat, lng } = userLocation.coordinates;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

    if (userLocation.accuracyMeters && userLocation.accuracyMeters > 0 && userLocation.accuracyMeters <= 3000) {
      L.circle([lat, lng], {
        radius: userLocation.accuracyMeters,
        color: '#2563EB',
        weight: 1,
        opacity: 0.45,
        fillColor: '#3B82F6',
        fillOpacity: 0.12,
        interactive: false,
      }).addTo(userLayer);
    }

    const pulseStyle = userLocation.isTrackingLive
      ? 'box-shadow:0 0 0 8px rgba(37,99,235,0.28),0 2px 8px rgba(0,0,0,0.35);'
      : 'box-shadow:0 0 0 5px rgba(37,99,235,0.22),0 2px 8px rgba(0,0,0,0.35);';

    const userIcon = L.divIcon({
      className: 'safarly-user-gps-pin',
      html: `<div style="width:18px;height:18px;border-radius:9999px;background:#2563EB;border:3px solid #ffffff;${pulseStyle}"></div>`,
      iconSize: [18, 18],
      iconAnchor: [9, 9],
    });

    const userMarker = L.marker([lat, lng], {
      icon: userIcon,
      zIndexOffset: 1000,
    }).addTo(userLayer);

    const tooltipTitle = userLocation.label
      ? `You are here · ${userLocation.label}`
      : 'Your Current Location';
    userMarker.bindTooltip(tooltipTitle, {
      direction: 'top',
      offset: [0, -10],
    });
    userMarker.bindPopup(
      `<div style="font-family:sans-serif;font-size:12px;line-height:1.4;">
        <strong style="color:#1D4ED8;">${userLocation.isTrackingLive ? 'Live Location Active' : 'Your Location'}</strong><br/>
        <span>${userLocation.label || `${lat.toFixed(4)}, ${lng.toFixed(4)}`}</span>
        ${userLocation.accuracyMeters ? `<br/><span style="color:#64748B;">Accuracy: ±${userLocation.accuracyMeters} m</span>` : ''}
      </div>`,
    );

    if (!hasFittedUserOnceRef.current && validMarkers.length === 0) {
      map.setView([lat, lng], 14, { animate: true });
      hasFittedUserOnceRef.current = true;
    }
  }, [userLocation, validMarkers.length]);

  // Pan smoothly to newly selected marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedMarker) return;
    map.setView(
      [selectedMarker.coordinates.lat, selectedMarker.coordinates.lng],
      Math.max(map.getZoom(), 14),
      { animate: true },
    );
  }, [selectedMarker]);

  const distanceFromUserKm = useMemo(() => {
    if (!selectedMarker) return null;
    if (typeof selectedMarker.distanceFromUserKm === 'number') {
      return selectedMarker.distanceFromUserKm;
    }
    if (!userLocation) return null;
    return haversineKmClient(userLocation.coordinates, selectedMarker.coordinates);
  }, [selectedMarker, userLocation]);

  return (
    <div className="rounded-2xl overflow-hidden border border-sand-border bg-white shadow-card">
      <div className="relative">
        <div ref={containerRef} className={`w-full ${heightClassName} z-0`} />

        {hasTileError && (
          <div className="absolute bottom-3 left-3 right-3 z-20 bg-amber-50 border border-amber-300 text-amber-900 px-3 py-2 rounded-xl text-xs flex items-center justify-between gap-2 shadow-card">
            <span>Map tiles loading warning (403/policy). Using CARTO Voyager fallback tiles.</span>
            <button
              type="button"
              onClick={() => {
                setHasTileError(false);
                window.location.reload();
              }}
              className="font-semibold text-pine underline hover:text-orange-brand"
            >
              Retry
            </button>
          </div>
        )}

        {/* Explicit Zoom, Recenter & Fit Controls */}
        <div className="absolute top-3 right-3 z-10 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => mapRef.current?.zoomIn()}
            aria-label="Zoom in map"
            title="Zoom in"
            className="w-8 h-8 rounded-lg bg-white/95 border border-sand-border shadow-card flex items-center justify-center text-pine hover:bg-sand-soft transition-colors"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => mapRef.current?.zoomOut()}
            aria-label="Zoom out map"
            title="Zoom out"
            className="w-8 h-8 rounded-lg bg-white/95 border border-sand-border shadow-card flex items-center justify-center text-pine hover:bg-sand-soft transition-colors"
          >
            <Minus className="w-4 h-4" />
          </button>
          {userLocation && (
            <button
              type="button"
              onClick={recenterOnUser}
              aria-label="Recenter map on my location"
              title="Recenter on my location"
              className="w-8 h-8 rounded-lg bg-white/95 border border-blue-200 shadow-card flex items-center justify-center text-blue-600 hover:bg-blue-50 transition-colors"
            >
              <LocateFixed className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              selectMarker(null);
              fitAllPins();
            }}
            aria-label="Fit all pins on map"
            title="Fit all pins"
            className="w-8 h-8 rounded-lg bg-white/95 border border-sand-border shadow-card flex items-center justify-center text-pine hover:bg-sand-soft transition-colors"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Live Indicator Overlay */}
        {userLocation?.isTrackingLive && (
          <div className="absolute top-3 left-3 z-10 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-600 text-white text-[11px] font-semibold shadow-card">
            <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
            Live Location Active
          </div>
        )}
      </div>

      {/* Selected Attraction Information Card */}
      {selectedMarker && (
        <div className="p-4 bg-sand-soft border-t border-sand-border space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 flex-1 min-w-0">
              {selectedMarker.imageUrl && (
                <div className="w-20 h-20 rounded-xl overflow-hidden bg-pine-50 shrink-0 border border-sand-border">
                  <DestinationImage
                    src={selectedMarker.imageUrl}
                    alt={selectedMarker.label}
                    className="w-full h-full object-cover"
                    loading="eager"
                  />
                </div>
              )}

              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-md bg-orange-brand text-white text-[11px] font-bold tabular-nums">
                    Pin #{selectedMarker.orderNumber ?? 1}
                  </span>
                  {selectedMarker.category && (
                    <span className="text-[11px] font-bold uppercase tracking-wider text-pine">
                      {selectedMarker.category}
                    </span>
                  )}
                  {selectedMarker.costLabel && (
                    <span className="text-[11px] font-semibold text-orange-dark tabular-nums">
                      · {selectedMarker.costLabel}
                    </span>
                  )}
                </div>

                <h4 className="font-display text-lg font-bold text-pine leading-snug">
                  {selectedMarker.label}
                </h4>

                {selectedMarker.description && (
                  <p className="text-xs sm:text-sm text-slate leading-relaxed">
                    {selectedMarker.description}
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => selectMarker(null)}
              aria-label="Close attraction details"
              className="p-1.5 rounded-lg text-slate hover:text-ink hover:bg-white transition-colors shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-sand-border/80 text-xs">
            <div className="flex items-start gap-1.5 text-ink">
              <MapPin className="w-3.5 h-3.5 text-orange-brand shrink-0 mt-0.5" />
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate">
                  Location
                </p>
                <p className="font-medium">
                  {selectedMarker.locationLabel ||
                    `${selectedMarker.coordinates.lat.toFixed(4)}, ${selectedMarker.coordinates.lng.toFixed(4)}`}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-1.5 text-ink">
              <Clock className="w-3.5 h-3.5 text-pine shrink-0 mt-0.5" />
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate">
                  Est. Visiting Time
                </p>
                <p className="font-medium tabular-nums">
                  {formatDurationMinutes(selectedMarker.estimatedTimeMinutes)}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-1.5 text-ink">
              <Route className="w-3.5 h-3.5 text-orange-brand shrink-0 mt-0.5" />
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate">
                  {distanceFromUserKm !== null ? 'Distance From You' : 'From Previous Stop'}
                </p>
                <p className="font-medium tabular-nums">
                  {distanceFromUserKm !== null
                    ? `${distanceFromUserKm} km away`
                    : selectedMarker.distanceFromPrevKm && selectedMarker.distanceFromPrevKm > 0
                      ? `${selectedMarker.distanceFromPrevKm} km${selectedMarker.travelTimeFromPrevMin ? ` (~${selectedMarker.travelTimeFromPrevMin} min)` : ''}`
                      : 'Starting stop / hub'}
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
            <span className="text-[11px] text-slate">
              {selectedMarker.coordinatesVerified === false
                ? 'Approximate area pin'
                : `Verified coordinates: ${selectedMarker.coordinates.lat.toFixed(4)}, ${selectedMarker.coordinates.lng.toFixed(4)}`}
            </span>
            <a
              href={buildGoogleMapsDirectionsLink(selectedMarker.coordinates)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-semibold text-orange-dark hover:text-pine transition-colors"
            >
              <Navigation className="w-3.5 h-3.5" />
              Directions in Google Maps
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      )}

      {/* Footer status bar */}
      <div className="px-4 py-2.5 bg-sand-soft border-t border-sand-border flex flex-wrap items-center justify-between gap-2 text-xs text-slate">
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-orange-brand" />
            {validMarkers.length} verified pin{validMarkers.length === 1 ? '' : 's'} · Click any marker for details
          </span>
          {userLocation && (
            <span className="inline-flex items-center gap-1.5 text-blue-700 font-semibold">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-600 border border-white inline-block" />
              You
            </span>
          )}
        </div>
        <a
          href={buildGoogleMapsLink(userLocation ? userLocation.coordinates : center)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-semibold text-pine hover:text-orange-brand transition-colors"
        >
          Open area in Google Maps
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>
    </div>
  );
}
