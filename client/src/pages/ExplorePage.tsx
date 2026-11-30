import { Compass, Filter, Loader2, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { Destination, TravelStyleCategory } from '@shared/types';
import { NearbyLocationExplorer } from '@/components/location/NearbyLocationExplorer';
import { Button } from '@/components/ui/Button';
import { DestinationCard } from '@/features/discovery/DestinationCard';
import { DestinationSearchBar } from '@/features/discovery/DestinationSearchBar';
import { apiRequest } from '@/lib/api';

const REGIONS = ['All', 'North', 'South', 'East', 'West', 'Northeast', 'Central'];

export function ExplorePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQ = searchParams.get('q') || '';
  const initialStyle = searchParams.get('style') || 'all';

  const [query, setQuery] = useState(initialQ);
  const [region, setRegion] = useState('All');
  const [budgetTier, setBudgetTier] = useState('all');
  const [style, setStyle] = useState(initialStyle);
  const [styles, setStyles] = useState<TravelStyleCategory[]>([]);

  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void apiRequest<TravelStyleCategory[]>('/api/destinations/styles')
      .then(setStyles)
      .catch(() => {});
  }, []);

  const fetchDestinations = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set('q', query.trim());
      if (region !== 'All') params.set('region', region);
      if (budgetTier !== 'all') params.set('budgetTier', budgetTier);
      if (style !== 'all') params.set('style', style);

      const list = await apiRequest<Destination[]>(`/api/destinations?${params.toString()}`);
      setDestinations(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch Indian destinations.');
    } finally {
      setLoading(false);
    }
  }, [query, region, budgetTier, style]);

  useEffect(() => {
    void fetchDestinations();
  }, [fetchDestinations]);

  const handleSearchSubmit = (newQuery: string) => {
    setQuery(newQuery);
    const next = new URLSearchParams(searchParams);
    if (newQuery.trim()) next.set('q', newQuery.trim());
    else next.delete('q');
    setSearchParams(next);
  };

  return (
    <div className="min-h-screen bg-sand">
      {/* Header banner */}
      <section className="bg-pine text-white py-10 sm:py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-gold-brand">
                Domestic India Explorer
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-bold text-white mt-1">
                Explore Indian Destinations
              </h1>
              <p className="text-sm text-white/75 mt-2 max-w-xl">
                Search by city, state, hill station, beach, temple, fort, or local attraction — including spelling variations and regional aliases.
              </p>
            </div>
            <Link to="/plan">
              <Button variant="orange" size="md">
                <Sparkles className="w-4 h-4" />
                Plan Custom Trip with AI
              </Button>
            </Link>
          </div>

          <DestinationSearchBar
            variant="hero"
            initialQuery={query}
            onQuerySubmit={handleSearchSubmit}
            className="max-w-2xl"
            ctaLabel="Search"
          />
        </div>
      </section>

      {/* Filters & Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <NearbyLocationExplorer />

        <div className="bg-white rounded-2xl border border-sand-border p-4 shadow-card space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              {REGIONS.map((reg) => {
                const active = region === reg;
                return (
                  <button
                    key={reg}
                    type="button"
                    onClick={() => setRegion(reg)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors border ${
                      active
                        ? 'bg-pine text-white border-pine'
                        : 'bg-sand-soft text-ink border-sand-border hover:border-pine/30'
                    }`}
                  >
                    {reg === 'All' ? 'All Regions' : `${reg} India`}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Filter className="w-4 h-4 text-slate hidden sm:block" />
              <select
                aria-label="Filter by budget tier"
                value={budgetTier}
                onChange={(e) => setBudgetTier(e.target.value)}
                className="px-3 py-2 rounded-xl border border-sand-border bg-sand-soft text-xs font-semibold text-ink outline-none focus:border-pine"
              >
                <option value="all">All Budgets</option>
                <option value="ultra-budget">Ultra Budget (≤₹1,600/day)</option>
                <option value="budget">Budget Friendly</option>
                <option value="moderate">Moderate</option>
                <option value="comfort">Comfortable</option>
              </select>

              <select
                aria-label="Filter by travel style"
                value={style}
                onChange={(e) => setStyle(e.target.value)}
                className="px-3 py-2 rounded-xl border border-sand-border bg-sand-soft text-xs font-semibold text-ink outline-none focus:border-pine"
              >
                <option value="all">All Travel Styles</option>
                {styles.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-slate">
            <span>
              Showing <strong className="text-ink tabular-nums">{destinations.length}</strong> destination
              {destinations.length === 1 ? '' : 's'}
              {query.trim() ? ` for “${query.trim()}”` : ''}
            </span>
            {(query || region !== 'All' || budgetTier !== 'all' || style !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setRegion('All');
                  setBudgetTier('all');
                  setStyle('all');
                  setSearchParams({});
                }}
                className="font-semibold text-orange-brand hover:underline"
              >
                Clear filters
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <div className="py-20 text-center text-slate flex flex-col items-center gap-3">
            <Loader2 className="w-8 h-8 animate-spin text-orange-brand" />
            <p className="text-sm font-medium">Loading Indian destinations…</p>
          </div>
        ) : error ? (
          <div className="bg-white rounded-2xl border border-sand-border p-10 text-center space-y-3">
            <p className="text-sm font-semibold text-error">{error}</p>
            <Button type="button" variant="secondary" size="sm" onClick={() => void fetchDestinations()}>
              Retry
            </Button>
          </div>
        ) : destinations.length === 0 ? (
          <div className="bg-white rounded-2xl border border-sand-border p-12 text-center space-y-3">
            <Compass className="w-10 h-10 text-mist mx-auto" />
            <h2 className="font-display text-xl font-bold text-pine">No destinations found</h2>
            <p className="text-sm text-slate max-w-md mx-auto">
              We could not find places matching those filters. Reset filters or plan a custom Indian destination directly in the AI Trip Planner.
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setQuery('');
                  setRegion('All');
                  setBudgetTier('all');
                  setStyle('all');
                }}
              >
                Show all destinations
              </Button>
              {query.trim() && (
                <Link to={`/plan?custom=${encodeURIComponent(query.trim())}`}>
                  <Button variant="orange" size="sm">
                    <Sparkles className="w-4 h-4" />
                    Plan AI Trip to “{query.trim()}”
                  </Button>
                </Link>
              )}
            </div>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {destinations.map((dest) => (
              <DestinationCard key={dest.id} destination={dest} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
