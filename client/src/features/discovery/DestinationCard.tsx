import { ArrowRight, Calendar, Heart, IndianRupee, MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Destination } from '@shared/types';
import { DestinationImage } from '@/components/ui/DestinationImage';
import { useProfile } from '@/context/ProfileContext';
import { useToast } from '@/context/ToastContext';

interface DestinationCardProps {
  destination: Destination;
  onSelectForPlan?: (destination: Destination) => void;
}

export function DestinationCard({ destination, onSelectForPlan }: DestinationCardProps) {
  const { savedDestinationIds, toggleSavedDestination } = useProfile();
  const { showToast } = useToast();
  const isSaved = savedDestinationIds.includes(destination.id);

  const handleToggleSave = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const nowSaved = await toggleSavedDestination(destination.id);
    showToast(
      nowSaved ? `Saved ${destination.name} to your wishlist` : `Removed ${destination.name} from saved places`,
      nowSaved ? 'success' : 'info',
    );
  };

  return (
    <article className="group bg-white rounded-2xl border border-sand-border overflow-hidden shadow-card hover:shadow-card-lg hover:border-pine/30 transition-all duration-300 flex flex-col">
      <Link to={`/explore/${destination.id}`} className="relative h-48 overflow-hidden block bg-pine-50">
        <DestinationImage
          src={destination.imageUrl}
          alt={`${destination.name}, ${destination.state}`}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-pine/80 via-pine/20 to-transparent" />

        {/* Region / Source marker */}
        <span className="absolute top-3 left-3 bg-white/95 backdrop-blur-sm text-pine text-xs font-semibold px-2.5 py-1 rounded-lg">
          {destination.region} India
        </span>

        {/* Bookmark button */}
        <button
          type="button"
          onClick={handleToggleSave}
          aria-label={isSaved ? `Unsave ${destination.name}` : `Save ${destination.name}`}
          className={`absolute top-3 right-3 w-10 h-10 rounded-full flex items-center justify-center backdrop-blur-sm transition-all ${
            isSaved
              ? 'bg-orange-brand text-white shadow-orange'
              : 'bg-white/90 text-pine hover:bg-white'
          }`}
        >
          <Heart className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
        </button>

        {/* Title overlay */}
        <div className="absolute bottom-0 left-0 right-0 p-4">
          <h3 className="font-display text-xl font-bold text-white leading-snug">{destination.name}</h3>
          <p className="text-xs text-white/80 flex items-center gap-1 mt-0.5">
            <MapPin className="w-3 h-3 shrink-0" />
            {destination.state}
          </p>
        </div>
      </Link>

      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
        <div className="space-y-2.5">
          <p className="text-sm text-slate line-clamp-2 leading-relaxed">{destination.tagline}</p>

          {/* Clean inline metadata without pill clutter */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink font-medium">
            <span className="inline-flex items-center gap-1 text-orange-dark font-semibold tabular-nums">
              <IndianRupee className="w-3 h-3" />
              ₹{destination.avgDailyBudgetMinINR.toLocaleString('en-IN')}–₹{destination.avgDailyBudgetMaxINR.toLocaleString('en-IN')}/day
            </span>
            <span className="text-mist" aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 text-slate">
              <Calendar className="w-3 h-3 text-pine" />
              {destination.bestMonths.slice(0, 3).join(', ')}
            </span>
          </div>

          {destination.highlights.length > 0 && (
            <p className="text-xs text-slate line-clamp-2">
              <span className="font-semibold text-pine">Top spots:</span>{' '}
              {destination.highlights.slice(0, 2).join(' · ')}
            </p>
          )}
        </div>

        <div className="pt-2 border-t border-sand-border flex items-center justify-between gap-2">
          <Link
            to={`/explore/${destination.id}`}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-pine hover:text-orange-brand transition-colors py-1"
          >
            Explore Destination
            <ArrowRight className="w-4 h-4" />
          </Link>
          {onSelectForPlan ? (
            <button
              type="button"
              onClick={() => onSelectForPlan(destination)}
              className="text-xs font-semibold text-orange-brand hover:text-orange-dark px-2.5 py-1.5 rounded-lg bg-orange-soft transition-colors whitespace-nowrap"
            >
              + Add to Trip
            </button>
          ) : (
            <Link
              to={`/plan?dest=${encodeURIComponent(destination.id)}`}
              className="text-xs font-semibold text-orange-brand hover:text-orange-dark px-2.5 py-1.5 rounded-lg bg-orange-soft transition-colors whitespace-nowrap"
            >
              Plan with AI
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}
