import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  Loader2,
  LocateFixed,
  MapPin,
  Radio,
  RefreshCw,
  ShieldCheck,
  Square,
  X,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { useLocation } from '@/context/LocationContext';

interface LocationAccessPanelProps {
  variant?: 'full' | 'compact';
  title?: string;
  subtitle?: string;
  onLocationResolved?: (cityState: string) => void;
}

export function LocationAccessPanel({
  variant = 'full',
  title = 'Your Current Location & Live Map Access',
  subtitle = 'Share your real device location only when you choose to see nearby attractions, food spots, hotels, transit, and accurate distances.',
  onLocationResolved,
}: LocationAccessPanelProps) {
  const {
    location,
    status,
    permissionState,
    isLocating,
    isTrackingLive,
    errorMessage,
    geocodeWarning,
    requestCurrentLocation,
    refreshLocation,
    startLiveTracking,
    stopLiveTracking,
    setManualLocation,
    clearLocation,
    dismissError,
  } = useLocation();

  const [showManualInput, setShowManualInput] = useState(false);
  const [manualQuery, setManualQuery] = useState('');

  const handleUseCurrentLocation = async () => {
    const resolved = await requestCurrentLocation();
    if (resolved && onLocationResolved) {
      const label = [resolved.city, resolved.state].filter(Boolean).join(', ');
      onLocationResolved(label || resolved.displayName);
    }
  };

  const handleRefresh = async () => {
    const resolved = await refreshLocation();
    if (resolved && onLocationResolved) {
      const label = [resolved.city, resolved.state].filter(Boolean).join(', ');
      onLocationResolved(label || resolved.displayName);
    }
  };

  const handleManualSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!manualQuery.trim()) return;
    const resolved = await setManualLocation(manualQuery);
    if (resolved) {
      setManualQuery('');
      setShowManualInput(false);
      if (onLocationResolved) {
        const label = [resolved.city, resolved.state].filter(Boolean).join(', ');
        onLocationResolved(label || resolved.displayName);
      }
    }
  };

  const formattedLocationTitle = location
    ? [location.locality, location.city, location.state]
        .filter((part, idx, arr) => Boolean(part) && arr.indexOf(part) === idx)
        .join(', ')
    : '';

  const showInlineManualForm =
    showManualInput ||
    status === 'denied' ||
    status === 'unavailable' ||
    status === 'unsupported' ||
    status === 'insecure';

  return (
    <div className="bg-white rounded-2xl border border-sand-border p-4 sm:p-5 shadow-card space-y-3.5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
        <div className="space-y-1 flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-pine">
              <MapPin className="w-3.5 h-3.5 text-orange-brand" />
              {title}
            </span>

            {isTrackingLive && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-blue-600 text-white text-[11px] font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                Live Location Active
              </span>
            )}

            {location && !isTrackingLive && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-pine-50 text-pine text-[11px] font-semibold">
                <CheckCircle2 className="w-3 h-3" />
                {location.source === 'gps' ? 'GPS Connected' : 'Manual Location'}
              </span>
            )}
          </div>

          {!location ? (
            <p className="text-xs text-slate leading-relaxed">{subtitle}</p>
          ) : (
            <div className="space-y-0.5">
              <p className="text-sm sm:text-base font-bold text-pine truncate">
                {formattedLocationTitle || location.displayName}
              </p>
              <p className="text-xs text-slate flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="truncate max-w-xl">{location.displayName}</span>
                {location.accuracyMeters ? (
                  <span className="tabular-nums text-blue-700 font-medium">
                    · GPS ±{location.accuracyMeters}m
                  </span>
                ) : null}
                {!location.inIndia && (
                  <span className="text-orange-dark font-medium">
                    · Outside India (showing nearby places around your coordinates)
                  </span>
                )}
              </p>
            </div>
          )}
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            type="button"
            variant={location ? 'secondary' : 'orange'}
            size="sm"
            loading={isLocating}
            onClick={() => void handleUseCurrentLocation()}
          >
            <LocateFixed className="w-4 h-4" />
            {isLocating
              ? 'Detecting GPS…'
              : location
                ? 'Update GPS'
                : 'Use My Current Location'}
          </Button>

          {location && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={isLocating}
              onClick={() => void handleRefresh()}
              title="Refresh location and nearby places"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLocating ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          )}

          {!isTrackingLive ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={startLiveTracking}
              title="Enable continuous GPS tracking on the map"
            >
              <Radio className="w-3.5 h-3.5 text-blue-600" />
              {variant === 'compact' ? 'Live Track' : 'Start Live Tracking'}
            </Button>
          ) : (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={stopLiveTracking}
              className="border-red-300 text-red-700 hover:bg-red-50"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              Stop Tracking
            </Button>
          )}

          <button
            type="button"
            onClick={() => setShowManualInput((prev) => !prev)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-sand-border bg-sand-soft text-xs font-semibold text-pine hover:border-pine/40 transition-colors"
          >
            <Edit3 className="w-3.5 h-3.5" />
            {location ? 'Change' : 'Enter Manually'}
          </button>

          {location && (
            <button
              type="button"
              onClick={clearLocation}
              aria-label="Stop sharing location"
              title="Stop sharing location"
              className="p-1.5 rounded-xl border border-sand-border text-slate hover:text-error hover:bg-error-soft transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Privacy & permission reassurance */}
      {!location && !errorMessage && (
        <div className="flex items-start gap-2 text-[11px] text-slate bg-sand-soft rounded-xl px-3 py-2 border border-sand-border/80">
          <ShieldCheck className="w-4 h-4 text-pine shrink-0 mt-0.5" />
          <span>
            Privacy first: Safarly only requests browser GPS when you click above, never tracks in the background, and does not save your coordinate history.
            {permissionState === 'denied' &&
              ' (Browser permission is currently blocked — enable location in site settings or enter your city below.)'}
          </span>
        </div>
      )}

      {/* Reverse-geocode warning (GPS succeeded, address name failed) */}
      {geocodeWarning && (
        <div className="flex items-center justify-between gap-2 text-xs text-orange-dark bg-gold-soft/70 border border-gold-brand/40 rounded-xl px-3 py-2">
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {geocodeWarning}
          </span>
          <button
            type="button"
            onClick={dismissError}
            aria-label="Dismiss warning"
            className="p-0.5 hover:text-ink"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Error banner for denied / GPS off / timeout / unsupported / HTTPS / network */}
      {errorMessage && (
        <div
          role="alert"
          className="flex items-start justify-between gap-2 text-xs text-error bg-error-soft border border-error/25 rounded-xl px-3.5 py-2.5"
        >
          <span className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </span>
          <button
            type="button"
            onClick={dismissError}
            aria-label="Dismiss error"
            className="p-0.5 hover:text-ink shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Manual location entry fallback / override */}
      {showInlineManualForm && (
        <form onSubmit={handleManualSubmit} className="flex flex-col sm:flex-row gap-2 pt-1">
          <input
            type="text"
            value={manualQuery}
            onChange={(e) => setManualQuery(e.target.value)}
            placeholder="Enter city, neighbourhood, or landmark (e.g., Indiranagar Bengaluru, Jaipur, Mumbai)"
            aria-label="Enter location manually"
            className="flex-1 px-3.5 py-2 rounded-xl border border-sand-border bg-sand-soft text-xs sm:text-sm text-ink outline-none focus:border-pine focus:bg-white"
          />
          <div className="flex items-center gap-2">
            <Button type="submit" variant="primary" size="sm" disabled={isLocating || !manualQuery.trim()}>
              {isLocating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
              Set Location
            </Button>
            {showManualInput && (
              <button
                type="button"
                onClick={() => setShowManualInput(false)}
                className="text-xs font-semibold text-slate hover:text-ink px-2"
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      )}
    </div>
  );
}
