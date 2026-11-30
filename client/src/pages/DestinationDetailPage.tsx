import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  CloudSun,
  Heart,
  IndianRupee,
  Info,
  Loader2,
  LocateFixed,
  MapPin,
  Sparkles,
  Utensils,
  Wind,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { Destination } from '@shared/types';
import { TripRouteMap, type MapStopMarker } from '@/components/map/TripRouteMap';
import { Button } from '@/components/ui/Button';
import { DestinationImage } from '@/components/ui/DestinationImage';
import { useLocation } from '@/context/LocationContext';
import { useProfile } from '@/context/ProfileContext';
import { useToast } from '@/context/ToastContext';
import { apiRequest } from '@/lib/api';
import { haversineKmClient } from '@/lib/geolocation';

type AttractionFilter = 'all' | 'sightseeing' | 'food';

function isFoodCategory(category: string): boolean {
  return /(restaurant|cafe|café|food|dhaba|bakery|sweet|eatery|dining)/i.test(category);
}

export function DestinationDetailPage() {
  const { id = '' } = useParams<{ id: string }>();
  const { savedDestinationIds, toggleSavedDestination } = useProfile();
  const {
    location: userLocation,
    isTrackingLive,
    isLocating,
    requestCurrentLocation,
  } = useLocation();
  const { showToast } = useToast();

  const [destination, setDestination] = useState<Destination | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attrFilter, setAttrFilter] = useState<AttractionFilter>('all');
  const [selectedMarkerId, setSelectedMarkerId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setSelectedMarkerId(null);
    setAttrFilter('all');
    apiRequest<Destination>(`/api/destinations/${encodeURIComponent(id)}`)
      .then((data) => {
        if (active) setDestination(data);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Destination not found.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  const filteredAttractions = useMemo(() => {
    if (!destination) return [];
    return destination.attractions.filter((a) => {
      if (attrFilter === 'food') return isFoodCategory(a.category);
      if (attrFilter === 'sightseeing') return !isFoodCategory(a.category);
      return true;
    });
  }, [attrFilter, destination]);

  const mapMarkers: MapStopMarker[] = useMemo(() => {
    if (!destination) return [];
    if (filteredAttractions.length > 0) {
      return filteredAttractions.map((a, idx) => ({
        id: `${destination.id}-attr-${a.name}`,
        label: a.name,
        subtitle: `${a.category}${a.entryFeeINR > 0 ? ` · ~₹${a.entryFeeINR} entry` : ' · Free entry'}`,
        coordinates: a.coordinates,
        orderNumber: idx + 1,
        imageUrl: a.imageUrl ?? null,
        description: a.summary,
        locationLabel: a.location || `${destination.name}, ${destination.state}`,
        category: a.category,
        estimatedTimeMinutes: a.estimatedTimeMinutes,
        distanceFromPrevKm: a.distanceFromPrevKm,
        costLabel: a.entryFeeINR > 0 ? `Est. ₹${a.entryFeeINR} entry` : 'Free / Pay as ordered',
        coordinatesVerified: true,
      }));
    }
    return [
      {
        id: destination.id,
        label: destination.name,
        subtitle: destination.state,
        coordinates: destination.coordinates,
        orderNumber: 1,
        isActive: true,
        imageUrl: destination.imageUrl,
        description: destination.description,
        locationLabel: `${destination.name}, ${destination.state}`,
        category: 'Destination Hub',
        coordinatesVerified: true,
      },
    ];
  }, [destination, filteredAttractions]);

  if (loading) {
    return (
      <div className="min-h-screen bg-sand flex items-center justify-center">
        <div className="text-center space-y-3">
          <Loader2 className="w-8 h-8 animate-spin text-orange-brand mx-auto" />
          <p className="text-sm text-slate">Loading destination details & live weather…</p>
        </div>
      </div>
    );
  }

  if (error || !destination) {
    return (
      <div className="min-h-screen bg-sand flex items-center justify-center px-4">
        <div className="max-w-md w-full bg-white rounded-2xl border border-sand-border p-8 text-center space-y-4 shadow-card">
          <h1 className="font-display text-2xl font-bold text-pine">Destination not found</h1>
          <p className="text-sm text-slate">
            {error || 'We could not find details for this location.'}
          </p>
          <div className="flex justify-center gap-3">
            <Link to="/explore">
              <Button variant="secondary" size="sm">Back to Explore</Button>
            </Link>
            <Link to="/plan">
              <Button variant="orange" size="sm">Plan Any City with AI</Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const isSaved = savedDestinationIds.includes(destination.id);
  const foodCount = destination.attractions.filter((a) => isFoodCategory(a.category)).length;
  const sightCount = destination.attractions.length - foodCount;

  const handleToggleSave = async () => {
    const savedNow = await toggleSavedDestination(destination.id);
    showToast(
      savedNow ? `Saved ${destination.name}` : `Removed ${destination.name} from saved`,
      savedNow ? 'success' : 'info',
    );
  };

  return (
    <div className="min-h-screen bg-sand pb-16">
      {/* Hero Banner */}
      <section className="relative h-72 sm:h-96 bg-pine overflow-hidden">
        <DestinationImage
          src={destination.imageUrl}
          alt={`${destination.name}, ${destination.state}`}
          className="w-full h-full object-cover"
          loading="eager"
        />
        <div className="absolute inset-0 hero-overlay" />

        <div className="absolute inset-0 max-w-6xl mx-auto px-4 sm:px-6 flex flex-col justify-between py-6">
          <div className="flex items-center justify-between gap-4">
            <Link
              to="/explore"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/90 text-pine text-xs font-semibold hover:bg-white transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              All Destinations
            </Link>

            <button
              type="button"
              onClick={handleToggleSave}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all ${
                isSaved
                  ? 'bg-orange-brand text-white shadow-orange'
                  : 'bg-white/90 text-pine hover:bg-white'
              }`}
            >
              <Heart className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
              {isSaved ? 'Saved' : 'Save Destination'}
            </button>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-widest text-gold-brand">
              {destination.region} India · {destination.state}
            </p>
            <h1 className="font-display text-3xl sm:text-5xl font-bold text-white">
              {destination.name}
            </h1>
            <p className="text-sm sm:text-base text-white/85 max-w-2xl">{destination.tagline}</p>
          </div>
        </div>
      </section>

      {/* Main Content */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 -mt-6 relative z-10 space-y-8">
        {/* Quick Metrics Strip + Primary CTA */}
        <div className="bg-white rounded-2xl border border-sand-border p-5 shadow-card-lg flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 flex-1">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-orange-soft text-orange-brand flex items-center justify-center shrink-0">
                <IndianRupee className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs text-slate font-medium">Estimated Daily Budget</p>
                <p className="text-sm font-bold text-ink tabular-nums">
                  ₹{destination.avgDailyBudgetMinINR.toLocaleString('en-IN')}–₹{destination.avgDailyBudgetMaxINR.toLocaleString('en-IN')} / day
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-pine-50 text-pine flex items-center justify-center shrink-0">
                <Calendar className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs text-slate font-medium">Best Time to Visit</p>
                <p className="text-sm font-bold text-ink">{destination.bestTimeSummary}</p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-gold-soft text-gold-dark flex items-center justify-center shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs text-slate font-medium">Ideal Stay</p>
                <p className="text-sm font-bold text-ink tabular-nums">
                  {destination.idealDurationDays.min}–{destination.idealDurationDays.max} days
                </p>
              </div>
            </div>
          </div>

          <Link
            to={`/plan?dest=${encodeURIComponent(destination.id)}&name=${encodeURIComponent(destination.name)}`}
            className="shrink-0"
          >
            <Button variant="orange" size="lg" className="w-full lg:w-auto whitespace-nowrap">
              <Sparkles className="w-4 h-4" />
              Plan Trip with AI
            </Button>
          </Link>
        </div>

        {destination.sourceType === 'live-osm-wiki' && (
          <div className="bg-gold-soft border border-gold-brand/40 rounded-2xl px-4 py-3 flex items-start gap-3 text-sm text-pine">
            <Info className="w-5 h-5 text-gold-dark shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Fetched via Live India Place Search & Wikipedia GeoSearch</p>
              <p className="text-xs text-slate mt-0.5">
                Coordinates and nearby landmarks below are verified from OpenStreetMap & Wikipedia. Daily budget range shown is a domestic India baseline.
              </p>
            </div>
          </div>
        )}

        <div className="grid lg:grid-cols-3 gap-6">
          {/* Left column: About + Map + Attractions */}
          <div className="lg:col-span-2 space-y-6">
            <section className="bg-white rounded-2xl border border-sand-border p-6 shadow-card space-y-3">
              <h2 className="font-display text-2xl font-bold text-pine">Overview</h2>
              <p className="text-sm sm:text-base text-slate leading-relaxed">{destination.description}</p>
              <div className="pt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs font-medium text-pine">
                <span>Best months: {destination.bestMonths.join(', ')}</span>
                {destination.imageAttribution?.source && (
                  <span className="text-mist">· Image source: {destination.imageAttribution.source}</span>
                )}
              </div>
            </section>

            {/* Interactive Map */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-2xl font-bold text-pine flex items-center gap-2">
                  <MapPin className="w-5 h-5 text-orange-brand" />
                  Location & Attraction Pins
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  {!userLocation ? (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      loading={isLocating}
                      onClick={async () => {
                        const detected = await requestCurrentLocation();
                        if (detected) {
                          showToast(`Location set to ${detected.city}. Distances updated.`, 'success');
                        }
                      }}
                    >
                      <LocateFixed className="w-3.5 h-3.5 text-orange-brand" />
                      Show My Location & Distances
                    </Button>
                  ) : (
                    <span className="text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-1 rounded-lg tabular-nums">
                      You are ~{haversineKmClient(userLocation.coordinates, destination.coordinates)} km from {destination.name}
                    </span>
                  )}
                </div>
              </div>
              <TripRouteMap
                center={destination.coordinates}
                markers={mapMarkers}
                userLocation={
                  userLocation
                    ? {
                        coordinates: userLocation.coordinates,
                        accuracyMeters: userLocation.accuracyMeters,
                        label: [userLocation.locality, userLocation.city].filter(Boolean).join(', '),
                        isTrackingLive,
                      }
                    : null
                }
                drawRouteLine={false}
                selectedMarkerId={selectedMarkerId}
                onSelectMarker={(m) => setSelectedMarkerId(m ? m.id : null)}
              />
            </section>

            {/* Key Attractions & Food Spots */}
            {destination.attractions.length > 0 && (
              <section className="bg-white rounded-2xl border border-sand-border p-6 shadow-card space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="font-display text-2xl font-bold text-pine">
                    Top Places, Sightseeing & Eateries ({filteredAttractions.length})
                  </h2>
                  <div className="flex items-center gap-1.5">
                    {(
                      [
                        { id: 'all', label: `All (${destination.attractions.length})` },
                        { id: 'sightseeing', label: `Sightseeing (${sightCount})` },
                        { id: 'food', label: `Food & Cafés (${foodCount})` },
                      ] as { id: AttractionFilter; label: string }[]
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          setAttrFilter(tab.id);
                          setSelectedMarkerId(null);
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                          attrFilter === tab.id
                            ? 'bg-pine text-white border-pine'
                            : 'bg-sand-soft text-ink border-sand-border hover:border-pine/30'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredAttractions.length === 0 ? (
                  <p className="text-sm text-slate py-4 text-center">
                    No curated entries in this filter yet — generate an AI itinerary for personalized dining & local stop picks.
                  </p>
                ) : (
                  <div className="divide-y divide-sand-border">
                    {filteredAttractions.map((attr, idx) => {
                      const markerId = `${destination.id}-attr-${attr.name}`;
                      const isSelected = selectedMarkerId === markerId;
                      return (
                        <button
                          key={attr.name}
                          type="button"
                          onClick={() =>
                            setSelectedMarkerId((prev) => (prev === markerId ? null : markerId))
                          }
                          className={`w-full text-left py-4 px-3 first:pt-2 last:pb-2 rounded-xl flex gap-4 transition-colors ${
                            isSelected ? 'bg-orange-soft/70' : 'hover:bg-sand-soft/70'
                          }`}
                        >
                          <span
                            className={`w-7 h-7 rounded-full text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums ${
                              isSelected ? 'bg-orange-brand text-white' : 'bg-pine text-white'
                            }`}
                          >
                            {idx + 1}
                          </span>
                          <div className="flex-1 space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <h3 className="font-semibold text-base text-ink flex items-center gap-1.5">
                                {isFoodCategory(attr.category) && (
                                  <Utensils className="w-3.5 h-3.5 text-orange-brand shrink-0" />
                                )}
                                {attr.name}
                              </h3>
                              <span className="text-xs font-semibold text-orange-dark tabular-nums">
                                {attr.entryFeeINR > 0 ? `Est. entry ₹${attr.entryFeeINR}` : 'Free entry'}
                                {' · '}~{Math.round((attr.estimatedTimeMinutes / 60) * 10) / 10}h
                              </span>
                            </div>
                            <p className="text-xs font-medium text-pine">
                              {attr.category}
                              {attr.location ? ` · ${attr.location}` : ''}
                            </p>
                            <p className="text-sm text-slate leading-relaxed">{attr.summary}</p>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate tabular-nums">
                              {attr.distanceFromPrevKm !== undefined && attr.distanceFromPrevKm > 0 && (
                                <span>~{attr.distanceFromPrevKm} km from previous pin</span>
                              )}
                              {userLocation && (
                                <span className="font-semibold text-blue-700">
                                  · {haversineKmClient(userLocation.coordinates, attr.coordinates)} km from your location
                                </span>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            )}
          </div>

          {/* Right column: Live Weather, Highlights & Local Tips */}
          <div className="space-y-6">
            {/* Live Weather Card */}
            <section className="bg-white rounded-2xl border border-sand-border p-6 shadow-card space-y-3">
              <h2 className="font-display text-xl font-bold text-pine flex items-center gap-2">
                <CloudSun className="w-5 h-5 text-orange-brand" />
                Current Weather & Forecast
              </h2>

              {destination.liveWeather?.status === 'live' ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between bg-sand-soft rounded-xl p-3.5 border border-sand-border">
                    <div>
                      <p className="font-display text-3xl font-bold text-pine tabular-nums">
                        {destination.liveWeather.currentTempC}°C
                      </p>
                      <p className="text-xs font-semibold text-orange-dark">
                        {destination.liveWeather.conditionText}
                      </p>
                    </div>
                    <div className="text-right text-xs text-slate space-y-0.5 tabular-nums">
                      <p className="flex items-center justify-end gap-1">
                        <Wind className="w-3.5 h-3.5 text-pine" />
                        {destination.liveWeather.windKmh ?? 0} km/h
                      </p>
                      <p>Humidity: {destination.liveWeather.humidityPct ?? '--'}%</p>
                    </div>
                  </div>

                  {destination.liveWeather.clothingAdvice && (
                    <p className="text-xs text-ink leading-relaxed bg-pine-50/70 rounded-xl p-3 border border-pine/15">
                      <strong>Packing tip:</strong> {destination.liveWeather.clothingAdvice}
                    </p>
                  )}

                  {destination.liveWeather.forecastDays &&
                    destination.liveWeather.forecastDays.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate">
                          5-Day Outlook (Open-Meteo)
                        </p>
                        <div className="divide-y divide-sand-border/60 text-xs">
                          {destination.liveWeather.forecastDays.map((day) => (
                            <div
                              key={day.date}
                              className="py-1.5 flex items-center justify-between gap-2"
                            >
                              <span className="font-medium text-ink tabular-nums">
                                {day.date.slice(5)}
                              </span>
                              <span className="text-slate truncate">{day.conditionText}</span>
                              <span className="font-semibold text-pine tabular-nums shrink-0">
                                {day.tempMinC}°–{day.tempMaxC}°C
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                </div>
              ) : (
                <p className="text-xs text-slate bg-sand-soft rounded-xl p-3.5 border border-sand-border">
                  {destination.liveWeather?.unavailableReason ||
                    'Live weather forecast is temporarily unavailable. Check seasonal guidelines before departure.'}
                </p>
              )}
            </section>

            <section className="bg-white rounded-2xl border border-sand-border p-6 shadow-card space-y-4">
              <h2 className="font-display text-xl font-bold text-pine">Must-Do Highlights</h2>
              <ul className="space-y-2.5">
                {destination.highlights.map((hl) => (
                  <li key={hl} className="flex items-start gap-2.5 text-sm text-ink">
                    <CheckCircle2 className="w-4 h-4 text-orange-brand shrink-0 mt-0.5" />
                    <span>{hl}</span>
                  </li>
                ))}
              </ul>
            </section>

            {destination.travelTips.length > 0 && (
              <section className="bg-pine text-white rounded-2xl p-6 shadow-card space-y-4">
                <h2 className="font-display text-xl font-bold text-gold-brand">
                  Local Travel Tips
                </h2>
                <ul className="space-y-3 text-sm text-white/85">
                  {destination.travelTips.map((tip) => (
                    <li key={tip} className="leading-relaxed border-b border-white/10 pb-2.5 last:border-none last:pb-0">
                      {tip}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
