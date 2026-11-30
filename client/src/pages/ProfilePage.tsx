import { useEffect, useState, type FormEvent } from 'react';
import {
  Save,
  User as UserIcon,
  Wallet,
  Zap,
  Heart,
} from 'lucide-react';
import type { BudgetTier, TravelPace } from '@shared/types';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { useProfile } from '@/context/ProfileContext';
import { useToast } from '@/context/ToastContext';

const BUDGET_OPTIONS: { value: BudgetTier; label: string; hint: string; emoji: string }[] = [
  { value: 'budget', label: 'Budget-Friendly', hint: 'Hostels, public transit & local eats', emoji: '🎒' },
  { value: 'moderate', label: 'Moderate', hint: '3-star stays, trains & cozy cafes', emoji: '🏨' },
  { value: 'comfort', label: 'Comfort', hint: 'Boutique stays & private cabs', emoji: '✨' },
];

const PACE_OPTIONS: { value: TravelPace; label: string; hint: string; emoji: string }[] = [
  { value: 'relaxed', label: 'Relaxed', hint: '2–3 key stops a day with downtime', emoji: '🌅' },
  { value: 'balanced', label: 'Balanced', hint: 'Steady mix of sightseeing & rest', emoji: '⚖️' },
  { value: 'packed', label: 'Packed', hint: 'See as much as possible', emoji: '⚡' },
];

const INTEREST_OPTIONS = [
  'heritage',
  'food',
  'nature',
  'mountains',
  'beaches',
  'spiritual',
  'backpacking',
  'wildlife',
  'photography',
  'offbeat',
];

const INTEREST_EMOJI: Record<string, string> = {
  heritage: '🏛️',
  food: '🍛',
  nature: '🌿',
  mountains: '🏔️',
  beaches: '🏖️',
  spiritual: '🕌',
  backpacking: '🎒',
  wildlife: '🦁',
  photography: '📷',
  offbeat: '🗺️',
};

export function ProfilePage() {
  const { profile, profileLoading, updateUserProfile } = useProfile();
  const { showToast } = useToast();

  const [displayName, setDisplayName] = useState('');
  const [homeCity, setHomeCity] = useState('');
  const [budgetTier, setBudgetTier] = useState<BudgetTier>('budget');
  const [travelPace, setTravelPace] = useState<TravelPace>('balanced');
  const [interests, setInterests] = useState<string[]>(['heritage', 'food', 'nature']);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName || '');
      setHomeCity(profile.homeCity || '');
      setBudgetTier(profile.preferences.budgetTier);
      setTravelPace(profile.preferences.travelPace);
      setInterests(profile.preferences.interests);
    }
  }, [profile]);

  const toggleInterest = (tag: string) => {
    setInterests((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag],
    );
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) {
      showToast('Please enter your display name.', 'error');
      return;
    }

    setSaving(true);
    try {
      await updateUserProfile({
        displayName: displayName.trim(),
        homeCity: homeCity.trim(),
        preferences: {
          budgetTier,
          travelPace,
          interests,
        },
      });
      showToast('Profile and travel preferences saved.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save profile.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const initials = (displayName || 'T').slice(0, 2).toUpperCase();

  if (profileLoading) {
    return (
      <div className="min-h-screen bg-sand flex items-center justify-center">
        <div className="text-center space-y-4">
          <div className="w-12 h-12 rounded-full border-4 border-pine border-t-transparent animate-spin mx-auto" />
          <p className="text-sm text-slate">Loading your profile…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-sand">
      {/* Hero */}
      <div className="bg-pine relative overflow-hidden">
        <div
          className="absolute inset-0 opacity-10"
          style={{
            backgroundImage: `radial-gradient(circle at 30% 50%, #E6B85C 0%, transparent 50%),
              radial-gradient(circle at 80% 30%, #D87543 0%, transparent 40%)`,
          }}
        />
        <div className="relative max-w-3xl mx-auto px-4 sm:px-6 py-10 sm:py-14 text-center">
          {profile?.photoURL ? (
            <img
              src={profile.photoURL}
              alt={displayName || 'User avatar'}
              className="w-20 h-20 rounded-2xl object-cover ring-4 ring-gold-brand/30 mx-auto"
            />
          ) : (
            <div className="w-20 h-20 rounded-2xl bg-gold-brand/20 text-gold-brand flex items-center justify-center mx-auto font-display font-bold text-2xl ring-4 ring-gold-brand/20">
              {initials}
            </div>
          )}
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white mt-4">
            {displayName || 'Traveller'}
          </h1>
          <p className="text-sand/60 text-sm mt-1">{profile?.homeCity || 'India Traveller'}</p>
        </div>
      </div>

      {/* Form */}
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8">
        <form onSubmit={handleSave} className="space-y-6">
          {/* Personal Info */}
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-pine/10 flex items-center justify-center">
                  <UserIcon className="w-4 h-4 text-pine" />
                </div>
                <div>
                  <CardTitle className="text-base">Personal Information</CardTitle>
                  <CardDescription>How Safarly addresses you</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid sm:grid-cols-2 gap-4">
                <Input
                  label="Display name"
                  name="displayName"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Aarav Sharma"
                  disabled={saving}
                />
                <Input
                  label="Home city (optional)"
                  name="homeCity"
                  value={homeCity}
                  onChange={(e) => setHomeCity(e.target.value)}
                  placeholder="e.g., Pune, Bengaluru, Delhi"
                  helperText="Used as your default starting city when planning trips."
                  disabled={saving}
                />
              </div>
            </CardContent>
          </Card>

          {/* Budget Tier */}
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-orange-brand/10 flex items-center justify-center">
                  <Wallet className="w-4 h-4 text-orange-brand" />
                </div>
                <div>
                  <CardTitle className="text-base">Preferred Budget Tier</CardTitle>
                  <CardDescription>Sets the default spend level for AI itineraries</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid sm:grid-cols-3 gap-3">
                {BUDGET_OPTIONS.map((option) => {
                  const selected = budgetTier === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setBudgetTier(option.value)}
                      className={`text-left p-4 rounded-xl border-2 transition-all duration-200 ${
                        selected
                          ? 'border-orange-brand bg-orange-brand/5 ring-2 ring-orange-brand/20'
                          : 'border-sand-border bg-white hover:border-orange-brand/40 hover:bg-sand/50'
                      }`}
                    >
                      <span className="text-xl block mb-1.5">{option.emoji}</span>
                      <p className={`text-sm font-semibold ${selected ? 'text-orange-brand' : 'text-ink'}`}>
                        {option.label}
                      </p>
                      <p className="text-xs text-slate mt-0.5">{option.hint}</p>
                    </button>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* Travel Pace */}
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-pine/10 flex items-center justify-center">
                  <Zap className="w-4 h-4 text-pine" />
                </div>
                <div>
                  <CardTitle className="text-base">Default Travel Pace</CardTitle>
                  <CardDescription>How intensive do you like your trips?</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid sm:grid-cols-3 gap-3">
                {PACE_OPTIONS.map((option) => {
                  const selected = travelPace === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setTravelPace(option.value)}
                      className={`text-left p-4 rounded-xl border-2 transition-all duration-200 ${
                        selected
                          ? 'border-pine bg-pine/5 ring-2 ring-pine/20'
                          : 'border-sand-border bg-white hover:border-pine/40 hover:bg-sand/50'
                      }`}
                    >
                      <span className="text-xl block mb-1.5">{option.emoji}</span>
                      <p className={`text-sm font-semibold ${selected ? 'text-pine' : 'text-ink'}`}>
                        {option.label}
                      </p>
                      <p className="text-xs text-slate mt-0.5">{option.hint}</p>
                    </button>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* Interests */}
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-gold-brand/15 flex items-center justify-center">
                  <Heart className="w-4 h-4 text-gold-brand" />
                </div>
                <div>
                  <CardTitle className="text-base">Top Travel Interests</CardTitle>
                  <CardDescription>Select all that inspire your journeys</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-2">
                {INTEREST_OPTIONS.map((tag) => {
                  const active = interests.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleInterest(tag)}
                      className={`px-3.5 py-2 rounded-full text-sm font-medium capitalize border-2 transition-all duration-200 flex items-center gap-1.5 ${
                        active
                          ? 'bg-pine text-white border-pine shadow-sm'
                          : 'bg-white text-slate border-sand-border hover:border-pine/40 hover:text-ink'
                      }`}
                    >
                      <span>{INTEREST_EMOJI[tag]}</span>
                      {tag}
                    </button>
                  );
                })}
              </div>
              {interests.length === 0 && (
                <p className="text-xs text-slate mt-3">Pick at least one interest to help Safarly personalise destinations.</p>
              )}
            </CardContent>
          </Card>

          {/* Action Bar */}
          <div className="bg-white rounded-2xl border border-sand-border px-5 py-4 flex flex-wrap items-center justify-end gap-3">
            <Button
              type="submit"
              variant="orange"
              size="md"
              loading={saving}
              className="min-w-[160px]"
            >
              <Save className="w-4 h-4" />
              Save Preferences
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
