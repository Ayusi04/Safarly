import { Compass, Filter, Loader2, SlidersHorizontal, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type {
  Destination,
  PlannerBudgetTier,
  RecommendationGroups,
  TravelStyleCategory,
} from '@shared/types';
import { useProfile } from '@/context/ProfileContext';
import { DestinationCard } from '@/features/discovery/DestinationCard';
import { apiRequest } from '@/lib/api';

const GROUP_TABS: { key: keyof RecommendationGroups; label: string }[] = [
  { key: 'personalized', label: 'Matched For You' },
  { key: 'trending', label: 'Trending Destinations' },
  { key: 'hiddenGems', label: 'Hidden Gems of India' },
  { key: 'underBudget', label: 'Under Budget' },
  { key: 'weekendGetaways', label: 'Weekend Getaways' },
  { key: 'natureEscapes', label: 'Nature Escapes' },
  { key: 'firstTimerFriendly', label: 'First-Time Friendly' },
];

const MONTHS = ['Any', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function FindNextAdventureSection() {
  const { selectedStyles, toggleSelectedStyle, setSelectedStyles } = useProfile();

  const [allStyles, setAllStyles] = useState<TravelStyleCategory[]>([]);
  const [activeGroup, setActiveGroup] = useState<keyof RecommendationGroups>('personalized');
  const [budgetFilter, setBudgetFilter] = useState<PlannerBudgetTier | 'all'>('all');
  const [durationFilter, setDurationFilter] = useState<string>('any');
  const [experienceFilter, setExperienceFilter] = useState<
    'all' | 'first-timer' | 'offbeat' | 'solo' | 'family'
  >('all');
  const [monthFilter, setMonthFilter] = useState<string>('Any');

  const [groups, setGroups] = useState<RecommendationGroups | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void apiRequest<TravelStyleCategory[]>('/api/destinations/styles')
      .then(setAllStyles)
      .catch(() => {});
  }, []);

  const loadRecommendations = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (selectedStyles.length > 0) params.set('styles', selectedStyles.join(','));
      if (budgetFilter !== 'all') params.set('budgetTier', budgetFilter);
      if (durationFilter !== 'any') params.set('duration', durationFilter);
      if (monthFilter !== 'Any') params.set('month', monthFilter);
      if (experienceFilter !== 'all') params.set('experience', experienceFilter);

      const data = await apiRequest<RecommendationGroups>(
        `/api/destinations/recommendations?${params.toString()}`,
      );
      setGroups(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load destination recommendations.');
    } finally {
      setLoading(false);
    }
  }, [selectedStyles, budgetFilter, durationFilter, monthFilter, experienceFilter]);

  useEffect(() => {
    void loadRecommendations();
  }, [loadRecommendations]);

  // Switch back to Matched For You when user tweaks preferences
  useEffect(() => {
    if (
      selectedStyles.length > 0 ||
      budgetFilter !== 'all' ||
      durationFilter !== 'any' ||
      experienceFilter !== 'all' ||
      monthFilter !== 'Any'
    ) {
      setActiveGroup('personalized');
    }
  }, [selectedStyles, budgetFilter, durationFilter, experienceFilter, monthFilter]);

  const displayedDestinations: Destination[] = groups ? groups[activeGroup] : [];

  return (
    <section
      id="find-next-adventure"
      className="py-16 bg-sand"
      aria-labelledby="find-adventure-heading"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-orange-brand flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              Personalized Discovery
            </p>
            <h2
              id="find-adventure-heading"
              className="font-display text-3xl sm:text-4xl font-bold text-pine mt-1.5"
            >
              Find Your Next Adventure
            </h2>
            <p className="text-slate text-sm mt-2 max-w-xl">
              Live destination recommendations tailored to your travel interests, INR budget, trip length, and season.
            </p>
          </div>
        </div>

        {/* Preference Filter Controls */}
        <div className="bg-white rounded-2xl border border-sand-border p-4 sm:p-5 shadow-card space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-pine">
              <SlidersHorizontal className="w-4 h-4 text-orange-brand" />
              Tune Recommendations
            </div>
            {(selectedStyles.length > 0 ||
              budgetFilter !== 'all' ||
              durationFilter !== 'any' ||
              experienceFilter !== 'all' ||
              monthFilter !== 'Any') && (
              <button
                type="button"
                onClick={() => {
                  setSelectedStyles([]);
                  setBudgetFilter('all');
                  setDurationFilter('any');
                  setExperienceFilter('all');
                  setMonthFilter('Any');
                }}
                className="text-xs font-semibold text-orange-brand hover:underline"
              >
                Reset all filters
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate mb-1">Budget Preference</label>
              <select
                value={budgetFilter}
                onChange={(e) => setBudgetFilter(e.target.value as PlannerBudgetTier | 'all')}
                className="w-full px-3 py-2.5 rounded-xl border border-sand-border bg-sand-soft text-sm text-ink outline-none focus:border-pine"
              >
                <option value="all">All Budgets</option>
                <option value="ultra-budget">Ultra Budget (Under ₹1,600/day)</option>
                <option value="budget">Budget Friendly (₹1,500–₹3,000/day)</option>
                <option value="moderate">Moderate (₹2,500–₹5,000/day)</option>
                <option value="comfort">Comfortable (₹5,000+/day)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate mb-1">Trip Duration</label>
              <select
                value={durationFilter}
                onChange={(e) => setDurationFilter(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-sand-border bg-sand-soft text-sm text-ink outline-none focus:border-pine"
              >
                <option value="any">Any Duration</option>
                <option value="2">Weekend Escape (2–3 days)</option>
                <option value="4">Short Holiday (4–5 days)</option>
                <option value="7">Weeklong Journey (6–8 days)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate mb-1">Travel Experience</label>
              <select
                value={experienceFilter}
                onChange={(e) =>
                  setExperienceFilter(
                    e.target.value as 'all' | 'first-timer' | 'offbeat' | 'solo' | 'family',
                  )
                }
                className="w-full px-3 py-2.5 rounded-xl border border-sand-border bg-sand-soft text-sm text-ink outline-none focus:border-pine"
              >
                <option value="all">All Experiences</option>
                <option value="first-timer">First-Time Traveller Friendly</option>
                <option value="offbeat">Offbeat / Hidden Gems</option>
                <option value="solo">Solo Friendly</option>
                <option value="family">Family & Group Ready</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate mb-1">Season / Month</label>
              <select
                value={monthFilter}
                onChange={(e) => setMonthFilter(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-sand-border bg-sand-soft text-sm text-ink outline-none focus:border-pine"
              >
                {MONTHS.map((m) => (
                  <option key={m} value={m}>
                    {m === 'Any' ? 'Any Month / Season' : `Best in ${m}`}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Quick interest filter toggle strip */}
          {allStyles.length > 0 && (
            <div className="pt-2 border-t border-sand-border/70">
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                <span className="text-xs font-semibold text-slate shrink-0 flex items-center gap-1">
                  <Filter className="w-3.5 h-3.5" />
                  Interests:
                </span>
                {allStyles.slice(0, 10).map((st) => {
                  const active = selectedStyles.includes(st.id);
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => toggleSelectedStyle(st.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors border ${
                        active
                          ? 'bg-pine text-white border-pine'
                          : 'bg-sand-soft text-ink border-sand-border hover:border-pine/40'
                      }`}
                    >
                      {st.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Grouped Collection Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {GROUP_TABS.map((tab) => {
            const active = activeGroup === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveGroup(tab.key)}
                className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-all border ${
                  active
                    ? 'bg-orange-brand text-white border-orange-brand shadow-orange'
                    : 'bg-white text-pine border-sand-border hover:border-pine/30'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Results grid */}
        {loading ? (
          <div className="py-16 text-center text-slate flex flex-col items-center gap-3">
            <Loader2 className="w-7 h-7 animate-spin text-orange-brand" />
            <p className="text-sm font-medium">Finding your best Indian destinations…</p>
          </div>
        ) : error ? (
          <div className="bg-white rounded-2xl border border-sand-border p-10 text-center space-y-3">
            <p className="text-sm text-error font-semibold">{error}</p>
            <button
              type="button"
              onClick={() => void loadRecommendations()}
              className="text-xs font-semibold text-pine underline"
            >
              Retry loading recommendations
            </button>
          </div>
        ) : displayedDestinations.length === 0 ? (
          <div className="bg-white rounded-2xl border border-sand-border p-10 text-center space-y-2">
            <Compass className="w-8 h-8 text-mist mx-auto" />
            <p className="text-sm font-semibold text-ink">No destinations matched these exact filters.</p>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {displayedDestinations.map((dest) => (
              <DestinationCard key={dest.id} destination={dest} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
