import {
  ArrowRight,
  Calendar,
  ChevronRight,
  Clock,
  Compass,
  Heart,
  IndianRupee,
  Loader2,
  MapPin,
  Navigation,
  Settings,
  Sparkles,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Destination, RecommendationGroups, Trip } from '@shared/types';
import { Button } from '@/components/ui/Button';
import { DestinationImage } from '@/components/ui/DestinationImage';
import { useProfile } from '@/context/ProfileContext';
import { DestinationCard } from '@/features/discovery/DestinationCard';
import { apiRequest } from '@/lib/api';
import { fetchTripsList } from '@/lib/tripStorage';

type TripFilterTab = 'all' | 'current' | 'upcoming' | 'completed';

const QUICK_LINKS = [
  {
    to: '/plan',
    icon: Sparkles,
    label: 'Plan a Trip',
    description: '7-step AI trip builder',
    color: 'bg-orange-brand',
  },
  {
    to: '/explore',
    icon: Compass,
    label: 'Explore India',
    description: 'Search & filter places',
    color: 'bg-pine',
  },
  {
    to: '/profile',
    icon: Settings,
    label: 'Preferences',
    description: 'Home city & style',
    color: 'bg-gold-brand',
  },
];

export function DashboardPage() {
  const { profile, savedDestinationIds, selectedStyles } = useProfile();
  const firstName = (profile?.displayName || 'Traveller').split(' ')[0];
  const initials = firstName.slice(0, 2).toUpperCase();
  const photoURL = profile?.photoURL ?? null;

  const [trips, setTrips] = useState<Trip[]>([]);
  const [tripsLoading, setTripsLoading] = useState(true);
  const [tripTab, setTripTab] = useState<TripFilterTab>('all');

  const [allDestinations, setAllDestinations] = useState<Destination[]>([]);
  const [recommended, setRecommended] = useState<Destination[]>([]);

  useEffect(() => {
    setTripsLoading(true);
    void fetchTripsList()
      .then(setTrips)
      .finally(() => setTripsLoading(false));

    void apiRequest<Destination[]>('/api/destinations')
      .then(setAllDestinations)
      .catch(() => {});
  }, []);

  useEffect(() => {
    const params = new URLSearchParams();
    if (selectedStyles.length > 0) params.set('styles', selectedStyles.join(','));
    if (profile?.preferences?.budgetTier) params.set('budgetTier', profile.preferences.budgetTier);

    void apiRequest<RecommendationGroups>(`/api/destinations/recommendations?${params.toString()}`)
      .then((res) => setRecommended(res.personalized.slice(0, 4)))
      .catch(() => {});
  }, [selectedStyles, profile?.preferences?.budgetTier]);

  const savedDestinations = useMemo(
    () => allDestinations.filter((d) => savedDestinationIds.includes(d.id)),
    [allDestinations, savedDestinationIds],
  );

  const filteredTrips = useMemo(() => {
    if (tripTab === 'all') return trips;
    return trips.filter((t) => t.status === tripTab);
  }, [trips, tripTab]);

  return (
    <div className="min-h-screen bg-sand pb-16">
      {/* Hero Banner */}
      <div className="bg-pine relative overflow-hidden">
        <div
          className="absolute inset-0 opacity-10"
          style={{
            backgroundImage: `radial-gradient(circle at 20% 50%, #E6B85C 0%, transparent 50%),
              radial-gradient(circle at 80% 20%, #D87543 0%, transparent 40%)`,
          }}
        />
        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-12">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div className="flex items-center gap-4">
              {photoURL ? (
                <img
                  src={photoURL}
                  alt={firstName}
                  className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl object-cover ring-2 ring-gold-brand/40 shrink-0"
                />
              ) : (
                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gold-brand/20 text-gold-brand flex items-center justify-center shrink-0 font-display font-bold text-xl ring-2 ring-gold-brand/30">
                  {initials}
                </div>
              )}
              <div>
                <p className="text-sand/70 text-xs font-bold tracking-widest uppercase">
                  My Journey Companion
                </p>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-white mt-0.5">
                  Namaste, {firstName}
                </h1>
                <p className="text-sand/75 text-sm mt-1">
                  Manage your upcoming journeys, saved places, checklists, and live budgets in ₹.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <Link to="/profile">
                <Button variant="outline-white" size="sm">
                  <Settings className="w-4 h-4" />
                  Preferences
                </Button>
              </Link>
              <Link to="/plan">
                <Button variant="orange" size="sm">
                  <Sparkles className="w-4 h-4" />
                  Plan New AI Trip
                </Button>
              </Link>
            </div>
          </div>

          <div className="mt-8 grid grid-cols-3 gap-3 sm:gap-5 max-w-lg">
            <div className="text-center">
              <div className="flex items-center justify-center gap-1.5 text-gold-brand">
                <MapPin className="w-3.5 h-3.5" />
                <span className="text-xs font-semibold uppercase tracking-wide">Home</span>
              </div>
              <p className="text-white text-sm font-medium mt-1 truncate">
                {profile?.homeCity || 'Set city'}
              </p>
            </div>
            <div className="text-center border-x border-white/10">
              <div className="flex items-center justify-center gap-1.5 text-gold-brand">
                <Wallet className="w-3.5 h-3.5" />
                <span className="text-xs font-semibold uppercase tracking-wide">Budget</span>
              </div>
              <p className="text-white text-sm font-medium mt-1 capitalize">
                {profile?.preferences.budgetTier ?? 'budget'}
              </p>
            </div>
            <div className="text-center">
              <div className="flex items-center justify-center gap-1.5 text-gold-brand">
                <Clock className="w-3.5 h-3.5" />
                <span className="text-xs font-semibold uppercase tracking-wide">Pace</span>
              </div>
              <p className="text-white text-sm font-medium mt-1 capitalize">
                {profile?.preferences.travelPace ?? 'balanced'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Page Body */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-10">
        {/* Quick Links */}
        <div className="grid grid-cols-3 gap-3 sm:gap-4">
          {QUICK_LINKS.map(({ to, icon: Icon, label, description, color }) => (
            <Link key={to} to={to} className="group">
              <div className="bg-white rounded-2xl p-4 sm:p-5 border border-sand-border hover:border-orange-brand/30 hover:shadow-card-lg transition-all duration-300 text-center">
                <div
                  className={`w-10 h-10 sm:w-12 sm:h-12 rounded-xl ${color} flex items-center justify-center mx-auto mb-2 sm:mb-3 group-hover:scale-110 transition-transform duration-300`}
                >
                  <Icon className="w-5 h-5 sm:w-6 sm:h-6 text-white" />
                </div>
                <p className="text-xs sm:text-sm font-semibold text-ink">{label}</p>
                <p className="text-xs text-slate mt-0.5 hidden sm:block">{description}</p>
              </div>
            </Link>
          ))}
        </div>

        {/* My Trips Section */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Navigation className="w-5 h-5 text-orange-brand" />
              <h2 className="font-display text-2xl font-bold text-pine">My Trips</h2>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {(
                [
                  { id: 'all', label: 'All Trips' },
                  { id: 'current', label: 'Current' },
                  { id: 'upcoming', label: 'Upcoming' },
                  { id: 'completed', label: 'Completed' },
                ] as { id: TripFilterTab; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTripTab(tab.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap ${
                    tripTab === tab.id
                      ? 'bg-pine text-white border-pine'
                      : 'bg-white text-slate border-sand-border hover:text-pine'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {tripsLoading ? (
            <div className="bg-white rounded-2xl border border-sand-border p-10 text-center text-slate flex flex-col items-center gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-orange-brand" />
              <p className="text-sm">Loading your trips…</p>
            </div>
          ) : filteredTrips.length === 0 ? (
            <div className="bg-white rounded-2xl border border-sand-border border-dashed p-10 text-center">
              <div className="w-14 h-14 rounded-2xl bg-sand flex items-center justify-center mx-auto mb-4">
                <Compass className="w-7 h-7 text-slate" />
              </div>
              <h3 className="font-semibold text-ink text-base">
                {tripTab === 'all' ? 'No trips planned yet' : `No ${tripTab} trips`}
              </h3>
              <p className="text-sm text-slate mt-1 max-w-sm mx-auto">
                Use the 7-step AI planner to generate a day-by-day Indian itinerary with ₹ budget breakdown, packing list, and live trip companion.
              </p>
              <Link to="/plan" className="inline-block mt-5">
                <Button variant="orange" size="sm">
                  <Sparkles className="w-4 h-4" />
                  Plan My First Trip
                </Button>
              </Link>
            </div>
          ) : (
            <div className="grid md:grid-cols-2 gap-4">
              {filteredTrips.map((trip) => (
                <Link
                  key={trip.id}
                  to={`/trips/${trip.id}`}
                  className="group bg-white rounded-2xl border border-sand-border p-4 shadow-card hover:shadow-card-lg hover:border-pine/30 transition-all flex gap-4 items-center"
                >
                  <div className="w-24 h-24 rounded-xl overflow-hidden bg-pine-50 shrink-0">
                    <DestinationImage
                      src={trip.coverImageUrl}
                      alt={trip.destinationName}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-orange-dark capitalize">
                        {trip.status}
                      </span>
                      <span className="text-xs text-slate tabular-nums">
                        {trip.durationDays} days
                      </span>
                    </div>
                    <h3 className="font-display text-lg font-bold text-pine truncate">
                      {trip.title}
                    </h3>
                    <p className="text-xs text-slate flex items-center gap-1 truncate">
                      <Calendar className="w-3.5 h-3.5 text-pine shrink-0" />
                      {trip.startDate} to {trip.endDate}
                    </p>
                    <div className="flex items-center justify-between pt-1 text-xs">
                      <span className="font-semibold text-ink tabular-nums flex items-center gap-1">
                        <IndianRupee className="w-3 h-3 text-orange-brand" />
                        Est. ₹{trip.estimatedTotalINR.toLocaleString('en-IN')}
                      </span>
                      <span className="font-semibold text-pine group-hover:text-orange-brand inline-flex items-center gap-1">
                        Open Companion
                        <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Saved Destinations */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Heart className="w-5 h-5 text-orange-brand" />
              <h2 className="font-display text-2xl font-bold text-pine">
                Saved Destinations ({savedDestinations.length})
              </h2>
            </div>
            <Link
              to="/explore"
              className="text-sm font-semibold text-orange-brand hover:text-orange-dark flex items-center gap-1"
            >
              Browse Explore
              <ChevronRight className="w-4 h-4" />
            </Link>
          </div>

          {savedDestinations.length === 0 ? (
            <div className="bg-white rounded-2xl border border-sand-border border-dashed p-10 text-center">
              <div className="w-14 h-14 rounded-2xl bg-sand flex items-center justify-center mx-auto mb-4">
                <MapPin className="w-7 h-7 text-slate" />
              </div>
              <h3 className="font-semibold text-ink text-base">No saved places yet</h3>
              <p className="text-sm text-slate mt-1 max-w-sm mx-auto">
                Tap the heart icon on any Indian destination in Explore to save it to your wishlist.
              </p>
              <Link to="/explore" className="inline-block mt-5">
                <Button variant="secondary" size="sm">
                  <Compass className="w-4 h-4" />
                  Browse Destinations
                </Button>
              </Link>
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {savedDestinations.map((dest) => (
                <DestinationCard key={dest.id} destination={dest} />
              ))}
            </div>
          )}
        </section>

        {/* Recommended Destinations */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-orange-brand" />
              <h2 className="font-display text-2xl font-bold text-pine">Recommended for You</h2>
            </div>
            <Link
              to="/explore"
              className="text-sm font-semibold text-orange-brand hover:text-orange-dark flex items-center gap-1"
            >
              See all
              <ChevronRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {recommended.map((dest) => (
              <DestinationCard key={dest.id} destination={dest} />
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
