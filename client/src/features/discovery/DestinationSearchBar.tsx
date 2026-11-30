import {
  AlertCircle,
  ArrowRight,
  Compass,
  Loader2,
  LocateFixed,
  MapPin,
  Search,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Destination, DestinationSearchResult, ReverseGeocodeResult } from '@shared/types';
import { Button } from '@/components/ui/Button';
import { DestinationImage } from '@/components/ui/DestinationImage';
import { useLocation } from '@/context/LocationContext';
import { apiRequest } from '@/lib/api';

interface DestinationSearchBarProps {
  initialQuery?: string;
  placeholder?: string;
  ctaLabel?: string;
  onSelectDestination?: (destination: Destination) => void;
  onQuerySubmit?: (query: string) => void;
  onDetectedLocation?: (result: ReverseGeocodeResult) => void;
  showUseMyLocation?: boolean;
  className?: string;
  variant?: 'hero' | 'surface';
}

export function DestinationSearchBar({
  initialQuery = '',
  placeholder = 'Search Jaipur, Banaras, Hawa Mahal, Munnar, Goa…',
  ctaLabel = 'Explore',
  onSelectDestination,
  onQuerySubmit,
  onDetectedLocation,
  showUseMyLocation = true,
  className = '',
  variant = 'hero',
}: DestinationSearchBarProps) {
  const navigate = useNavigate();
  const { requestCurrentLocation, isLocating: locating, errorMessage: ctxLocError, dismissError } = useLocation();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [query, setQuery] = useState(initialQuery);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [liveSearchError, setLiveSearchError] = useState<string | null>(null);
  const [results, setResults] = useState<Destination[]>([]);
  const [hasLiveFallback, setHasLiveFallback] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  const fetchSuggestions = useCallback(async (searchTerm: string) => {
    setLoading(true);
    setError(null);
    setLiveSearchError(null);
    try {
      const data = await apiRequest<DestinationSearchResult>(
        `/api/destinations/search?q=${encodeURIComponent(searchTerm)}&limit=8`,
      );
      setResults(data.results);
      setHasLiveFallback(data.hasLiveFallback);
      setLiveSearchError(data.liveSearchError ?? null);
      setHighlightedIndex(-1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to search destinations right now.');
      setResults([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      void fetchSuggestions(query);
    }, 200);
    return () => window.clearTimeout(timer);
  }, [query, open, fetchSuggestions]);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const chooseDestination = (dest: Destination) => {
    setOpen(false);
    setLocationError(null);
    if (onSelectDestination) {
      onSelectDestination(dest);
      setQuery('');
    } else {
      navigate(`/explore/${dest.id}`);
    }
  };

  const handleUseMyLocation = async () => {
    setLocationError(null);
    dismissError();
    const detected = await requestCurrentLocation();
    if (!detected) {
      return;
    }
    if (onDetectedLocation) {
      onDetectedLocation({
        locality: detected.locality,
        city: detected.city,
        state: detected.state,
        displayName: detected.displayName,
        inIndia: detected.inIndia,
        coordinates: detected.coordinates,
        matchedDestination: detected.matchedDestination,
        provider: detected.source === 'gps' ? 'nominatim' : 'gps-only',
      });
    }
    if (!onSelectDestination) {
      setOpen(false);
      navigate('/explore');
    } else if (detected.inIndia) {
      setQuery(detected.city);
      setOpen(true);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (highlightedIndex >= 0 && results[highlightedIndex]) {
      chooseDestination(results[highlightedIndex]);
      return;
    }
    const trimmed = query.trim();
    if (onQuerySubmit) {
      setOpen(false);
      onQuerySubmit(trimmed);
      return;
    }
    if (results.length === 1 && trimmed.length >= 2) {
      chooseDestination(results[0]);
      return;
    }
    setOpen(false);
    navigate(trimmed ? `/explore?q=${encodeURIComponent(trimmed)}` : '/explore');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setOpen(true);
      return;
    }
    if (!open || results.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev + 1) % results.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev <= 0 ? results.length - 1 : prev - 1));
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  const wrapperClasses =
    variant === 'hero'
      ? 'bg-white/95 backdrop-blur-md rounded-2xl p-1.5 shadow-card-xl border border-white/60'
      : 'bg-white rounded-2xl p-1.5 shadow-card border border-sand-border focus-within:border-pine/50';

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <form onSubmit={handleSubmit} className={`flex items-center gap-1.5 sm:gap-2 ${wrapperClasses}`}>
        <div className="flex-1 flex items-center gap-2 pl-2.5 sm:pl-3 min-w-0">
          {loading ? (
            <Loader2 className="w-4 h-4 text-orange-brand animate-spin shrink-0" />
          ) : (
            <Search className="w-4 h-4 text-mist shrink-0" />
          )}
          <input
            type="text"
            role="combobox"
            aria-expanded={open}
            aria-autocomplete="list"
            aria-label="Search Indian destinations"
            placeholder={placeholder}
            value={query}
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setLocationError(null);
              setOpen(true);
            }}
            onKeyDown={handleKeyDown}
            className="flex-1 min-w-0 text-sm text-ink bg-transparent outline-none placeholder:text-mist py-2"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setHighlightedIndex(-1);
                if (onQuerySubmit) onQuerySubmit('');
              }}
              aria-label="Clear search"
              className="p-1.5 rounded-lg text-mist hover:text-ink hover:bg-sand-soft transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {showUseMyLocation && (
          <button
            type="button"
            onClick={() => void handleUseMyLocation()}
            disabled={locating}
            title="Detect my current location in India"
            aria-label="Use my current location"
            className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-semibold text-pine bg-sand-soft hover:bg-pine-50 border border-sand-border transition-colors shrink-0 disabled:opacity-60"
          >
            {locating ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-orange-brand" />
            ) : (
              <LocateFixed className="w-3.5 h-3.5 text-orange-brand" />
            )}
            <span className="hidden sm:inline">{locating ? 'Locating…' : 'Near me'}</span>
          </button>
        )}

        <Button type="submit" variant="orange" size="sm" className="shrink-0 whitespace-nowrap">
          {ctaLabel}
          <ArrowRight className="w-4 h-4" />
        </Button>
      </form>

      {(locationError || ctxLocError) && (
        <div
          role="status"
          className="mt-2 px-3.5 py-2 rounded-xl bg-white/95 border border-orange-brand/30 text-xs text-ink flex items-center justify-between gap-2 shadow-card"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="w-3.5 h-3.5 text-orange-brand shrink-0" />
            {locationError || ctxLocError}
          </span>
          <button
            type="button"
            onClick={() => {
              setLocationError(null);
              dismissError();
            }}
            aria-label="Dismiss location notice"
            className="text-mist hover:text-ink p-0.5"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Autocomplete dropdown */}
      {open && (
        <div
          role="listbox"
          className="absolute left-0 right-0 mt-2 bg-white rounded-2xl border border-sand-border shadow-card-xl z-50 overflow-hidden max-h-[380px] overflow-y-auto"
        >
          {loading && results.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-orange-brand" />
              Searching destinations across India…
            </div>
          ) : error ? (
            <div className="p-5 text-center space-y-2">
              <div className="inline-flex items-center gap-2 text-sm text-error font-medium">
                <AlertCircle className="w-4 h-4" />
                {error}
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => void fetchSuggestions(query)}
                  className="text-xs font-semibold text-pine underline hover:text-orange-brand"
                >
                  Try again
                </button>
              </div>
            </div>
          ) : results.length === 0 ? (
            <div className="p-6 text-center space-y-2">
              <Compass className="w-7 h-7 text-mist mx-auto" />
              <p className="text-sm font-semibold text-ink">
                No matching Indian destinations for “{query}”
              </p>
              <p className="text-xs text-slate max-w-sm mx-auto">
                {liveSearchError ||
                  'Try searching by city, state, hill station, beach, or landmark like “Kolkata”, “Darjeeling”, “Jaipur”, or “Munnar”.'}
              </p>
            </div>
          ) : (
            <div>
              <div className="px-4 py-2 bg-sand-soft border-b border-sand-border flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider text-slate">
                <span>
                  {query.trim()
                    ? `Suggestions for “${query.trim()}”`
                    : 'Popular Indian Destinations'}
                </span>
                {hasLiveFallback && (
                  <span className="text-pine">Includes Live India Search</span>
                )}
              </div>

              {liveSearchError && (
                <div className="px-4 py-1.5 bg-gold-soft/70 border-b border-sand-border text-[11px] text-pine flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 text-orange-dark shrink-0" />
                  <span>{liveSearchError}</span>
                </div>
              )}

              <ul className="divide-y divide-sand-border/60">
                {results.map((dest, idx) => {
                  const active = idx === highlightedIndex;
                  return (
                    <li key={dest.id}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={active}
                        onClick={() => chooseDestination(dest)}
                        onMouseEnter={() => setHighlightedIndex(idx)}
                        className={`w-full text-left px-3.5 py-2.5 flex items-center gap-3 transition-colors ${
                          active ? 'bg-sand-soft' : 'hover:bg-sand-soft/70'
                        }`}
                      >
                        <div className="w-12 h-12 rounded-xl overflow-hidden bg-pine-50 shrink-0">
                          <DestinationImage
                            src={dest.imageUrl}
                            alt={dest.name}
                            className="w-full h-full object-cover"
                            loading="eager"
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-semibold text-ink truncate">
                              {dest.name}
                            </p>
                            <span className="text-xs font-semibold text-orange-dark tabular-nums shrink-0">
                              ₹{dest.avgDailyBudgetMinINR.toLocaleString('en-IN')}+/day
                            </span>
                          </div>
                          <p className="text-xs text-slate flex items-center gap-1 mt-0.5 truncate">
                            <MapPin className="w-3 h-3 text-pine shrink-0" />
                            <span>{dest.state}</span>
                            <span className="text-mist">·</span>
                            <span className="truncate">{dest.tagline}</span>
                          </p>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
