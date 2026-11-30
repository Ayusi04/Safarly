import { ArrowRight, Check, Pause, Play, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { TravelStyleCategory, TravelStyleId } from '@shared/types';
import { Button } from '@/components/ui/Button';
import { DestinationImage } from '@/components/ui/DestinationImage';
import { useProfile } from '@/context/ProfileContext';
import { apiRequest } from '@/lib/api';

interface ExploreByStyleMarqueeProps {
  onExploreInterests: (styles: TravelStyleId[]) => void;
}

export function ExploreByStyleMarquee({ onExploreInterests }: ExploreByStyleMarqueeProps) {
  const { selectedStyles, toggleSelectedStyle, setSelectedStyles } = useProfile();
  const [styles, setStyles] = useState<TravelStyleCategory[]>([]);
  const [isPaused, setIsPaused] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  const trackRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef({
    active: false,
    startX: 0,
    startScrollLeft: 0,
    moved: false,
  });

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    void apiRequest<TravelStyleCategory[]>('/api/destinations/styles')
      .then(setStyles)
      .catch(() => {
        // Silently retain empty if offline
      });
  }, []);

  // Smooth continuous auto-scroll using scrollLeft so manual drag & wheel scroll blend cleanly
  useEffect(() => {
    if (prefersReducedMotion || isPaused || isDragging || styles.length === 0) return;

    let rafId = 0;
    let lastTime = performance.now();
    const speedPxPerSec = 36;

    const tick = (now: number) => {
      const el = trackRef.current;
      if (el) {
        const dt = Math.min(0.05, (now - lastTime) / 1000);
        lastTime = now;
        el.scrollLeft += speedPxPerSec * dt;
        const halfWidth = el.scrollWidth / 2;
        if (halfWidth > 0 && el.scrollLeft >= halfWidth) {
          el.scrollLeft -= halfWidth;
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [prefersReducedMotion, isPaused, isDragging, styles.length]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = trackRef.current;
    if (!el) return;
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startScrollLeft: el.scrollLeft,
      moved: false,
    };
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.active || !trackRef.current) return;
    const dx = e.clientX - dragStateRef.current.startX;
    if (Math.abs(dx) > 6) {
      dragStateRef.current.moved = true;
    }
    trackRef.current.scrollLeft = dragStateRef.current.startScrollLeft - dx;
  };

  const handlePointerUp = () => {
    dragStateRef.current.active = false;
    setIsDragging(false);
  };

  const handleCardClick = (styleId: TravelStyleId) => {
    if (dragStateRef.current.moved) {
      dragStateRef.current.moved = false;
      return;
    }
    toggleSelectedStyle(styleId);
  };

  const displayList = styles.length > 0 ? [...styles, ...styles] : [];

  return (
    <section
      className="py-16 bg-white border-y border-sand-border overflow-hidden"
      aria-labelledby="explore-style-heading"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-orange-brand">
              Personalize your discovery
            </p>
            <h2
              id="explore-style-heading"
              className="font-display text-3xl sm:text-4xl font-bold text-pine mt-1.5"
            >
              Explore by Your Travel Style
            </h2>
            <p className="text-slate text-sm mt-2 max-w-xl">
              Select one or multiple interests below — drag or scroll anytime, hover to pause, then discover destinations tailored to your vibe.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setIsPaused((p) => !p)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-sand-border text-xs font-semibold text-pine hover:bg-sand-soft transition-colors whitespace-nowrap"
              aria-label={isPaused ? 'Resume auto-scroll' : 'Pause auto-scroll'}
            >
              {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              {isPaused ? 'Resume' : 'Pause'}
            </button>

            {selectedStyles.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedStyles([])}
                className="text-xs font-semibold text-slate hover:text-orange-brand underline px-1"
              >
                Clear ({selectedStyles.length})
              </button>
            )}

            <Button
              type="button"
              variant="orange"
              size="md"
              onClick={() => onExploreInterests(selectedStyles)}
              className="whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4" />
              Explore My Interests
              {selectedStyles.length > 0 ? ` (${selectedStyles.length})` : ''}
              <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </div>

      {/* Horizontal auto-scrolling + draggable marquee */}
      <div
        className="relative marquee-fade-mask"
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => {
          setIsPaused(false);
          handlePointerUp();
        }}
        onFocusCapture={() => setIsPaused(true)}
        onBlurCapture={() => setIsPaused(false)}
      >
        <div
          ref={trackRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`flex gap-4 overflow-x-auto no-scrollbar px-4 sm:px-8 py-2 select-none ${
            isDragging ? 'cursor-grabbing' : 'cursor-grab'
          }`}
        >
          {displayList.map((style, index) => {
            const isSelected = selectedStyles.includes(style.id);
            const isDuplicate = index >= styles.length;
            return (
              <button
                key={`${style.id}-${index}`}
                type="button"
                aria-pressed={isSelected}
                aria-hidden={isDuplicate ? true : undefined}
                tabIndex={isDuplicate ? -1 : 0}
                onClick={() => handleCardClick(style.id)}
                className={`group relative shrink-0 w-56 sm:w-64 h-72 rounded-2xl overflow-hidden text-left transition-all duration-200 border-2 ${
                  isSelected
                    ? 'border-orange-brand ring-4 ring-orange-brand/25 -translate-y-1 shadow-card-lg'
                    : 'border-transparent hover:border-pine/30 shadow-card'
                }`}
              >
                <DestinationImage
                  src={style.imageUrl}
                  alt={style.label}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 pointer-events-none"
                  loading="eager"
                />
                <div
                  className={`absolute inset-0 transition-colors ${
                    isSelected
                      ? 'bg-gradient-to-t from-pine/95 via-pine/45 to-orange-brand/20'
                      : 'bg-gradient-to-t from-pine/90 via-pine/30 to-transparent'
                  }`}
                />

                {/* Selection indicator */}
                <div
                  className={`absolute top-3 right-3 w-7 h-7 rounded-full flex items-center justify-center transition-all ${
                    isSelected
                      ? 'bg-orange-brand text-white scale-105 shadow-orange'
                      : 'bg-white/85 text-pine opacity-85 group-hover:opacity-100'
                  }`}
                >
                  {isSelected ? <Check className="w-4 h-4 stroke-[2.5]" /> : <span className="text-xs font-bold">+</span>}
                </div>

                <div className="absolute bottom-0 left-0 right-0 p-4">
                  <h3 className="font-display text-lg font-bold text-white leading-snug">
                    {style.label}
                  </h3>
                  <p className="text-xs text-white/80 mt-1 line-clamp-2">
                    {style.shortDescription}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected interests summary strip */}
      {selectedStyles.length > 0 && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-5 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs sm:text-sm text-pine font-medium">
            Selected styles:{' '}
            <span className="font-semibold text-orange-dark">
              {selectedStyles
                .map((id) => styles.find((s) => s.id === id)?.label ?? id)
                .join(' · ')}
            </span>
          </p>
          <button
            type="button"
            onClick={() => onExploreInterests(selectedStyles)}
            className="text-xs font-bold text-orange-brand hover:text-orange-dark inline-flex items-center gap-1"
          >
            Jump to matching destinations
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </section>
  );
}
