import {
  ArrowRight,
  CheckCircle2,
  Compass,
  IndianRupee,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { DestinationSearchBar } from '@/features/discovery/DestinationSearchBar';
import { ExploreByStyleMarquee } from '@/features/discovery/ExploreByStyleMarquee';
import { FindNextAdventureSection } from '@/features/discovery/FindNextAdventureSection';

const HERO_STATS = [
  { value: '38+', label: 'Curated India Hubs' },
  { value: '₹', label: 'Honest INR Budgets' },
  { value: '100% Free', label: 'No Subscriptions' },
];

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Discover & select destinations',
    description:
      'Search any Indian city, hill station, beach, or landmark. Pick your travel styles to surface tailored spots across India.',
    icon: Compass,
  },
  {
    step: '02',
    title: 'Build your AI smart itinerary',
    description:
      'Choose single or multi-city stops, group size, transport mode, and INR budget. Gemini builds day-by-day timings, transit & packing lists.',
    icon: Sparkles,
  },
  {
    step: '03',
    title: 'Travel with Journey Companion',
    description:
      'Follow Today’s Journey on an interactive map, track real spends, tick packing checklists, ask the AI companion, and tweak days anytime.',
    icon: Wallet,
  },
];

const BUDGET_HIGHLIGHTS = [
  {
    tier: 'Ultra Budget',
    range: '₹1,000–₹1,600/day',
    desc: 'Hostel dorms, state buses, sleeper trains & local dhabas',
  },
  {
    tier: 'Budget Friendly',
    range: '₹1,600–₹3,000/day',
    desc: 'Clean guesthouses, 3AC rail & popular street eats',
  },
  {
    tier: 'Moderate',
    range: '₹3,000–₹5,500/day',
    desc: 'Boutique stays, AC cabs & curated dining experiences',
  },
  {
    tier: 'Comfortable',
    range: '₹5,500–₹10,000+/day',
    desc: 'Heritage resorts, flights & private local transfers',
  },
];

export function LandingPage() {
  const handleExploreInterests = () => {
    const el = document.getElementById('find-next-adventure');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="overflow-x-hidden">
      {/* ── HERO ────────────────────────────────────────────── */}
      <section className="relative min-h-[88vh] flex items-end pb-14 md:pb-20 pt-20">
        <div className="absolute inset-0 z-0">
          <img
            src="/images/hero-himalayas.jpg"
            alt="Sunrise over Himalayan valley road in India"
            className="w-full h-full object-cover"
            loading="eager"
          />
          <div className="absolute inset-0 hero-overlay" />
          <div className="absolute inset-0 bg-gradient-to-b from-black/25 via-transparent to-transparent" />
        </div>

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
          <div className="max-w-3xl space-y-6">
            <Badge variant="white">
              <Sparkles className="w-3.5 h-3.5" />
              Discover More. Travel Smarter. Go Safarly.
            </Badge>

            <h1 className="font-display text-4xl sm:text-6xl md:text-7xl font-bold text-white leading-[1.06] tracking-tight">
              Explore India,<br />
              <span className="text-gold-brand">planned your way.</span>
            </h1>

            <p className="text-base sm:text-xl text-white/90 max-w-xl leading-relaxed">
              Your free, AI-first domestic travel companion across India — from live destination discovery
              to honest ₹ itineraries, packing lists, and on-trip guidance.
            </p>

            {/* Live Destination Search Bar with Autocomplete */}
            <DestinationSearchBar
              variant="hero"
              className="max-w-xl"
              placeholder="Search Jaipur, Banaras, Hawa Mahal, Munnar, Spiti…"
              ctaLabel="Search"
            />

            {/* Stats row */}
            <div className="flex flex-wrap items-center gap-6 sm:gap-8 pt-2">
              {HERO_STATS.map((stat) => (
                <div key={stat.label}>
                  <p className="text-xl sm:text-2xl font-bold text-white tabular-nums">{stat.value}</p>
                  <p className="text-xs text-white/70 font-medium">{stat.label}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-3 mt-8">
            <Link to="/plan">
              <Button variant="orange" size="lg">
                <Sparkles className="w-4 h-4" />
                Plan Your Trip with AI
                <ArrowRight className="w-4 h-4" />
              </Button>
            </Link>
            <Link to="/explore">
              <Button variant="outline-white" size="lg">
                Browse All Destinations
              </Button>
            </Link>
            <Link to="/dashboard">
              <Button variant="outline-white" size="lg">
                My Journey Dashboard
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* ── EXPLORE BY YOUR TRAVEL STYLE (ANIMATED MARQUEE) ── */}
      <ExploreByStyleMarquee onExploreInterests={handleExploreInterests} />

      {/* ── FIND YOUR NEXT ADVENTURE (PERSONALIZED DISCOVERY) ─ */}
      <FindNextAdventureSection />

      {/* ── HOW IT WORKS ────────────────────────────────────── */}
      <section className="py-16 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <Badge variant="pine">Free AI Travel Companion</Badge>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-pine mt-3">
              How Safarly works
            </h2>
            <p className="text-slate text-sm mt-2 max-w-md mx-auto">
              From “where should I go?” to a complete day-by-day ₹ itinerary and live trip companion
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {HOW_IT_WORKS.map((item, idx) => {
              const Icon = item.icon;
              return (
                <div key={item.step} className="relative group">
                  <Card className="h-full hover:border-pine/30 hover:shadow-card-lg transition-all duration-300">
                    <CardContent className="pt-6 space-y-4">
                      <div className="flex items-center justify-between">
                        <div className="w-12 h-12 rounded-2xl bg-pine flex items-center justify-center shadow-pine/20 shadow-md group-hover:scale-105 transition-transform duration-200">
                          <Icon className="w-6 h-6 text-gold-brand" />
                        </div>
                        <span className="font-display text-5xl font-bold text-sand-dark/50 leading-none">
                          {item.step}
                        </span>
                      </div>
                      <h3 className="font-display text-xl font-bold text-pine">{item.title}</h3>
                      <p className="text-sm text-slate leading-relaxed">{item.description}</p>
                    </CardContent>
                  </Card>
                  {idx < HOW_IT_WORKS.length - 1 && (
                    <div className="hidden md:flex absolute top-1/2 -right-3 z-10 -translate-y-1/2 w-6 h-6 rounded-full bg-orange-brand items-center justify-center shadow-orange">
                      <ArrowRight className="w-3 h-3 text-white" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── BUDGET HIGHLIGHTS ───────────────────────────────── */}
      <section className="py-16 bg-pine text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div className="space-y-6">
              <Badge variant="white">
                <IndianRupee className="w-3.5 h-3.5" />
                Honest INR planning
              </Badge>
              <h2 className="font-display text-3xl sm:text-4xl font-bold text-white leading-tight">
                Every rupee,<br />
                <span className="text-gold-brand">planned transparently.</span>
              </h2>
              <p className="text-white/75 leading-relaxed max-w-md">
                Safarly calculates transportation, stay, food, local travel, sightseeing tickets,
                activities, and emergency contingency — and flags if a budget target looks too tight.
              </p>
              <ul className="space-y-3">
                {[
                  'Full 7-category INR breakdown with per-person cost',
                  'Realistic warnings & money-saving adjustments if budget is tight',
                  'Log actual spends on the road inside My Journey Companion',
                  '100% free — no subscriptions, paywalls, or locked features',
                ].map((feat) => (
                  <li key={feat} className="flex items-center gap-3 text-sm text-white/85">
                    <CheckCircle2 className="w-5 h-5 text-gold-brand shrink-0" />
                    {feat}
                  </li>
                ))}
              </ul>
              <Link to="/plan">
                <Button variant="orange" size="lg">
                  Build My AI Itinerary
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
            </div>

            <div className="space-y-3.5">
              {BUDGET_HIGHLIGHTS.map((tier) => (
                <div
                  key={tier.tier}
                  className="bg-white/10 backdrop-blur-sm border border-white/15 rounded-2xl px-5 py-4 hover:bg-white/15 transition-colors"
                >
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <p className="font-bold text-white">{tier.tier}</p>
                      <p className="text-xs text-white/65 mt-0.5">{tier.desc}</p>
                    </div>
                    <span className="text-sm font-bold text-gold-brand tabular-nums text-right whitespace-nowrap">
                      {tier.range}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── FINAL CTA ───────────────────────────────────────── */}
      <section className="py-20 bg-sand">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 text-center space-y-6">
          <Badge variant="orange">Free for every Indian traveller</Badge>
          <h2 className="font-display text-4xl sm:text-5xl font-bold text-pine leading-tight">
            Discover more.<br />
            <span className="text-orange-brand">Travel smarter. Go Safarly.</span>
          </h2>
          <p className="text-slate leading-relaxed max-w-lg mx-auto">
            Ready to explore Himalayan passes, Kerala backwaters, Rajasthan forts, or quiet coastal coves?
            Launch the AI trip builder or open your saved journeys.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link to="/plan">
              <Button variant="orange" size="xl">
                <Sparkles className="w-5 h-5" />
                Plan a Trip Now
                <ArrowRight className="w-5 h-5" />
              </Button>
            </Link>
            <Link to="/dashboard">
              <Button variant="secondary" size="xl">
                Open My Dashboard
              </Button>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
