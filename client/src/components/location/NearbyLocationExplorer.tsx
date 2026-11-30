import {
  Clock,
  Compass,
  ExternalLink,
  Hotel,
  Loader2,
  MapPin,
  Navigation,
  RefreshCw,
  Sparkles,
  Train,
  Utensils,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { NearbyCategory, NearbyPlace } from '@shared/types';
import { LocationAccessPanel } from '@/components/location/LocationAccessPanel';
import {
  buildGoogleMapsDirectionsLink,
  TripRouteMap,
  type MapStopMarker,
} from '@/components/map/TripRouteMap';
import { Button } from '@/components/ui/Button';
import { useLocation } from '@/context/LocationContext';

type NearbyCategoryFilter = 'all' | NearbyCategory;
type TimeBudgetFilter = 'any' | 'quick' | 'half-day' | 'full-day';
type InterestFilter = 'all' | 'heritage' | 'nature' | 'food' | 'spiritual' | 'photography';

const CATEGORY_TABS: { id: NearbyCategoryFilter; label: string; icon: typeof Compass }[] = [
  { id: 'all', label: 'All Nearby', icon: Compass },
  { id: 'attraction', label: 'Attractions', icon: MapPin },
  { id: 'restaurant', label: 'Restaurants', icon: Utensils },
  { id: 'hotel', label: 'Hotels & Stays', icon: Hotel },
  { id: 'transport', label: 'Transport', icon: Train },
];

const TIME_OPTIONS: { id: TimeBudgetFilter; label: string; maxMinutes: number }[] = [
  { id: 'any', label: 'Any Time', maxMinutes: 9999 },
  { id: 'quick', label: '1–2 Hours', maxMinutes: 120 },
  { id: 'half-day', label: 'Half Day (3–4h)', maxMinutes: 240 },
  { id: 'full-day', label: 'Full Day (6h+)', maxMinutes: 600 },
];

const INTEREST_OPTIONS: { id: InterestFilter; label: string }[] = [
  { id: 'all', label: 'All Styles' },
  { id: 'heritage', label: 'Heritage & Culture' },
  { id: 'nature', label: 'Nature & Parks' },
  { id: 'food', label: 'Food & Cafés' },
  { id: 'spiritual', label: 'Spiritual' },
  { id: 'photography', label: 'Photography' },
];

function scoreAndFilterNearby(
  places: NearbyPlace[],
  categoryFilter: NearbyCategoryFilter,
  timeFilter: TimeBudgetFilter,
  interestFilter: InterestFilter,
): NearbyPlace[] {
  const maxTimeMin = TIME_OPTIONS.find((t) => t.id === timeFilter)?.maxMinutes ?? 9999;

  return places
    .filter((place) => {
      if (categoryFilter !== 'all' && place.category !== categoryFilter) {
        return false;
      }
      const totalRequiredMin = place.estimatedTimeMinutes + place.estimatedTravelMin * 2;
      if (timeFilter !== 'any' && totalRequiredMin > maxTimeMin) {
        return false;
      }
      if (interestFilter !== 'all') {
        const text = `${place.subcategory} ${place.description} ${place.matchingTags.join(' ')}`.toLowerCase();
        if (interestFilter === 'heritage' && !/(heritage|culture|museum|historic|fort|palace|monument)/.test(text)) {
          return false;
        }
        if (interestFilter === 'nature' && !/(nature|park|garden|viewpoint|lake|hill|beach|falls)/.test(text)) {
          return false;
        }
        if (interestFilter === 'food' && place.category !== 'restaurant' && !/(food|cafe|market|bazaar)/.test(text)) {
          return false;
        }
        if (interestFilter === 'spiritual' && !/(spiritual|temple|mandir|church|mosque|gurudwara|ghat|shrine)/.test(text)) {
          return false;
        }
        if (interestFilter === 'photography' && place.category !== 'attraction') {
          return false;
        }
      }
      return true;
    })
    .sort((a, b) => a.distanceKm - b.distanceKm);
}

export function NearbyLocationExplorer() {
  const {
    location,
    isTrackingLive,
    nearbyPlaces,
    nearbyLoading,
    nearbyError,
    nearbyRadiusKm,
    stopLiveTracking,
    refreshNearbyPlaces,
  } = useLocation();

  const [categoryFilter, setCategoryFilter] = useState<NearbyCategoryFilter>('all');
  const [timeFilter, setTimeFilter] = useState<TimeBudgetFilter>('any');
  const [interestFilter, setInterestFilter] = useState<InterestFilter>('all');
  const [selectedMarkerId, setSelectedMarkerId] = useState<string | null>(null);

  // Stop live GPS watch automatically when leaving this Explorer tracking session
  useEffect(() => {
    return () => {
      stopLiveTracking();
    };
  }, [stopLiveTracking]);

  const filteredPlaces = useMemo(
    () => scoreAndFilterNearby(nearbyPlaces, categoryFilter, timeFilter, interestFilter),
    [nearbyPlaces, categoryFilter, timeFilter, interestFilter],
  );

  const mapMarkers: MapStopMarker[] = useMemo(
    () =>
      filteredPlaces.map((p, idx) => ({
        id: p.id,
        label: p.name,
        subtitle: `${p.subcategory} · ${p.distanceKm} km away`,
        coordinates: p.coordinates,
        orderNumber: idx + 1,
        kind: p.category,
        imageUrl: p.imageUrl ?? null,
        description: p.description,
        locationLabel: p.location,
        category: p.subcategory,
        estimatedTimeMinutes: p.estimatedTimeMinutes,
        distanceFromUserKm: p.distanceKm,
        coordinatesVerified: true,
      })),
    [filteredPlaces],
  );

  const categoryCounts = useMemo(
    () => ({
      all: nearbyPlaces.length,
      attraction: nearbyPlaces.filter((p) => p.category === 'attraction').length,
      restaurant: nearbyPlaces.filter((p) => p.category === 'restaurant').length,
      hotel: nearbyPlaces.filter((p) => p.category === 'hotel').length,
      transport: nearbyPlaces.filter((p) => p.category === 'transport').length,
    }),
    [nearbyPlaces],
  );

  return (
    <div className="space-y-4">
      <LocationAccessPanel
        variant="full"
        title="Live Location & Nearby Explorer"
        subtitle="Share your device GPS location or enter any city to discover nearby attractions, restaurants, hotels, transport points, and distances on the interactive map."
      />

      {location && (
        <div className="bg-white rounded-2xl border border-sand-border p-4 sm:p-5 shadow-card space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-pine">
                Nearby Places Around {location.locality || location.city}
              </h2>
              <p className="text-xs text-slate">
                Showing verified attractions, restaurants, hotels, and transit hubs within {nearbyRadiusKm} km
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Search radius"
                value={nearbyRadiusKm}
                onChange={(e) => void refreshNearbyPlaces(Number(e.target.value))}
                className="px-3 py-1.5 rounded-xl border border-sand-border bg-sand-soft text-xs font-semibold text-ink outline-none focus:border-pine"
              >
                <option value={5}>Within 5 km</option>
                <option value={8}>Within 8 km</option>
                <option value={15}>Within 15 km</option>
              </select>

              <Link to="/plan">
                <Button variant="orange" size="sm">
                  <Sparkles className="w-3.5 h-3.5" />
                  Plan Trip From Here
                </Button>
              </Link>
            </div>
          </div>

          {/* Category + Style + Available Time filters */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              {CATEGORY_TABS.map((tab) => {
                const Icon = tab.icon;
                const active = categoryFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setCategoryFilter(tab.id);
                      setSelectedMarkerId(null);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap border transition-colors ${
                      active
                        ? 'bg-pine text-white border-pine'
                        : 'bg-sand-soft text-ink border-sand-border hover:border-pine/30'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {tab.label} ({categoryCounts[tab.id]})
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-slate flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-orange-brand" />
                Available time:
              </span>
              <select
                aria-label="Filter nearby by available time"
                value={timeFilter}
                onChange={(e) => setTimeFilter(e.target.value as TimeBudgetFilter)}
                className="px-2.5 py-1.5 rounded-lg border border-sand-border bg-sand-soft text-xs font-semibold text-ink outline-none focus:border-pine"
              >
                {TIME_OPTIONS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>

              <span className="font-semibold text-slate ml-1">Interest:</span>
              <select
                aria-label="Filter nearby by travel style or interest"
                value={interestFilter}
                onChange={(e) => setInterestFilter(e.target.value as InterestFilter)}
                className="px-2.5 py-1.5 rounded-lg border border-sand-border bg-sand-soft text-xs font-semibold text-ink outline-none focus:border-pine"
              >
                {INTEREST_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid lg:grid-cols-5 gap-5 items-start">
            <div className="lg:col-span-3">
              <TripRouteMap
                center={location.coordinates}
                markers={mapMarkers}
                markerPalette="nearby"
                drawRouteLine={false}
                heightClassName="h-80 sm:h-[400px]"
                userLocation={{
                  coordinates: location.coordinates,
                  accuracyMeters: location.accuracyMeters,
                  label: [location.locality, location.city].filter(Boolean).join(', '),
                  isTrackingLive,
                }}
                selectedMarkerId={selectedMarkerId}
                onSelectMarker={(m) => setSelectedMarkerId(m ? m.id : null)}
              />
            </div>

            <div className="lg:col-span-2 space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
              {nearbyLoading ? (
                <div className="py-12 text-center text-slate flex flex-col items-center gap-2">
                  <Loader2 className="w-6 h-6 animate-spin text-orange-brand" />
                  <p className="text-xs font-medium">Finding nearby attractions, food, stays & transit…</p>
                </div>
              ) : nearbyError ? (
                <div className="p-4 rounded-xl bg-error-soft border border-error/25 text-xs text-error space-y-2">
                  <p>{nearbyError}</p>
                  <button
                    type="button"
                    onClick={() => void refreshNearbyPlaces()}
                    className="inline-flex items-center gap-1 font-semibold underline"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Retry nearby search
                  </button>
                </div>
              ) : filteredPlaces.length === 0 ? (
                <div className="p-6 rounded-xl bg-sand-soft border border-sand-border text-center space-y-2">
                  <Compass className="w-6 h-6 text-mist mx-auto" />
                  <p className="text-xs font-semibold text-ink">
                    No nearby spots matched this category/time filter.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setCategoryFilter('all');
                      setTimeFilter('any');
                      setInterestFilter('all');
                    }}
                    className="text-xs font-semibold text-orange-brand underline"
                  >
                    Reset nearby filters
                  </button>
                </div>
              ) : (
                filteredPlaces.map((place, idx) => {
                  const selected = selectedMarkerId === place.id;
                  return (
                    <div
                      key={place.id}
                      className={`p-3 rounded-xl border transition-all ${
                        selected
                          ? 'border-orange-brand bg-orange-soft/50'
                          : 'border-sand-border bg-sand-soft/50 hover:border-pine/30'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedMarkerId((prev) => (prev === place.id ? null : place.id))
                          }
                          className="text-left flex-1 min-w-0"
                        >
                          <div className="flex items-center gap-1.5 text-[11px]">
                            <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-pine text-white font-bold tabular-nums shrink-0">
                              {idx + 1}
                            </span>
                            <span className="font-bold uppercase tracking-wider text-orange-dark truncate">
                              {place.subcategory}
                            </span>
                          </div>
                          <p className="font-semibold text-sm text-pine mt-1 truncate">
                            {place.name}
                          </p>
                          <p className="text-xs text-slate mt-0.5 line-clamp-2">
                            {place.description}
                          </p>
                        </button>

                        <span className="text-xs font-bold text-pine tabular-nums shrink-0">
                          {place.distanceKm} km
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 mt-2 pt-2 border-t border-sand-border/70 text-[11px] text-slate">
                        <span className="tabular-nums">
                          ~{place.estimatedTravelMin} min away · Visit ~{place.estimatedTimeMinutes} min
                        </span>
                        <a
                          href={buildGoogleMapsDirectionsLink(place.coordinates)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-orange-dark hover:text-pine shrink-0"
                        >
                          <Navigation className="w-3 h-3" />
                          Directions
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
