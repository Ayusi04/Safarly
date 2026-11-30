import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Car,
  Check,
  Compass,
  IndianRupee,
  Loader2,
  LocateFixed,
  MapPin,
  Minus,
  Plane,
  Plus,
  Sparkles,
  Train,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type {
  Destination,
  FullTripData,
  GenerateTripInput,
  GeneratedTripResponseData,
  PlannerBudgetTier,
  TravelPace,
  TravellerType,
  TripPreferenceOption,
  TripTransportPreference,
} from '@shared/types';
import { LocationAccessPanel } from '@/components/location/LocationAccessPanel';
import { Button } from '@/components/ui/Button';
import { DestinationImage } from '@/components/ui/DestinationImage';
import { useLocation } from '@/context/LocationContext';
import { useProfile } from '@/context/ProfileContext';
import { useToast } from '@/context/ToastContext';
import { DestinationSearchBar } from '@/features/discovery/DestinationSearchBar';
import { apiRequest } from '@/lib/api';
import { haversineKmClient } from '@/lib/geolocation';
import { cacheFullTrip } from '@/lib/tripStorage';

const STEPS = [
  'Destinations',
  'Duration & Dates',
  'Travellers',
  'Budget',
  'Preferences',
  'Transport',
  'Generate Trip',
];

const BUDGET_TIERS: {
  value: PlannerBudgetTier;
  label: string;
  range: string;
  desc: string;
}[] = [
  {
    value: 'ultra-budget',
    label: 'Ultra Budget',
    range: '₹1,000–₹1,600 / day',
    desc: 'Hostel dorms, sleeper trains, state buses & local street meals',
  },
  {
    value: 'budget',
    label: 'Budget Friendly',
    range: '₹1,600–₹3,000 / day',
    desc: 'Clean guesthouses, 3AC rail, shared cabs & casual cafés',
  },
  {
    value: 'moderate',
    label: 'Moderate',
    range: '₹3,000–₹5,500 / day',
    desc: '3-star / boutique stays, private local cabs & sit-down dining',
  },
  {
    value: 'comfort',
    label: 'Comfortable',
    range: '₹5,500–₹10,000+ / day',
    desc: 'Heritage resorts, domestic flights & dedicated private car',
  },
];

const PREFERENCE_OPTIONS: { value: TripPreferenceOption; label: string }[] = [
  { value: 'adventure', label: 'Adventure' },
  { value: 'sightseeing', label: 'Sightseeing' },
  { value: 'relaxation', label: 'Relaxation' },
  { value: 'food', label: 'Food Exploration' },
  { value: 'shopping', label: 'Shopping' },
  { value: 'nature', label: 'Nature' },
  { value: 'culture', label: 'Cultural Experiences' },
  { value: 'photography', label: 'Photography' },
];

const TRANSPORT_OPTIONS: { value: TripTransportPreference; label: string; hint: string }[] = [
  { value: 'train', label: 'Train (IRCTC / Vande Bharat)', hint: 'Economical & scenic rail corridors' },
  { value: 'bus', label: 'Bus (Volvo / State RTC)', hint: 'Overnight sleepers & mountain routes' },
  { value: 'flight', label: 'Domestic Flight', hint: 'Fastest for long distances' },
  { value: 'personal-vehicle', label: 'Personal Vehicle / Self-Drive', hint: 'Flexible highway & hill road stops' },
  { value: 'local-transit', label: 'Local Transportation', hint: 'Metro, autos, state buses & scooters' },
];

const LOADING_MESSAGES = [
  'Mapping your Indian route and travel times…',
  'Balancing daily stops to avoid backtracking…',
  'Estimating 7-category INR costs & checking budget fit…',
  'Compiling your packing list, safety & local etiquette guide…',
];

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function PlanTripPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { profile } = useProfile();
  const {
    location: activeLocation,
    nearbyPlaces,
    isLocating: detectingOrigin,
    requestCurrentLocation,
    stopLiveTracking,
  } = useLocation();
  const { showToast } = useToast();

  const [step, setStep] = useState(0);

  // Step 1: Destinations
  const [selectedDestinations, setSelectedDestinations] = useState<
    { id?: string; name: string; state?: string; imageUrl?: string; coordinates?: { lat: number; lng: number } | null }[]
  >([]);
  const [quickPicks, setQuickPicks] = useState<Destination[]>([]);

  // Step 2: Duration & Dates
  const [durationDays, setDurationDays] = useState(3);
  const [flexibleDates, setFlexibleDates] = useState(false);
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().slice(0, 10);
  });
  const [endDate, setEndDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 16);
    return d.toISOString().slice(0, 10);
  });
  const [preferredMonth, setPreferredMonth] = useState('Nov');

  // Step 3: Travellers
  const [adultsCount, setAdultsCount] = useState(2);
  const [childrenCount, setChildrenCount] = useState(0);
  const [travellerType, setTravellerType] = useState<TravellerType>('couple');

  // Step 4: Budget & Origin
  const [budgetTier, setBudgetTier] = useState<PlannerBudgetTier>('budget');
  const [customBudgetINR, setCustomBudgetINR] = useState<string>('');
  const [originCity, setOriginCity] = useState('');
  const [originCoordinates, setOriginCoordinates] = useState<{ lat: number; lng: number } | null>(null);
  const originEditedRef = useRef(false);

  // Step 5: Preferences, Travel Style & Pace
  const [preferences, setPreferences] = useState<TripPreferenceOption[]>([
    'sightseeing',
    'food',
    'culture',
  ]);
  const [travelPace, setTravelPace] = useState<TravelPace>('balanced');
  const [travelStyle, setTravelStyle] = useState('Balanced Explorer');

  // Step 6: Transportation
  const [transportModes, setTransportModes] = useState<TripTransportPreference[]>([
    'train',
    'local-transit',
  ]);

  // Step 7: Generation state
  const generatingRef = useRef(false);
  const [generating, setGenerating] = useState(false);
  const [loadingStageIndex, setLoadingStageIndex] = useState(0);
  const [generationError, setGenerationError] = useState<string | null>(null);

  // Stop any active live GPS watch if leaving planner
  useEffect(() => {
    return () => {
      stopLiveTracking();
    };
  }, [stopLiveTracking]);

  // Suggest already-shared current location as starting point without forcing it as destination
  useEffect(() => {
    if (activeLocation && !originEditedRef.current) {
      const label = [activeLocation.city, activeLocation.state].filter(Boolean).join(', ');
      if (label) {
        setOriginCity(label);
        setOriginCoordinates(activeLocation.coordinates);
      }
    }
  }, [activeLocation]);

  // Hydrate origin city & pace from profile when no active shared location
  useEffect(() => {
    if (profile?.homeCity && !originCity && !activeLocation && !originEditedRef.current) {
      setOriginCity(profile.homeCity);
    }
    if (profile?.preferences?.travelPace) {
      setTravelPace(profile.preferences.travelPace);
    }
  }, [profile, originCity, activeLocation]);

  // Load popular quick picks & handle ?dest= prefill
  useEffect(() => {
    void apiRequest<Destination[]>('/api/destinations')
      .then((list) => setQuickPicks(list.slice(0, 6)))
      .catch(() => {});

    const destId = searchParams.get('dest');
    const customName = searchParams.get('custom');
    if (destId) {
      void apiRequest<Destination>(`/api/destinations/${encodeURIComponent(destId)}`)
        .then((dest) => {
          setSelectedDestinations((prev) => {
            if (prev.some((p) => p.id === dest.id || p.name === dest.name)) return prev;
            return [
              ...prev,
              {
                id: dest.id,
                name: dest.name,
                state: dest.state,
                imageUrl: dest.imageUrl,
                coordinates: dest.coordinates,
              },
            ];
          });
        })
        .catch(() => {
          const fallbackName = searchParams.get('name');
          if (fallbackName) {
            setSelectedDestinations([{ name: fallbackName }]);
          }
        });
    } else if (customName) {
      setSelectedDestinations([{ name: customName }]);
    }
  }, [searchParams]);

  // Sync endDate when startDate or durationDays changes
  useEffect(() => {
    if (flexibleDates || !startDate) return;
    const d = new Date(startDate);
    if (!Number.isNaN(d.getTime())) {
      d.setDate(d.getDate() + Math.max(0, durationDays - 1));
      setEndDate(d.toISOString().slice(0, 10));
    }
  }, [startDate, durationDays, flexibleDates]);

  // Rotate loading copy while generating
  useEffect(() => {
    if (!generating) return;
    const timer = window.setInterval(() => {
      setLoadingStageIndex((prev) => (prev + 1) % LOADING_MESSAGES.length);
    }, 2400);
    return () => window.clearInterval(timer);
  }, [generating]);

  const addDestination = (dest: Destination) => {
    if (selectedDestinations.some((d) => d.name.toLowerCase() === dest.name.toLowerCase())) {
      showToast(`${dest.name} is already added.`, 'info');
      return;
    }
    if (selectedDestinations.length >= 5) {
      showToast('Select up to 5 destinations per itinerary.', 'error');
      return;
    }
    setSelectedDestinations((prev) => [
      ...prev,
      {
        id: dest.id,
        name: dest.name,
        state: dest.state,
        imageUrl: dest.imageUrl,
        coordinates: dest.coordinates,
      },
    ]);
  };

  const removeDestination = (idx: number) => {
    setSelectedDestinations((prev) => prev.filter((_, i) => i !== idx));
  };

  const togglePreference = (pref: TripPreferenceOption) => {
    setPreferences((prev) =>
      prev.includes(pref) ? prev.filter((p) => p !== pref) : [...prev, pref],
    );
  };

  const toggleTransport = (mode: TripTransportPreference) => {
    setTransportModes((prev) =>
      prev.includes(mode) ? prev.filter((m) => m !== mode) : [...prev, mode],
    );
  };

  const totalTravellers = adultsCount + childrenCount;

  const canAdvance = () => {
    if (step === 0 && selectedDestinations.length === 0) return false;
    return true;
  };

  const handleGenerate = async () => {
    if (generatingRef.current) return;

    if (selectedDestinations.length === 0) {
      setStep(0);
      showToast('Please select at least one destination.', 'error');
      return;
    }

    generatingRef.current = true;
    setGenerating(true);
    setGenerationError(null);
    setLoadingStageIndex(0);

    const parsedBudget = customBudgetINR.trim()
      ? Number.parseInt(customBudgetINR.trim(), 10)
      : Number.NaN;
    const validCustomBudgetINR =
      Number.isFinite(parsedBudget) && parsedBudget > 0 ? parsedBudget : undefined;

    const payload: GenerateTripInput = {
      destinations: selectedDestinations.map((d) => ({
        id: d.id,
        name: d.name,
        state: d.state,
        coordinates: d.coordinates ?? null,
      })),
      originCity: originCity.trim() || 'Delhi',
      originCoordinates: originCoordinates ?? activeLocation?.coordinates ?? null,
      durationDays,
      startDate: flexibleDates ? undefined : startDate,
      endDate: flexibleDates ? undefined : endDate,
      flexibleDates,
      preferredMonth: flexibleDates ? preferredMonth : undefined,
      adultsCount,
      childrenCount,
      travellerType,
      budgetTier,
      customBudgetINR: validCustomBudgetINR,
      preferences: preferences.length > 0 ? preferences : ['sightseeing', 'food'],
      transportModes: transportModes.length > 0 ? transportModes : ['train', 'local-transit'],
      travelPace,
      travelStyle,
    };

    try {
      const responseData = await apiRequest<GeneratedTripResponseData>('/api/trips/generate', {
        method: 'POST',
        body: JSON.stringify(payload),
        timeoutMs: 110_000,
      });

      if (!responseData?.trip?.id || !Array.isArray(responseData?.days)) {
        throw new Error('The generated itinerary was incomplete. Please try again.');
      }

      const fullTrip: FullTripData = {
        trip: responseData.trip,
        days: responseData.days,
        expenses: Array.isArray(responseData.expenses) ? responseData.expenses : [],
        checklist: Array.isArray(responseData.checklist) ? responseData.checklist : [],
        notes: Array.isArray(responseData.notes) ? responseData.notes : [],
      };

      cacheFullTrip(fullTrip);
      showToast('Your AI itinerary is ready!', 'success');
      navigate(`/trips/${fullTrip.trip.id}`);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not generate your trip right now. Please try again.';
      setGenerationError(msg);
      showToast(msg, 'error');
    } finally {
      generatingRef.current = false;
      setGenerating(false);
    }
  };

  if (generating) {
    return (
      <div className="min-h-[82vh] bg-sand flex items-center justify-center px-4">
        <div className="max-w-md w-full bg-white rounded-3xl border border-sand-border p-8 text-center shadow-card-xl space-y-6">
          <div className="w-16 h-16 rounded-2xl bg-pine flex items-center justify-center mx-auto shadow-pine">
            <Loader2 className="w-8 h-8 text-gold-brand animate-spin" />
          </div>
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-widest text-orange-brand">
              Safarly AI Smart Planner
            </p>
            <h1 className="font-display text-2xl font-bold text-pine">
              Crafting {selectedDestinations.map((d) => d.name).join(' → ')}
            </h1>
            <p className="text-sm text-slate min-h-[2.5rem]">{LOADING_MESSAGES[loadingStageIndex]}</p>
          </div>
          <div className="w-full bg-sand rounded-full h-2 overflow-hidden">
            <div
              className="h-full bg-orange-brand transition-all duration-700"
              style={{ width: `${((loadingStageIndex + 1) / LOADING_MESSAGES.length) * 100}%` }}
            />
          </div>
          <p className="text-xs text-mist">
            Using Gemini AI to structure timings, ₹ estimates, transport routes & packing essentials
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-sand pb-16">
      {/* Header */}
      <section className="bg-pine text-white py-8 sm:py-10">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-4">
          <p className="text-xs font-bold uppercase tracking-widest text-gold-brand">
            100% Free AI Trip Builder
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">
            Plan Your Trip with AI
          </h1>

          {/* Step progress */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-2">
            {STEPS.map((label, idx) => {
              const active = idx === step;
              const completed = idx < step;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => {
                    if (idx <= step || selectedDestinations.length > 0) setStep(idx);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-orange-brand text-white'
                      : completed
                        ? 'bg-white/20 text-gold-brand'
                        : 'bg-white/10 text-white/60'
                  }`}
                >
                  <span className="tabular-nums">{idx + 1}.</span>
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Main Step Card */}
      <div className="max-w-4xl mx-auto px-4 sm:px-6 -mt-4 relative z-10">
        <div className="bg-white rounded-3xl border border-sand-border shadow-card-lg p-6 sm:p-8 space-y-6">
          {/* STEP 1: DESTINATIONS */}
          {step === 0 && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-2xl font-bold text-pine">
                  1. Where in India would you like to go?
                </h2>
                <p className="text-sm text-slate mt-1">
                  Add a single destination or combine up to 5 stops for a multi-city route.
                </p>
              </div>

              <DestinationSearchBar
                variant="surface"
                placeholder="Type city, state, hill station, beach or landmark…"
                ctaLabel="Add"
                showUseMyLocation={false}
                onSelectDestination={addDestination}
              />

              {activeLocation && (
                <div className="bg-sand-soft border border-sand-border rounded-2xl px-4 py-3 text-xs text-pine flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <strong className="font-semibold">Starting point suggestion:</strong>{' '}
                    {[activeLocation.city, activeLocation.state].filter(Boolean).join(', ')} (your destination above remains independent).
                  </span>
                  {selectedDestinations[0]?.coordinates && (
                    <span className="font-semibold text-orange-dark tabular-nums">
                      ~{haversineKmClient(activeLocation.coordinates, selectedDestinations[0].coordinates)} km from your location
                    </span>
                  )}
                </div>
              )}

              {selectedDestinations.length > 0 && (
                <div className="space-y-2.5">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate">
                    Selected Route ({selectedDestinations.length}/5)
                  </p>
                  <div className="grid sm:grid-cols-2 gap-3">
                    {selectedDestinations.map((dest, idx) => (
                      <div
                        key={`${dest.name}-${idx}`}
                        className="flex items-center gap-3 p-3 rounded-2xl border border-pine/25 bg-sand-soft"
                      >
                        <div className="w-12 h-12 rounded-xl overflow-hidden bg-pine-50 shrink-0">
                          <DestinationImage
                            src={dest.imageUrl}
                            alt={dest.name}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-bold text-pine truncate">
                            {idx + 1}. {dest.name}
                          </p>
                          {dest.state && (
                            <p className="text-xs text-slate truncate">{dest.state}</p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => removeDestination(idx)}
                          aria-label={`Remove ${dest.name}`}
                          className="p-2 rounded-lg text-slate hover:text-error hover:bg-error-soft transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {quickPicks.length > 0 && (
                <div className="space-y-2.5 pt-2">
                  <p className="text-xs font-semibold text-slate">Popular quick picks:</p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {quickPicks.map((dest) => {
                      const added = selectedDestinations.some((s) => s.id === dest.id);
                      return (
                        <button
                          key={dest.id}
                          type="button"
                          onClick={() => addDestination(dest)}
                          className={`flex items-center gap-2.5 p-2 rounded-xl border text-left transition-all ${
                            added
                              ? 'border-orange-brand bg-orange-soft'
                              : 'border-sand-border hover:border-pine/40 bg-white'
                          }`}
                        >
                          <div className="w-10 h-10 rounded-lg overflow-hidden shrink-0">
                            <DestinationImage
                              src={dest.imageUrl}
                              alt={dest.name}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-ink truncate">{dest.name}</p>
                            <p className="text-[11px] text-slate truncate">{dest.state}</p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* STEP 2: DURATION & DATES */}
          {step === 1 && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-2xl font-bold text-pine">
                  2. Duration & Travel Dates
                </h2>
                <p className="text-sm text-slate mt-1">
                  Pick trip length and travel dates, or mark dates as flexible.
                </p>
              </div>

              <div className="bg-sand-soft rounded-2xl p-4 border border-sand-border flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-ink">Trip Duration</p>
                  <p className="text-xs text-slate">Between 1 and 21 days</p>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setDurationDays((d) => Math.max(1, d - 1))}
                    aria-label="Decrease days"
                    className="w-10 h-10 rounded-xl border border-sand-border bg-white flex items-center justify-center hover:border-pine"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="font-display text-2xl font-bold text-pine w-16 text-center tabular-nums">
                    {durationDays}d
                  </span>
                  <button
                    type="button"
                    onClick={() => setDurationDays((d) => Math.min(21, d + 1))}
                    aria-label="Increase days"
                    className="w-10 h-10 rounded-xl border border-sand-border bg-white flex items-center justify-center hover:border-pine"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <input
                  id="flexible-dates"
                  type="checkbox"
                  checked={flexibleDates}
                  onChange={(e) => setFlexibleDates(e.target.checked)}
                  className="w-4 h-4 accent-orange-brand"
                />
                <label htmlFor="flexible-dates" className="text-sm font-medium text-ink">
                  My dates are flexible (choose preferred month instead)
                </label>
              </div>

              {flexibleDates ? (
                <div>
                  <label className="block text-xs font-semibold text-slate mb-2">
                    Preferred Travel Month
                  </label>
                  <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                    {MONTHS.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setPreferredMonth(m)}
                        className={`py-2.5 rounded-xl text-xs font-semibold border transition-colors ${
                          preferredMonth === m
                            ? 'bg-pine text-white border-pine'
                            : 'bg-white text-ink border-sand-border hover:border-pine/40'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate mb-1.5">
                      Start Date
                    </label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl border border-sand-border bg-white text-sm text-ink outline-none focus:border-pine"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate mb-1.5">
                      End Date (auto-calculated)
                    </label>
                    <input
                      type="date"
                      value={endDate}
                      readOnly
                      className="w-full px-4 py-3 rounded-xl border border-sand-border bg-sand-soft text-sm text-slate outline-none"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* STEP 3: TRAVELLERS */}
          {step === 2 && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-2xl font-bold text-pine">
                  3. Who is travelling?
                </h2>
                <p className="text-sm text-slate mt-1">
                  Group size adjusts stay sharing, transport tickets, and per-person INR costs.
                </p>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div className="bg-sand-soft rounded-2xl p-4 border border-sand-border flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold text-ink">Adults</p>
                    <p className="text-xs text-slate">Ages 12+</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setAdultsCount((a) => Math.max(1, a - 1))}
                      aria-label="Decrease adults"
                      className="w-9 h-9 rounded-xl border border-sand-border bg-white flex items-center justify-center"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="text-lg font-bold text-pine w-6 text-center tabular-nums">
                      {adultsCount}
                    </span>
                    <button
                      type="button"
                      onClick={() => setAdultsCount((a) => Math.min(20, a + 1))}
                      aria-label="Increase adults"
                      className="w-9 h-9 rounded-xl border border-sand-border bg-white flex items-center justify-center"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="bg-sand-soft rounded-2xl p-4 border border-sand-border flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold text-ink">Children</p>
                    <p className="text-xs text-slate">Ages 0–11</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setChildrenCount((c) => Math.max(0, c - 1))}
                      aria-label="Decrease children"
                      className="w-9 h-9 rounded-xl border border-sand-border bg-white flex items-center justify-center"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="text-lg font-bold text-pine w-6 text-center tabular-nums">
                      {childrenCount}
                    </span>
                    <button
                      type="button"
                      onClick={() => setChildrenCount((c) => Math.min(20, c + 1))}
                      aria-label="Increase children"
                      className="w-9 h-9 rounded-xl border border-sand-border bg-white flex items-center justify-center"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 text-sm font-semibold text-pine">
                <Users className="w-4 h-4 text-orange-brand" />
                Total group size: <span className="tabular-nums">{totalTravellers}</span>{' '}
                {totalTravellers === 1 ? 'traveller' : 'travellers'}
              </div>

              <div>
                <p className="text-xs font-semibold text-slate mb-2">Group Style</p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {(['solo', 'couple', 'friends', 'family'] as TravellerType[]).map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setTravellerType(type)}
                      className={`py-3 px-4 rounded-xl border-2 text-sm font-semibold capitalize transition-all ${
                        travellerType === type
                          ? 'border-orange-brand bg-orange-soft text-orange-dark'
                          : 'border-sand-border bg-white text-ink hover:border-pine/30'
                      }`}
                    >
                      {type}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* STEP 4: BUDGET & ORIGIN */}
          {step === 3 && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-2xl font-bold text-pine">
                  4. Starting City & INR Budget
                </h2>
                <p className="text-sm text-slate mt-1">
                  Tell us where you start from and your comfort level so estimates reflect real intercity transit.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate mb-1.5">
                  Starting / Origin City in India (edit anytime or detect from GPS)
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={originCity}
                    onChange={(e) => {
                      originEditedRef.current = true;
                      setOriginCity(e.target.value);
                      setOriginCoordinates(null);
                    }}
                    placeholder="e.g., Delhi, Mumbai, Bengaluru, Hyderabad, Kolkata"
                    className="flex-1 px-4 py-3 rounded-xl border border-sand-border bg-white text-sm text-ink outline-none focus:border-pine"
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    loading={detectingOrigin}
                    onClick={async () => {
                      const detected = await requestCurrentLocation();
                      if (!detected) return;
                      originEditedRef.current = false;
                      const label = [detected.city, detected.state].filter(Boolean).join(', ');
                      setOriginCity(label);
                      setOriginCoordinates(detected.coordinates);
                      showToast(
                        detected.inIndia
                          ? `Starting location set to ${detected.city}.`
                          : `Detected ${detected.city} (outside India). Coordinates attached; edit city above if departing from an Indian hub.`,
                        detected.inIndia ? 'success' : 'info',
                      );
                    }}
                    className="whitespace-nowrap"
                  >
                    <LocateFixed className="w-4 h-4 text-orange-brand" />
                    Use My Current Location
                  </Button>
                </div>
              </div>

              <LocationAccessPanel
                variant="compact"
                title="GPS Starting Location & Manual Override"
                subtitle="Use your live GPS location to suggest your starting city, compute route distances, and discover nearby places — or enter any city manually."
                onLocationResolved={(cityState) => {
                  originEditedRef.current = false;
                  setOriginCity(cityState);
                }}
              />

              {activeLocation && selectedDestinations[0]?.coordinates && (
                <div className="bg-pine-50/70 border border-pine/20 rounded-2xl p-4 space-y-2 text-xs">
                  {(() => {
                    const routeDist = haversineKmClient(
                      activeLocation.coordinates,
                      selectedDestinations[0].coordinates!,
                    );
                    const suggestedTransport =
                      routeDist <= 260
                        ? 'Suggested route: Day train, highway Volvo bus, or self-drive (~2–6 hrs).'
                        : routeDist <= 750
                          ? 'Suggested route: Overnight IRCTC Express / Vande Bharat train or sleeper bus.'
                          : 'Suggested route: Domestic flight (fastest) or long-distance express train.';
                    return (
                      <>
                        <p className="font-bold text-pine">
                          Route Distance Estimate: {activeLocation.city} → {selectedDestinations[0].name} (~{routeDist} km)
                        </p>
                        <p className="text-slate">{suggestedTransport}</p>
                      </>
                    );
                  })()}
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-3">
                {BUDGET_TIERS.map((tier) => {
                  const active = budgetTier === tier.value;
                  return (
                    <button
                      key={tier.value}
                      type="button"
                      onClick={() => setBudgetTier(tier.value)}
                      className={`p-4 rounded-2xl border-2 text-left transition-all ${
                        active
                          ? 'border-orange-brand bg-orange-soft'
                          : 'border-sand-border bg-white hover:border-pine/30'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm text-pine">{tier.label}</span>
                        <span className="text-xs font-bold text-orange-dark tabular-nums">
                          {tier.range}
                        </span>
                      </div>
                      <p className="text-xs text-slate mt-1.5">{tier.desc}</p>
                    </button>
                  );
                })}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate mb-1.5">
                  Optional Custom Total Group Budget in ₹ (leave blank for smart estimate)
                </label>
                <div className="relative">
                  <IndianRupee className="w-4 h-4 text-mist absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="number"
                    min={1000}
                    step={500}
                    value={customBudgetINR}
                    onChange={(e) => setCustomBudgetINR(e.target.value)}
                    placeholder={`e.g., ${durationDays * totalTravellers * 2500}`}
                    className="w-full pl-10 pr-4 py-3 rounded-xl border border-sand-border bg-white text-sm text-ink outline-none focus:border-pine tabular-nums"
                  />
                </div>
                <p className="text-xs text-slate mt-1">
                  If your custom cap is tight, Safarly AI will alert you honestly and suggest practical ways to save.
                </p>
              </div>
            </div>
          )}

          {/* STEP 5: PREFERENCES & PACE */}
          {step === 4 && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-2xl font-bold text-pine">
                  5. Travel Preferences & Pace
                </h2>
                <p className="text-sm text-slate mt-1">
                  Pick everything you enjoy — your daily schedule will prioritize these stops.
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {PREFERENCE_OPTIONS.map((opt) => {
                  const active = preferences.includes(opt.value);
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => togglePreference(opt.value)}
                      className={`p-3.5 rounded-xl border-2 text-left text-sm font-semibold transition-all flex items-center justify-between gap-2 ${
                        active
                          ? 'border-pine bg-pine text-white'
                          : 'border-sand-border bg-white text-ink hover:border-pine/40'
                      }`}
                    >
                      <span>{opt.label}</span>
                      {active && <Check className="w-4 h-4 text-gold-brand shrink-0" />}
                    </button>
                  );
                })}
              </div>

              <div>
                <p className="text-xs font-semibold text-slate mb-2">Travel Style</p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {[
                    'Balanced Explorer',
                    'Backpacker & Budget',
                    'Culture & Heritage',
                    'Nature & Mountains',
                    'Food & Local Markets',
                    'Relaxed & Romantic',
                  ].map((styleOption) => (
                    <button
                      key={styleOption}
                      type="button"
                      onClick={() => setTravelStyle(styleOption)}
                      className={`px-3.5 py-2.5 rounded-xl border-2 text-xs font-semibold text-left transition-all ${
                        travelStyle === styleOption
                          ? 'border-pine bg-pine-50 text-pine'
                          : 'border-sand-border bg-white text-ink hover:border-pine/30'
                      }`}
                    >
                      {styleOption}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-slate mb-2">Daily Schedule Pace</p>
                <div className="grid sm:grid-cols-3 gap-3">
                  {(
                    [
                      { value: 'relaxed', label: 'Relaxed', hint: '2–3 stops/day with long breaks' },
                      { value: 'balanced', label: 'Balanced', hint: '3–4 well-paced stops/day' },
                      { value: 'packed', label: 'Packed', hint: '5+ sights from sunrise to evening' },
                    ] as { value: TravelPace; label: string; hint: string }[]
                  ).map((p) => (
                    <button
                      key={p.value}
                      type="button"
                      onClick={() => setTravelPace(p.value)}
                      className={`p-4 rounded-xl border-2 text-left transition-all ${
                        travelPace === p.value
                          ? 'border-orange-brand bg-orange-soft'
                          : 'border-sand-border bg-white hover:border-pine/30'
                      }`}
                    >
                      <p className="font-bold text-sm text-pine">{p.label}</p>
                      <p className="text-xs text-slate mt-0.5">{p.hint}</p>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* STEP 6: TRANSPORTATION */}
          {step === 5 && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-2xl font-bold text-pine">
                  6. Transportation Preferences
                </h2>
                <p className="text-sm text-slate mt-1">
                  Select your preferred ways to travel from {originCity || 'your city'} and move around locally.
                </p>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                {TRANSPORT_OPTIONS.map((opt) => {
                  const active = transportModes.includes(opt.value);
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => toggleTransport(opt.value)}
                      className={`p-4 rounded-2xl border-2 text-left transition-all flex items-start justify-between gap-3 ${
                        active
                          ? 'border-pine bg-pine-50'
                          : 'border-sand-border bg-white hover:border-pine/30'
                      }`}
                    >
                      <div>
                        <p className="text-sm font-bold text-pine flex items-center gap-2">
                          {opt.value === 'train' && <Train className="w-4 h-4 text-orange-brand" />}
                          {opt.value === 'flight' && <Plane className="w-4 h-4 text-orange-brand" />}
                          {(opt.value === 'bus' ||
                            opt.value === 'personal-vehicle' ||
                            opt.value === 'local-transit') && (
                            <Car className="w-4 h-4 text-orange-brand" />
                          )}
                          {opt.label}
                        </p>
                        <p className="text-xs text-slate mt-1">{opt.hint}</p>
                      </div>
                      {active && <Check className="w-4 h-4 text-pine shrink-0 mt-0.5" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 7: REVIEW & GENERATE */}
          {step === 6 && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-2xl font-bold text-pine">
                  7. Review & Generate Your Smart Trip
                </h2>
                <p className="text-sm text-slate mt-1">
                  Gemini AI will create your day-by-day itinerary, transport guide, 7-category INR budget, packing list, and safety guide.
                </p>
              </div>

              <div className="grid sm:grid-cols-2 gap-4 bg-sand-soft rounded-2xl p-5 border border-sand-border text-sm">
                <div className="flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 text-orange-brand shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-semibold text-slate">Route</p>
                    <p className="font-bold text-pine">
                      {originCity || 'Delhi'} → {selectedDestinations.map((d) => d.name).join(' → ')}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <Calendar className="w-4 h-4 text-orange-brand shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-semibold text-slate">Duration & Timing</p>
                    <p className="font-bold text-pine">
                      {durationDays} days ·{' '}
                      {flexibleDates ? `Flexible (${preferredMonth})` : `${startDate} to ${endDate}`}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <Users className="w-4 h-4 text-orange-brand shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-semibold text-slate">Travellers</p>
                    <p className="font-bold text-pine capitalize">
                      {adultsCount} adult{adultsCount > 1 ? 's' : ''}
                      {childrenCount > 0 ? `, ${childrenCount} child(ren)` : ''} · {travellerType}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <Wallet className="w-4 h-4 text-orange-brand shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-semibold text-slate">Budget & Pace</p>
                    <p className="font-bold text-pine capitalize">
                      {budgetTier.replace('-', ' ')}
                      {customBudgetINR ? ` (Cap ₹${Number(customBudgetINR).toLocaleString('en-IN')})` : ''} · {travelPace}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 sm:col-span-2">
                  <Compass className="w-4 h-4 text-orange-brand shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-semibold text-slate">Style, Interests & Transport</p>
                    <p className="font-medium text-ink capitalize">
                      {travelStyle} · {preferences.join(', ')} · {transportModes.map((t) => t.replace('-', ' ')).join(', ')}
                    </p>
                  </div>
                </div>
              </div>

              {activeLocation && nearbyPlaces.length > 0 && (
                <div className="bg-white rounded-2xl border border-sand-border p-4 space-y-2.5">
                  <p className="text-xs font-bold uppercase tracking-wider text-pine">
                    Nearby Places Around {activeLocation.city} Matched to {travelStyle} ({durationDays}d trip window)
                  </p>
                  <div className="grid sm:grid-cols-3 gap-2.5">
                    {nearbyPlaces
                      .filter((p) => {
                        const prefText = `${preferences.join(' ')} ${travelStyle}`.toLowerCase();
                        if (p.category === 'transport' && transportModes.includes('local-transit')) return true;
                        if (p.category === 'restaurant' && preferences.includes('food')) return true;
                        return (
                          p.category === 'attraction' &&
                          (p.matchingTags.some((tag) => prefText.includes(tag)) || preferences.includes('sightseeing'))
                        );
                      })
                      .slice(0, 3)
                      .map((place) => (
                        <div
                          key={place.id}
                          className="p-3 rounded-xl bg-sand-soft border border-sand-border text-xs space-y-1"
                        >
                          <p className="font-bold text-pine truncate">{place.name}</p>
                          <p className="text-[11px] text-orange-dark font-medium truncate">
                            {place.subcategory}
                          </p>
                          <p className="text-[11px] text-slate tabular-nums">
                            {place.distanceKm} km away · ~{place.estimatedTimeMinutes} min visit
                          </p>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {generationError && (
                <div className="bg-error-soft border border-error/30 rounded-2xl p-4 flex items-start gap-3 text-sm text-error">
                  <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">Unable to generate AI trip</p>
                    <p className="text-xs mt-1">{generationError}</p>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Footer Navigation */}
          <div className="pt-4 border-t border-sand-border flex items-center justify-between gap-3">
            <Button
              type="button"
              variant="secondary"
              size="md"
              disabled={step === 0}
              onClick={() => setStep((s) => Math.max(0, s - 1))}
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </Button>

            {step < STEPS.length - 1 ? (
              <Button
                type="button"
                variant="orange"
                size="md"
                disabled={!canAdvance()}
                onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
              >
                Continue
                <ArrowRight className="w-4 h-4" />
              </Button>
            ) : (
              <Button
                type="button"
                variant="orange"
                size="lg"
                loading={generating}
                disabled={generating}
                onClick={() => void handleGenerate()}
              >
                <Sparkles className="w-4 h-4" />
                Generate My Trip
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
