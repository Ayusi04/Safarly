import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Bot,
  CheckCircle2,
  ChevronRight,
  Clock,
  CloudSun,
  Coffee,
  Copy,
  ExternalLink,
  Heart,
  IndianRupee,
  Loader2,
  MapPin,
  Navigation,
  NotebookPen,
  PackageCheck,
  PhoneCall,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  SkipForward,
  Sparkles,
  Train,
  Trash2,
  Utensils,
  Wallet,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type {
  Activity,
  ActivityCategory,
  AssistantMessage,
  ChecklistCategory,
  ExpenseCategory,
  FullTripData,
  GeocodeLocationResult,
  TripStatus,
} from '@shared/types';
import { LocationAccessPanel } from '@/components/location/LocationAccessPanel';
import {
  buildGoogleMapsDirectionsLink,
  TripRouteMap,
  type MapStopMarker,
} from '@/components/map/TripRouteMap';
import { Button } from '@/components/ui/Button';
import { DestinationImage } from '@/components/ui/DestinationImage';
import { useLocation } from '@/context/LocationContext';
import { useToast } from '@/context/ToastContext';
import { apiRequest } from '@/lib/api';
import { haversineKmClient } from '@/lib/geolocation';
import { cacheFullTrip, fetchFullTrip, removeCachedTrip } from '@/lib/tripStorage';

type WorkspaceTab = 'itinerary' | 'transport' | 'budget' | 'checklist' | 'assistant' | 'notes-safety';

const TAB_ITEMS: { id: WorkspaceTab; label: string; icon: typeof Navigation }[] = [
  { id: 'itinerary', label: "Today's Journey & Plan", icon: Navigation },
  { id: 'transport', label: 'Transportation Guide', icon: Train },
  { id: 'budget', label: 'Budget & Expenses', icon: Wallet },
  { id: 'checklist', label: 'What to Carry', icon: PackageCheck },
  { id: 'assistant', label: 'AI Assistant', icon: Bot },
  { id: 'notes-safety', label: 'Notes & Safety', icon: ShieldAlert },
];

const QUICK_PROMPTS = [
  'Where can we eat affordably near today’s stops?',
  'What if it rains tomorrow — any indoor backups?',
  'How can we save ₹2,000 without missing the highlights?',
  'Best sunrise or sunset timing near our route?',
];

export function TripDetailPage() {
  const { tripId = '' } = useParams<{ tripId: string }>();
  const navigate = useNavigate();
  const { location: userLocation, isTrackingLive, stopLiveTracking } = useLocation();
  const { showToast } = useToast();

  const [data, setData] = useState<FullTripData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('itinerary');
  const [activeDayIndex, setActiveDayIndex] = useState(0);

  // Day regeneration, map selection & custom stop state
  const [selectedStopId, setSelectedStopId] = useState<string | null>(null);
  const [regeneratingDay, setRegeneratingDay] = useState(false);
  const [regenInstruction, setRegenInstruction] = useState('');
  const [showAddStop, setShowAddStop] = useState(false);
  const [addingStop, setAddingStop] = useState(false);
  const [newStopTitle, setNewStopTitle] = useState('');
  const [newStopPlace, setNewStopPlace] = useState('');
  const [newStopTime, setNewStopTime] = useState('04:30 PM');
  const [newStopCategory, setNewStopCategory] = useState<ActivityCategory>('sightseeing');
  const [newStopCost, setNewStopCost] = useState('200');

  // Budget & Expense state
  const [editingBudget, setEditingBudget] = useState(false);
  const [budgetDraft, setBudgetDraft] = useState('');
  const [expTitle, setExpTitle] = useState('');
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('food');
  const [expAmount, setExpAmount] = useState('');
  const [expDay, setExpDay] = useState('1');
  const [savingExpense, setSavingExpense] = useState(false);

  // Checklist state
  const [chkLabel, setChkLabel] = useState('');
  const [chkCategory, setChkCategory] = useState<ChecklistCategory>('clothing');

  // Notes state
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [noteCategory, setNoteCategory] = useState<'note' | 'saved-place' | 'memory'>('note');

  // AI Assistant state
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);

  const loadTrip = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const full = await fetchFullTrip(tripId);
      setData(full);
      setBudgetDraft(String(full.trip.targetBudgetINR));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load this trip.');
    } finally {
      setLoading(false);
    }
  }, [tripId]);

  useEffect(() => {
    void loadTrip();
  }, [loadTrip]);

  // Ensure live GPS tracking stops cleanly when leaving the trip tracking session
  useEffect(() => {
    return () => {
      stopLiveTracking();
    };
  }, [stopLiveTracking]);

  const syncData = (updated: FullTripData) => {
    setData(updated);
    cacheFullTrip(updated);
  };

  const activeDay = data?.days[activeDayIndex] ?? data?.days[0] ?? null;

  const dayMarkers: MapStopMarker[] = useMemo(() => {
    if (!activeDay) return [];
    const firstPendingId = activeDay.activities.find((a) => !a.visited && !a.skipped)?.id;
    return activeDay.activities
      .filter((a) => !a.skipped && a.coordinates)
      .map((a, idx) => ({
        id: a.id,
        label: a.placeName || a.title,
        subtitle: `${a.timeSlot} · ~₹${a.estimatedCostINR}`,
        coordinates: a.coordinates!,
        orderNumber: idx + 1,
        isActive: a.id === firstPendingId,
        imageUrl: a.imageUrl ?? null,
        description: a.description,
        locationLabel: a.locationLabel || a.placeName,
        category: a.category,
        estimatedTimeMinutes: a.durationMinutes,
        distanceFromPrevKm: a.distanceFromPrevKm,
        travelTimeFromPrevMin: a.travelTimeFromPrevMin,
        costLabel:
          a.estimatedCostINR > 0
            ? `~₹${a.estimatedCostINR.toLocaleString('en-IN')}`
            : 'Free',
        coordinatesVerified: a.verifiedStatus === 'verified-place',
      }));
  }, [activeDay]);

  const nextStop = useMemo(() => {
    if (!activeDay) return null;
    return activeDay.activities.find((a) => !a.visited && !a.skipped) ?? null;
  }, [activeDay]);

  if (loading) {
    return (
      <div className="min-h-screen bg-sand flex items-center justify-center">
        <div className="text-center space-y-3">
          <Loader2 className="w-8 h-8 animate-spin text-orange-brand mx-auto" />
          <p className="text-sm text-slate">Loading your Safarly Journey Companion…</p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-sand flex items-center justify-center px-4">
        <div className="max-w-md w-full bg-white rounded-2xl border border-sand-border p-8 text-center space-y-4">
          <h1 className="font-display text-2xl font-bold text-pine">Trip not found</h1>
          <p className="text-sm text-slate">{error || 'This itinerary could not be loaded.'}</p>
          <div className="flex justify-center gap-3">
            <Link to="/dashboard">
              <Button variant="secondary" size="sm">Back to Dashboard</Button>
            </Link>
            <Link to="/plan">
              <Button variant="orange" size="sm">Plan New AI Trip</Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const { trip, days, expenses, checklist, notes } = data;
  const remainingBudgetINR = trip.targetBudgetINR - trip.actualSpentINR;
  const completedChecklistCount = checklist.filter((c) => c.isCompleted).length;

  const updateTripMeta = async (patch: { status?: TripStatus; isFavourite?: boolean; targetBudgetINR?: number }) => {
    try {
      const updated = await apiRequest<FullTripData>(`/api/trips/${encodeURIComponent(trip.id)}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      syncData(updated);
      showToast('Trip updated.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update trip.', 'error');
    }
  };

  const handleDeleteTrip = async () => {
    try {
      await apiRequest(`/api/trips/${encodeURIComponent(trip.id)}`, { method: 'DELETE' });
      removeCachedTrip(trip.id);
      showToast('Trip removed from your workspace.', 'info');
      navigate('/dashboard');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete trip.', 'error');
    }
  };

  const patchDayActivities = async (dayId: string, nextActivities: Activity[]) => {
    try {
      const updated = await apiRequest<FullTripData>(
        `/api/trips/${encodeURIComponent(trip.id)}/days/${encodeURIComponent(dayId)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            activities: nextActivities.map((a, idx) => ({ ...a, order: idx + 1 })),
          }),
        },
      );
      syncData(updated);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save activity change.', 'error');
    }
  };

  const toggleVisited = (act: Activity) => {
    if (!activeDay) return;
    const next = activeDay.activities.map((a) =>
      a.id === act.id ? { ...a, visited: !a.visited, skipped: false } : a,
    );
    void patchDayActivities(activeDay.id, next);
  };

  const toggleSkipped = (act: Activity) => {
    if (!activeDay) return;
    const next = activeDay.activities.map((a) =>
      a.id === act.id ? { ...a, skipped: !a.skipped } : a,
    );
    void patchDayActivities(activeDay.id, next);
  };

  const moveActivity = (index: number, delta: -1 | 1) => {
    if (!activeDay) return;
    const target = index + delta;
    if (target < 0 || target >= activeDay.activities.length) return;
    const copy = [...activeDay.activities];
    const [removed] = copy.splice(index, 1);
    copy.splice(target, 0, removed);
    void patchDayActivities(activeDay.id, copy);
  };

  const handleAddCustomStop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDay || !newStopTitle.trim() || addingStop) return;
    setAddingStop(true);
    try {
      const placeQuery = (newStopPlace.trim() || newStopTitle.trim()).trim();
      let resolvedCoords: Activity['coordinates'] = null;
      let resolvedLabel: string | undefined;
      let resolvedName = placeQuery;
      let verifiedStatus: Activity['verifiedStatus'] = 'ai-estimate';

      try {
        const params = new URLSearchParams({ q: placeQuery });
        if (trip.centerCoordinates) {
          params.set('nearLat', String(trip.centerCoordinates.lat));
          params.set('nearLng', String(trip.centerCoordinates.lng));
          params.set('maxKm', '85');
        }
        const geo = await apiRequest<GeocodeLocationResult>(
          `/api/destinations/geocode?${params.toString()}`,
        );
        if (geo?.coordinates) {
          resolvedCoords = geo.coordinates;
          resolvedLabel = geo.displayName || undefined;
          resolvedName = geo.placeName || placeQuery;
          verifiedStatus = 'verified-place';
        }
      } catch {
        // Leave coordinates null rather than assigning unverified coordinates
      }

      const customAct: Activity = {
        id: `act-custom-${Date.now()}`,
        order: activeDay.activities.length + 1,
        timeSlot: newStopTime || '05:00 PM',
        title: newStopTitle.trim(),
        placeName: resolvedName,
        locationLabel: resolvedLabel,
        category: newStopCategory,
        description: 'Custom stop added in Journey Companion.',
        durationMinutes: 60,
        estimatedCostINR: Number.parseInt(newStopCost, 10) || 0,
        coordinates: resolvedCoords,
        visited: false,
        skipped: false,
        verifiedStatus,
      };
      await patchDayActivities(activeDay.id, [...activeDay.activities, customAct]);
      setNewStopTitle('');
      setNewStopPlace('');
      setShowAddStop(false);
      if (resolvedCoords) {
        setSelectedStopId(customAct.id);
        showToast('Added verified stop and pinned it on the route map.', 'success');
      } else {
        showToast(
          'Added stop to itinerary (exact map coordinates not found for this label).',
          'info',
        );
      }
    } finally {
      setAddingStop(false);
    }
  };

  const handleRegenerateDay = async () => {
    if (!activeDay) return;
    setRegeneratingDay(true);
    try {
      const updated = await apiRequest<FullTripData>(
        `/api/trips/${encodeURIComponent(trip.id)}/days/${encodeURIComponent(activeDay.id)}/regenerate`,
        {
          method: 'POST',
          body: JSON.stringify({
            instruction:
              regenInstruction.trim() ||
              'Refresh this day with relaxed timings, minimal travel, and budget-friendly spots.',
          }),
        },
      );
      syncData(updated);
      setRegenInstruction('');
      showToast(`Day ${activeDay.dayNumber} updated with AI.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to regenerate day.', 'error');
    } finally {
      setRegeneratingDay(false);
    }
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number.parseFloat(expAmount);
    if (!expTitle.trim() || !Number.isFinite(amt) || amt <= 0) {
      showToast('Enter an expense description and valid INR amount.', 'error');
      return;
    }
    setSavingExpense(true);
    try {
      const updated = await apiRequest<FullTripData>(
        `/api/trips/${encodeURIComponent(trip.id)}/expenses`,
        {
          method: 'POST',
          body: JSON.stringify({
            title: expTitle.trim(),
            category: expCategory,
            amountINR: amt,
            dayNumber: Number.parseInt(expDay, 10) || null,
          }),
        },
      );
      syncData(updated);
      setExpTitle('');
      setExpAmount('');
      showToast('Expense logged.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not log expense.', 'error');
    } finally {
      setSavingExpense(false);
    }
  };

  const handleDeleteExpense = async (expenseId: string) => {
    try {
      const updated = await apiRequest<FullTripData>(
        `/api/trips/${encodeURIComponent(trip.id)}/expenses/${encodeURIComponent(expenseId)}`,
        { method: 'DELETE' },
      );
      syncData(updated);
    } catch {
      showToast('Could not remove expense.', 'error');
    }
  };

  const handleToggleChecklist = async (itemId: string, nextCompleted: boolean) => {
    try {
      const updated = await apiRequest<FullTripData>(
        `/api/trips/${encodeURIComponent(trip.id)}/checklist/${encodeURIComponent(itemId)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ isCompleted: nextCompleted }),
        },
      );
      syncData(updated);
    } catch {
      showToast('Could not update checklist item.', 'error');
    }
  };

  const handleAddChecklistItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chkLabel.trim()) return;
    try {
      const updated = await apiRequest<FullTripData>(
        `/api/trips/${encodeURIComponent(trip.id)}/checklist`,
        {
          method: 'POST',
          body: JSON.stringify({ label: chkLabel.trim(), category: chkCategory }),
        },
      );
      syncData(updated);
      setChkLabel('');
    } catch {
      showToast('Could not add checklist item.', 'error');
    }
  };

  const handleDeleteChecklistItem = async (itemId: string) => {
    try {
      const updated = await apiRequest<FullTripData>(
        `/api/trips/${encodeURIComponent(trip.id)}/checklist/${encodeURIComponent(itemId)}`,
        { method: 'DELETE' },
      );
      syncData(updated);
    } catch {
      showToast('Could not delete checklist item.', 'error');
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim() || !noteContent.trim()) return;
    try {
      const updated = await apiRequest<FullTripData>(
        `/api/trips/${encodeURIComponent(trip.id)}/notes`,
        {
          method: 'POST',
          body: JSON.stringify({
            title: noteTitle.trim(),
            content: noteContent.trim(),
            category: noteCategory,
          }),
        },
      );
      syncData(updated);
      setNoteTitle('');
      setNoteContent('');
      showToast('Saved to trip notes.', 'success');
    } catch {
      showToast('Could not save note.', 'error');
    }
  };

  const handleDeleteNote = async (noteId: string) => {
    try {
      const updated = await apiRequest<FullTripData>(
        `/api/trips/${encodeURIComponent(trip.id)}/notes/${encodeURIComponent(noteId)}`,
        { method: 'DELETE' },
      );
      syncData(updated);
    } catch {
      showToast('Could not delete note.', 'error');
    }
  };

  const sendAssistantMessage = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed) return;
    const userMsg: AssistantMessage = {
      id: `msg-${Date.now()}`,
      role: 'user',
      content: trimmed,
      createdAt: new Date().toISOString(),
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setChatInput('');
    setChatLoading(true);
    try {
      const res = await apiRequest<{ reply: string; suggestedActions: string[] }>(
        `/api/trips/${encodeURIComponent(trip.id)}/assistant`,
        {
          method: 'POST',
          body: JSON.stringify({ question: trimmed, history: messages }),
        },
      );
      setMessages((prev) => [
        ...prev,
        {
          id: `msg-ai-${Date.now()}`,
          role: 'assistant',
          content: res.reply,
          suggestedActions: res.suggestedActions,
          createdAt: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'AI assistant is unavailable right now.';
      setMessages((prev) => [
        ...prev,
        {
          id: `msg-err-${Date.now()}`,
          role: 'assistant',
          content: `Could not fetch AI response: ${errMsg}`,
          createdAt: new Date().toISOString(),
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  const handleCopyShareSummary = async () => {
    const summaryText = [
      `Safarly Trip Summary: ${trip.title}`,
      `Destinations: ${trip.destinationName}`,
      `Dates: ${trip.startDate} to ${trip.endDate} (${trip.durationDays} days)`,
      `Travellers: ${trip.travellersCount} (${trip.travellerType})`,
      `Planned Stops:`,
      ...days.map(
        (d) =>
          `Day ${d.dayNumber} (${d.theme}): ${d.activities
            .filter((a) => !a.skipped)
            .map((a) => a.placeName)
            .join(', ')}`,
      ),
    ].join('\n');
    try {
      await navigator.clipboard.writeText(summaryText);
      showToast('Trip summary copied — share with family or trusted contacts.', 'success');
    } catch {
      showToast('Unable to copy automatically; check browser permissions.', 'error');
    }
  };

  const b = trip.estimatedBreakdown;

  return (
    <div className="min-h-screen bg-sand pb-16">
      {/* Top Banner */}
      <section className="relative bg-pine text-white py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-white/80 hover:text-gold-brand"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to My Dashboard
            </Link>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Trip status"
                value={trip.status}
                onChange={(e) => void updateTripMeta({ status: e.target.value as TripStatus })}
                className="px-3 py-1.5 rounded-xl bg-white/15 text-white text-xs font-semibold border border-white/20 outline-none"
              >
                <option value="upcoming" className="text-ink">Upcoming Trip</option>
                <option value="current" className="text-ink">Current / Active Journey</option>
                <option value="completed" className="text-ink">Completed Trip</option>
                <option value="planning" className="text-ink">Draft / Planning</option>
              </select>

              <button
                type="button"
                onClick={() => void updateTripMeta({ isFavourite: !trip.isFavourite })}
                className={`p-2 rounded-xl border transition-colors ${
                  trip.isFavourite
                    ? 'bg-orange-brand border-orange-brand text-white'
                    : 'bg-white/10 border-white/20 text-white hover:bg-white/20'
                }`}
                aria-label="Toggle favourite trip"
              >
                <Heart className={`w-4 h-4 ${trip.isFavourite ? 'fill-current' : ''}`} />
              </button>

              <button
                type="button"
                onClick={() => void handleCopyShareSummary()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 border border-white/20 text-xs font-semibold hover:bg-white/20"
              >
                <Copy className="w-3.5 h-3.5" />
                Share Summary
              </button>

              <button
                type="button"
                onClick={() => void handleDeleteTrip()}
                className="p-2 rounded-xl bg-white/10 border border-white/20 text-white/80 hover:text-white hover:bg-error/70 transition-colors"
                aria-label="Delete trip"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-2xl overflow-hidden shrink-0 hidden sm:block ring-2 ring-gold-brand/40">
                <DestinationImage
                  src={trip.coverImageUrl}
                  alt={trip.destinationName}
                  className="w-full h-full object-cover"
                />
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-gold-brand">
                  {trip.originCity ? `From ${trip.originCity} · ` : ''}
                  {trip.durationDays} Days · {trip.travellersCount} Traveller{trip.travellersCount > 1 ? 's' : ''}
                </p>
                <h1 className="font-display text-2xl sm:text-4xl font-bold text-white mt-0.5">
                  {trip.title}
                </h1>
                <p className="text-xs sm:text-sm text-white/75 mt-1">
                  {trip.destinationName} · {trip.startDate} to {trip.endDate}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-5 bg-white/10 rounded-2xl px-4 py-3 border border-white/15">
              <div>
                <p className="text-[11px] text-white/70 uppercase tracking-wider">Est. Total</p>
                <p className="font-display text-xl font-bold text-gold-brand tabular-nums">
                  ₹{trip.estimatedTotalINR.toLocaleString('en-IN')}
                </p>
              </div>
              <div className="h-8 w-px bg-white/15" />
              <div>
                <p className="text-[11px] text-white/70 uppercase tracking-wider">Spent</p>
                <p className="font-display text-xl font-bold text-white tabular-nums">
                  ₹{trip.actualSpentINR.toLocaleString('en-IN')}
                </p>
              </div>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pt-2">
            {TAB_ITEMS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-all ${
                    active
                      ? 'bg-orange-brand text-white shadow-orange'
                      : 'bg-white/10 text-white/80 hover:bg-white/20'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
        {/* TAB 1: ITINERARY & TODAY'S JOURNEY */}
        {activeTab === 'itinerary' && activeDay && (
          <div className="space-y-6">
            {/* Today's Journey Companion Banner */}
            {nextStop && (
              <div className="bg-white rounded-2xl border-2 border-orange-brand/30 p-5 shadow-card flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-xs font-bold uppercase tracking-widest text-orange-brand flex items-center gap-1.5">
                    <Navigation className="w-3.5 h-3.5" />
                    Today’s Journey — Next Planned Stop (Day {activeDay.dayNumber})
                  </p>
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-pine">
                    {nextStop.title} · <span className="text-orange-dark">{nextStop.placeName}</span>
                  </h2>
                  <p className="text-xs sm:text-sm text-slate">
                    Scheduled {nextStop.timeSlot} · ~{nextStop.durationMinutes} min
                    {nextStop.travelTimeFromPrevMin ? ` · ~${nextStop.travelTimeFromPrevMin} min transit` : ''}
                    {nextStop.distanceFromPrevKm ? ` (${nextStop.distanceFromPrevKm} km)` : ''}
                    {userLocation && nextStop.coordinates
                      ? ` · ${haversineKmClient(userLocation.coordinates, nextStop.coordinates)} km from you`
                      : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  {nextStop.coordinates && (
                    <a
                      href={buildGoogleMapsDirectionsLink(nextStop.coordinates)}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <Button variant="secondary" size="sm">
                        <ExternalLink className="w-4 h-4" />
                        Navigate in Google Maps
                      </Button>
                    </a>
                  )}
                  <Button variant="orange" size="sm" onClick={() => toggleVisited(nextStop)}>
                    <CheckCircle2 className="w-4 h-4" />
                    Mark Visited
                  </Button>
                </div>
              </div>
            )}

            {/* Day selector pills */}
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              {days.map((d, idx) => {
                const active = idx === activeDayIndex;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => {
                      setActiveDayIndex(idx);
                      setSelectedStopId(null);
                    }}
                    className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap border transition-all ${
                      active
                        ? 'bg-pine text-white border-pine shadow-card'
                        : 'bg-white text-pine border-sand-border hover:border-pine/30'
                    }`}
                  >
                    Day {d.dayNumber} · {d.date}
                  </button>
                );
              })}
            </div>

            <div className="grid lg:grid-cols-3 gap-6">
              {/* Day Timeline */}
              <div className="lg:col-span-2 space-y-4">
                <div className="bg-white rounded-2xl border border-sand-border p-5 shadow-card space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-sand-border pb-4">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-orange-brand">
                        Day {activeDay.dayNumber} Theme
                      </p>
                      <h3 className="font-display text-xl sm:text-2xl font-bold text-pine mt-0.5">
                        {activeDay.theme}
                      </h3>
                      {activeDay.summary && (
                        <p className="text-xs sm:text-sm text-slate mt-1">{activeDay.summary}</p>
                      )}
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-slate">Est. day spend</p>
                      <p className="font-display text-lg font-bold text-pine tabular-nums">
                        ₹{activeDay.estimatedDayCostINR.toLocaleString('en-IN')}
                      </p>
                    </div>
                  </div>

                  {/* Activity cards */}
                  <div className="space-y-3">
                    {activeDay.activities.map((act, idx) => {
                      const isMapSelected = selectedStopId === act.id;
                      return (
                        <div
                          key={act.id}
                          className={`rounded-2xl border p-4 transition-all ${
                            act.skipped
                              ? 'bg-sand-soft/60 border-sand-border opacity-55'
                              : isMapSelected
                                ? 'bg-orange-soft/35 border-orange-brand ring-1 ring-orange-brand/30'
                                : act.visited
                                  ? 'bg-pine-50/50 border-pine/30'
                                  : 'bg-white border-sand-border'
                          }`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="flex items-start gap-3 flex-1 min-w-0">
                              <span
                                className={`w-7 h-7 rounded-full text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums ${
                                  act.visited
                                    ? 'bg-pine text-gold-brand'
                                    : isMapSelected
                                      ? 'bg-orange-brand text-white'
                                      : 'bg-orange-soft text-orange-dark'
                                }`}
                              >
                                {act.visited ? '✓' : idx + 1}
                              </span>

                              <div className="space-y-1 flex-1 min-w-0">
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                                  <span className="font-bold text-pine">{act.timeSlot}</span>
                                  <span className="text-mist">·</span>
                                  <span className="capitalize font-semibold text-orange-dark">
                                    {act.category}
                                  </span>
                                  <span className="text-mist">·</span>
                                  <span className="text-slate tabular-nums">
                                    {act.durationMinutes} min
                                  </span>
                                  {act.distanceFromPrevKm ? (
                                    <>
                                      <span className="text-mist">·</span>
                                      <span className="text-slate tabular-nums">
                                        +{act.distanceFromPrevKm} km ({act.travelTimeFromPrevMin ?? 15} min)
                                      </span>
                                    </>
                                  ) : null}
                                  {userLocation && act.coordinates && !act.skipped ? (
                                    <>
                                      <span className="text-mist">·</span>
                                      <span className="text-blue-700 font-semibold tabular-nums">
                                        {haversineKmClient(userLocation.coordinates, act.coordinates)} km from you
                                      </span>
                                    </>
                                  ) : null}
                                  <span
                                    className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                                      act.verifiedStatus === 'verified-place'
                                        ? 'bg-pine-50 text-pine'
                                        : 'bg-sand-soft text-slate'
                                    }`}
                                  >
                                    {act.verifiedStatus === 'verified-place'
                                      ? 'Verified location'
                                      : 'AI suggestion'}
                                  </span>
                                </div>

                                <h4
                                  className={`font-semibold text-base text-ink ${
                                    act.skipped ? 'line-through' : ''
                                  }`}
                                >
                                  {act.title} — <span className="text-pine">{act.placeName}</span>
                                </h4>

                                {act.locationLabel && act.locationLabel !== act.placeName && (
                                  <p className="text-[11px] text-slate flex items-center gap-1">
                                    <MapPin className="w-3 h-3 text-orange-brand shrink-0" />
                                    {act.locationLabel}
                                  </p>
                                )}

                                <p className="text-xs sm:text-sm text-slate leading-relaxed">
                                  {act.description}
                                </p>

                              {act.breakNote && (
                                <p className="text-xs text-pine font-medium flex items-center gap-1.5 pt-0.5">
                                  <Coffee className="w-3.5 h-3.5 text-orange-brand shrink-0" />
                                  Break / Meal: {act.breakNote}
                                </p>
                              )}

                              {act.tips && (
                                <p className="text-xs text-slate italic pt-0.5">Tip: {act.tips}</p>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-col items-end gap-2 shrink-0">
                            <span className="text-xs font-bold text-pine tabular-nums">
                              {act.estimatedCostINR > 0
                                ? `~₹${act.estimatedCostINR.toLocaleString('en-IN')}`
                                : 'Free'}
                            </span>

                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => toggleVisited(act)}
                                title={act.visited ? 'Mark unvisited' : 'Mark visited'}
                                className={`p-1.5 rounded-lg border text-xs transition-colors ${
                                  act.visited
                                    ? 'bg-pine text-white border-pine'
                                    : 'border-sand-border text-slate hover:text-pine'
                                }`}
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleSkipped(act)}
                                title={act.skipped ? 'Restore stop' : 'Skip stop'}
                                className="p-1.5 rounded-lg border border-sand-border text-slate hover:text-orange-brand"
                              >
                                <SkipForward className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => moveActivity(idx, -1)}
                                disabled={idx === 0}
                                title="Move earlier"
                                className="p-1.5 rounded-lg border border-sand-border text-slate hover:text-pine disabled:opacity-30"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => moveActivity(idx, 1)}
                                disabled={idx === activeDay.activities.length - 1}
                                title="Move later"
                                className="p-1.5 rounded-lg border border-sand-border text-slate hover:text-pine disabled:opacity-30"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                              {act.coordinates && !act.skipped && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSelectedStopId((prev) => (prev === act.id ? null : act.id))
                                  }
                                  title="Focus stop on map"
                                  className={`p-1.5 rounded-lg border transition-colors ${
                                    isMapSelected
                                      ? 'bg-orange-brand text-white border-orange-brand'
                                      : 'border-sand-border text-pine hover:bg-sand-soft'
                                  }`}
                                >
                                  <MapPin className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {act.coordinates && (
                                <a
                                  href={buildGoogleMapsDirectionsLink(act.coordinates)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title="Open directions in Google Maps"
                                  className="p-1.5 rounded-lg border border-sand-border text-orange-brand hover:bg-orange-soft"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                      );
                    })}
                  </div>

                  {/* Smart Modifications Bar */}
                  <div className="pt-4 border-t border-sand-border space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setShowAddStop((s) => !s)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-pine hover:text-orange-brand"
                      >
                        <Plus className="w-4 h-4" />
                        Add a custom place to Day {activeDay.dayNumber}
                      </button>
                    </div>

                    {showAddStop && (
                      <form
                        onSubmit={handleAddCustomStop}
                        className="grid sm:grid-cols-4 gap-2.5 bg-sand-soft p-3.5 rounded-xl border border-sand-border"
                      >
                        <input
                          type="text"
                          required
                          placeholder="Activity title"
                          value={newStopTitle}
                          onChange={(e) => setNewStopTitle(e.target.value)}
                          className="px-3 py-2 rounded-lg border border-sand-border bg-white text-xs"
                        />
                        <input
                          type="text"
                          placeholder="Place / neighbourhood"
                          value={newStopPlace}
                          onChange={(e) => setNewStopPlace(e.target.value)}
                          className="px-3 py-2 rounded-lg border border-sand-border bg-white text-xs"
                        />
                        <input
                          type="text"
                          placeholder="Time (e.g., 05:00 PM)"
                          value={newStopTime}
                          onChange={(e) => setNewStopTime(e.target.value)}
                          className="px-3 py-2 rounded-lg border border-sand-border bg-white text-xs"
                        />
                        <div className="flex gap-2">
                          <select
                            value={newStopCategory}
                            onChange={(e) => setNewStopCategory(e.target.value as ActivityCategory)}
                            className="px-2 py-2 rounded-lg border border-sand-border bg-white text-xs flex-1"
                          >
                            <option value="sightseeing">Sightseeing</option>
                            <option value="food">Food</option>
                            <option value="shopping">Shopping</option>
                            <option value="leisure">Relaxation</option>
                          </select>
                          <input
                            type="number"
                            min={0}
                            value={newStopCost}
                            onChange={(e) => setNewStopCost(e.target.value)}
                            className="w-20 px-2 py-2 rounded-lg border border-sand-border bg-white text-xs tabular-nums"
                            placeholder="₹"
                          />
                          <Button type="submit" variant="orange" size="sm" loading={addingStop}>
                            Add
                          </Button>
                        </div>
                      </form>
                    )}

                    {/* Regenerate Day with AI */}
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={regenInstruction}
                        onChange={(e) => setRegenInstruction(e.target.value)}
                        placeholder={`Want changes for Day ${activeDay.dayNumber}? e.g., "Make it more relaxed with street food"`}
                        className="flex-1 px-3.5 py-2.5 rounded-xl border border-sand-border bg-sand-soft text-xs sm:text-sm outline-none focus:border-pine"
                      />
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        loading={regeneratingDay}
                        onClick={() => void handleRegenerateDay()}
                        className="whitespace-nowrap"
                      >
                        <RefreshCw className="w-4 h-4" />
                        Regenerate Day with AI
                      </Button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Column: Interactive Route Map & Live GPS Tracking */}
              <div className="space-y-4">
                <h3 className="font-display text-xl font-bold text-pine flex items-center gap-2">
                  <MapPin className="w-5 h-5 text-orange-brand" />
                  Day {activeDay.dayNumber} Route Map
                </h3>
                <TripRouteMap
                  center={
                    dayMarkers[0]?.coordinates ??
                    trip.centerCoordinates ?? { lat: 20.5937, lng: 78.9629 }
                  }
                  markers={dayMarkers}
                  userLocation={
                    userLocation
                      ? {
                          coordinates: userLocation.coordinates,
                          accuracyMeters: userLocation.accuracyMeters,
                          label: [userLocation.locality, userLocation.city].filter(Boolean).join(', '),
                          isTrackingLive,
                        }
                      : null
                  }
                  heightClassName="h-80 sm:h-96"
                  selectedMarkerId={selectedStopId}
                  onSelectMarker={(marker) => setSelectedStopId(marker ? marker.id : null)}
                />
                <LocationAccessPanel
                  variant="compact"
                  title="Live GPS Companion"
                  subtitle="Turn on GPS or live tracking to see your blue dot alongside today’s itinerary stops and live distances."
                />
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: TRANSPORTATION GUIDE */}
        {activeTab === 'transport' && (
          <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-sand-border p-6 shadow-card space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-2xl font-bold text-pine">
                  Transportation Guide ({trip.originCity || 'Origin'} → {trip.destinationName})
                </h2>
                <span className="text-xs font-semibold text-slate">
                  Verified corridors vs estimated fares marked clearly
                </span>
              </div>
              <p className="text-sm text-slate leading-relaxed">
                {trip.transportationGuide?.overview ||
                  'Compare intercity rail, bus, flight, and local transit options below.'}
              </p>

              <div className="grid md:grid-cols-2 gap-4 pt-2">
                {(trip.transportationGuide?.gettingThere ?? []).map((opt, idx) => (
                  <div
                    key={`${opt.mode}-${idx}`}
                    className="rounded-2xl border border-sand-border p-4 bg-sand-soft space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-pine text-sm">{opt.mode}</span>
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${
                          opt.certainty === 'verified-reference'
                            ? 'bg-pine-50 text-pine'
                            : 'bg-gold-soft text-gold-dark'
                        }`}
                      >
                        {opt.certainty === 'verified-reference' ? 'Corridor Reference' : 'Cost/Time Estimate'}
                      </span>
                    </div>
                    <p className="text-sm text-ink font-medium">{opt.routeSummary}</p>
                    <div className="flex items-center justify-between text-xs text-slate pt-1">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {opt.estimatedDuration}
                      </span>
                      <span className="font-bold text-orange-dark tabular-nums">
                        Est. ₹{opt.estimatedCostPerPersonINR.toLocaleString('en-IN')}/person
                      </span>
                    </div>
                    <p className="text-xs text-slate border-t border-sand-border pt-2">
                      {opt.bookingNote}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {trip.transportationGuide?.localTransport && (
              <div className="bg-white rounded-2xl border border-sand-border p-6 shadow-card space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-xl font-bold text-pine">
                    Local Transit & Walking Advice
                  </h3>
                  <span className="text-sm font-bold text-orange-dark tabular-nums">
                    Est. ₹{trip.transportationGuide.localTransport.estimatedDailyLocalINR.toLocaleString('en-IN')}/day local
                  </span>
                </div>
                <p className="text-sm text-ink">
                  <strong>Recommended local modes:</strong>{' '}
                  {trip.transportationGuide.localTransport.recommendedModes.join(' · ')}
                </p>
                <p className="text-sm text-slate">
                  <strong>Walkable hubs:</strong>{' '}
                  {trip.transportationGuide.localTransport.walkingRoutesNote}
                </p>
                <ul className="space-y-1.5 text-sm text-slate list-disc list-inside">
                  {trip.transportationGuide.localTransport.tips.map((tip) => (
                    <li key={tip}>{tip}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: BUDGET & EXPENSES */}
        {activeTab === 'budget' && (
          <div className="grid lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-6">
              {/* Budget Assessment Warning / Summary */}
              {trip.budgetAssessment && (
                <div
                  className={`rounded-2xl border p-5 space-y-3 ${
                    trip.budgetAssessment.status === 'exceeds-budget'
                      ? 'bg-orange-soft border-orange-brand/40'
                      : trip.budgetAssessment.status === 'tight'
                        ? 'bg-gold-soft border-gold-brand/40'
                        : 'bg-pine-50 border-pine/20'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <AlertTriangle
                        className={`w-5 h-5 shrink-0 mt-0.5 ${
                          trip.budgetAssessment.status === 'within-budget'
                            ? 'text-pine'
                            : 'text-orange-dark'
                        }`}
                      />
                      <div>
                        <h3 className="font-bold text-sm sm:text-base text-pine">
                          {trip.budgetAssessment.status === 'within-budget'
                            ? 'Budget looks realistic and balanced'
                            : trip.budgetAssessment.status === 'tight'
                              ? 'Budget is tight — keep an eye on daily spends'
                              : 'Estimated cost exceeds your target budget'}
                        </h3>
                        <p className="text-xs sm:text-sm text-ink mt-1">
                          {trip.budgetAssessment.explanation}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setEditingBudget((prev) => !prev)}
                      className="text-xs font-semibold text-pine underline shrink-0"
                    >
                      Adjust Budget
                    </button>
                  </div>

                  {editingBudget && (
                    <div className="flex items-center gap-2 pt-2">
                      <input
                        type="number"
                        min={1000}
                        value={budgetDraft}
                        onChange={(e) => setBudgetDraft(e.target.value)}
                        className="px-3 py-2 rounded-xl border border-sand-border bg-white text-sm tabular-nums w-40"
                      />
                      <Button
                        type="button"
                        variant="orange"
                        size="sm"
                        onClick={() => {
                          const val = Number.parseInt(budgetDraft, 10);
                          if (val > 0) {
                            void updateTripMeta({ targetBudgetINR: val });
                            setEditingBudget(false);
                          }
                        }}
                      >
                        Save Cap
                      </Button>
                    </div>
                  )}

                  {trip.budgetAssessment.adjustmentSuggestions.length > 0 && (
                    <div className="pt-2 border-t border-black/10">
                      <p className="text-xs font-bold text-pine mb-1">Money-saving adjustments:</p>
                      <ul className="space-y-1 text-xs text-ink list-disc list-inside">
                        {trip.budgetAssessment.adjustmentSuggestions.map((s) => (
                          <li key={s}>{s}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {/* 7-Category AI Cost Breakdown */}
              <div className="bg-white rounded-2xl border border-sand-border p-6 shadow-card space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-2xl font-bold text-pine">
                      Estimated INR Budget Breakdown
                    </h2>
                    <p className="text-xs text-slate">
                      For {trip.travellersCount} traveller{trip.travellersCount > 1 ? 's' : ''} over {trip.durationDays} days
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-display text-2xl font-bold text-orange-dark tabular-nums">
                      ₹{trip.estimatedTotalINR.toLocaleString('en-IN')}
                    </p>
                    <p className="text-xs font-semibold text-pine tabular-nums">
                      ~₹{Math.round(trip.estimatedTotalINR / Math.max(1, trip.travellersCount)).toLocaleString('en-IN')} per person
                    </p>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  {[
                    { label: 'Intercity Transportation', amount: b.transportationINR ?? 0 },
                    { label: 'Accommodation / Stay', amount: b.stayINR ?? 0 },
                    { label: 'Food & Local Meals', amount: b.foodINR ?? 0 },
                    { label: 'Local Travel & Autos', amount: b.transportINR ?? 0 },
                    { label: 'Sightseeing & Entry Tickets', amount: b.sightseeingINR ?? 0 },
                    { label: 'Activities & Experiences', amount: b.activitiesINR ?? 0 },
                    { label: 'Emergency Contingency', amount: b.contingencyINR ?? b.miscINR ?? 0 },
                  ].map((row) => (
                    <div
                      key={row.label}
                      className="flex items-center justify-between p-3.5 rounded-xl bg-sand-soft border border-sand-border"
                    >
                      <span className="text-sm font-medium text-ink">{row.label}</span>
                      <span className="text-sm font-bold text-pine tabular-nums">
                        ₹{row.amount.toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Logged Real Expenses */}
              <div className="bg-white rounded-2xl border border-sand-border p-6 shadow-card space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-xl font-bold text-pine">Expense Log</h3>
                  <span
                    className={`text-sm font-bold tabular-nums ${
                      remainingBudgetINR < 0 ? 'text-error' : 'text-pine'
                    }`}
                  >
                    Remaining: ₹{remainingBudgetINR.toLocaleString('en-IN')}
                  </span>
                </div>

                {expenses.length === 0 ? (
                  <p className="text-sm text-slate py-4 text-center">
                    No real spends logged yet. Add expenses on the right as you travel.
                  </p>
                ) : (
                  <div className="divide-y divide-sand-border">
                    {expenses.map((exp) => (
                      <div key={exp.id} className="py-3 flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-ink">{exp.title}</p>
                          <p className="text-xs text-slate capitalize">
                            {exp.category} {exp.dayNumber ? `· Day ${exp.dayNumber}` : ''} · {exp.spentAt}
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-sm font-bold text-pine tabular-nums">
                            ₹{exp.amountINR.toLocaleString('en-IN')}
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleDeleteExpense(exp.id)}
                            aria-label="Delete expense"
                            className="p-1.5 text-mist hover:text-error"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Add Expense Form */}
            <div className="bg-white rounded-2xl border border-sand-border p-6 shadow-card h-fit space-y-4">
              <h3 className="font-display text-xl font-bold text-pine flex items-center gap-2">
                <IndianRupee className="w-5 h-5 text-orange-brand" />
                Log an Expense
              </h3>
              <form onSubmit={handleAddExpense} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate mb-1">Description</label>
                  <input
                    type="text"
                    required
                    value={expTitle}
                    onChange={(e) => setExpTitle(e.target.value)}
                    placeholder="e.g., Auto to Amer Fort, Lunch thali"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-sand-border text-sm outline-none focus:border-pine"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate mb-1">Category</label>
                  <select
                    value={expCategory}
                    onChange={(e) => setExpCategory(e.target.value as ExpenseCategory)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-sand-border text-sm bg-white outline-none focus:border-pine"
                  >
                    <option value="transportation">Intercity Transport</option>
                    <option value="stay">Accommodation</option>
                    <option value="food">Food</option>
                    <option value="transport">Local Travel</option>
                    <option value="sightseeing">Sightseeing / Tickets</option>
                    <option value="activities">Activities</option>
                    <option value="contingency">Emergency / Misc</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate mb-1">Amount (₹)</label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={expAmount}
                      onChange={(e) => setExpAmount(e.target.value)}
                      placeholder="450"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-sand-border text-sm tabular-nums outline-none focus:border-pine"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate mb-1">Trip Day</label>
                    <select
                      value={expDay}
                      onChange={(e) => setExpDay(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-sand-border text-sm bg-white outline-none focus:border-pine"
                    >
                      {days.map((d) => (
                        <option key={d.id} value={d.dayNumber}>
                          Day {d.dayNumber}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <Button type="submit" variant="orange" size="md" loading={savingExpense} className="w-full">
                  Add Expense
                </Button>
              </form>
            </div>
          </div>
        )}

        {/* TAB 4: WHAT TO CARRY & TRAVEL CHECKLIST */}
        {activeTab === 'checklist' && (
          <div className="bg-white rounded-2xl border border-sand-border p-6 shadow-card space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-bold text-pine">
                  What to Carry & Booking Checklist
                </h2>
                <p className="text-xs sm:text-sm text-slate mt-0.5">
                  Tailored to {trip.destinationName} weather & planned activities —{' '}
                  <strong className="text-pine tabular-nums">
                    {completedChecklistCount}/{checklist.length}
                  </strong>{' '}
                  packed & ready
                </p>
              </div>
            </div>

            <form onSubmit={handleAddChecklistItem} className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={chkLabel}
                onChange={(e) => setChkLabel(e.target.value)}
                placeholder="Add custom item (e.g., Aadhaar Card, Power bank, Rain poncho)…"
                className="flex-1 px-4 py-2.5 rounded-xl border border-sand-border text-sm outline-none focus:border-pine"
              />
              <select
                value={chkCategory}
                onChange={(e) => setChkCategory(e.target.value as ChecklistCategory)}
                className="px-3.5 py-2.5 rounded-xl border border-sand-border bg-white text-sm outline-none focus:border-pine"
              >
                <option value="clothing">Clothing</option>
                <option value="footwear">Footwear</option>
                <option value="toiletries">Toiletries</option>
                <option value="documents">Documents</option>
                <option value="electronics">Electronics</option>
                <option value="medicines">Medicines</option>
                <option value="activity-specific">Activity-specific</option>
                <option value="bookings">Booking Reminders</option>
              </select>
              <Button type="submit" variant="orange" size="md">
                <Plus className="w-4 h-4" />
                Add Item
              </Button>
            </form>

            <div className="grid sm:grid-cols-2 gap-3">
              {checklist.map((item) => (
                <div
                  key={item.id}
                  className={`flex items-start justify-between gap-3 p-3.5 rounded-xl border transition-colors ${
                    item.isCompleted
                      ? 'bg-pine-50/60 border-pine/25'
                      : 'bg-sand-soft border-sand-border'
                  }`}
                >
                  <label className="flex items-start gap-3 flex-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={item.isCompleted}
                      onChange={(e) => void handleToggleChecklist(item.id, e.target.checked)}
                      className="mt-1 w-4 h-4 accent-orange-brand"
                    />
                    <div>
                      <p
                        className={`text-sm font-semibold ${
                          item.isCompleted ? 'line-through text-slate' : 'text-ink'
                        }`}
                      >
                        {item.label}
                      </p>
                      <p className="text-xs text-slate capitalize mt-0.5">
                        {item.category.replace('-', ' ')}
                        {item.reason ? ` · ${item.reason}` : ''}
                      </p>
                    </div>
                  </label>
                  <button
                    type="button"
                    onClick={() => void handleDeleteChecklistItem(item.id)}
                    aria-label={`Delete ${item.label}`}
                    className="p-1 text-mist hover:text-error"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 5: AI TRAVEL ASSISTANT */}
        {activeTab === 'assistant' && (
          <div className="bg-white rounded-2xl border border-sand-border p-6 shadow-card space-y-5">
            <div>
              <h2 className="font-display text-2xl font-bold text-pine flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-orange-brand" />
                AI Journey Companion
              </h2>
              <p className="text-xs sm:text-sm text-slate mt-1">
                Ask anything about your {trip.destinationName} trip — knows your remaining ₹{remainingBudgetINR.toLocaleString('en-IN')} budget and active schedule.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={chatLoading}
                  onClick={() => void sendAssistantMessage(q)}
                  className="text-xs font-semibold px-3 py-2 rounded-xl bg-sand-soft border border-sand-border text-pine hover:border-orange-brand transition-colors text-left"
                >
                  {q}
                </button>
              ))}
            </div>

            <div className="bg-sand-soft rounded-2xl border border-sand-border p-4 min-h-[280px] max-h-[440px] overflow-y-auto space-y-3">
              {messages.length === 0 ? (
                <div className="text-center py-14 text-slate space-y-2">
                  <Bot className="w-8 h-8 text-pine mx-auto" />
                  <p className="text-sm font-medium">
                    Tap a prompt above or ask your own question below.
                  </p>
                </div>
              ) : (
                messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                        msg.role === 'user'
                          ? 'bg-pine text-white'
                          : 'bg-white border border-sand-border text-ink'
                      }`}
                    >
                      {msg.content}
                      {msg.suggestedActions && msg.suggestedActions.length > 0 && (
                        <div className="mt-2.5 pt-2 border-t border-sand-border space-y-1">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-orange-dark">
                            Next ideas
                          </p>
                          {msg.suggestedActions.map((act) => (
                            <button
                              key={act}
                              type="button"
                              onClick={() => void sendAssistantMessage(act)}
                              className="block text-left text-xs font-semibold text-pine hover:text-orange-brand"
                            >
                              <ChevronRight className="w-3 h-3 inline mr-1" />
                              {act}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
              {chatLoading && (
                <div className="flex items-center gap-2 text-xs text-slate">
                  <Loader2 className="w-4 h-4 animate-spin text-orange-brand" />
                  Thinking with your trip details…
                </div>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendAssistantMessage(chatInput);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Ask about local food, safety, weather backup, or transit…"
                className="flex-1 px-4 py-3 rounded-xl border border-sand-border text-sm outline-none focus:border-pine"
              />
              <Button type="submit" variant="orange" size="md" disabled={chatLoading || !chatInput.trim()}>
                <Send className="w-4 h-4" />
                Ask
              </Button>
            </form>
          </div>
        )}

        {/* TAB 6: NOTES, IMPORTANT TRAVEL INFO & SAFETY SUPPORT */}
        {activeTab === 'notes-safety' && (
          <div className="grid lg:grid-cols-2 gap-6">
            {/* Trip Notes & Memories */}
            <div className="space-y-6">
              <div className="bg-white rounded-2xl border border-sand-border p-6 shadow-card space-y-4">
                <h2 className="font-display text-2xl font-bold text-pine flex items-center gap-2">
                  <NotebookPen className="w-5 h-5 text-orange-brand" />
                  Trip Notes & Memories
                </h2>

                <form onSubmit={handleAddNote} className="space-y-3">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      required
                      value={noteTitle}
                      onChange={(e) => setNoteTitle(e.target.value)}
                      placeholder="Note title (e.g., Sunset café spot)"
                      className="flex-1 px-3.5 py-2.5 rounded-xl border border-sand-border text-sm outline-none focus:border-pine"
                    />
                    <select
                      value={noteCategory}
                      onChange={(e) =>
                        setNoteCategory(e.target.value as 'note' | 'saved-place' | 'memory')
                      }
                      className="px-3 py-2.5 rounded-xl border border-sand-border bg-white text-xs font-semibold"
                    >
                      <option value="note">Note</option>
                      <option value="saved-place">Saved Place</option>
                      <option value="memory">Memory</option>
                    </select>
                  </div>
                  <textarea
                    rows={3}
                    required
                    value={noteContent}
                    onChange={(e) => setNoteContent(e.target.value)}
                    placeholder="Write booking references, food gems, or memories from the day…"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-sand-border text-sm outline-none focus:border-pine"
                  />
                  <Button type="submit" variant="orange" size="sm">
                    Save Note
                  </Button>
                </form>

                <div className="space-y-2.5 pt-2">
                  {notes.length === 0 ? (
                    <p className="text-xs text-slate text-center py-4">
                      No notes saved yet for this journey.
                    </p>
                  ) : (
                    notes.map((n) => (
                      <div
                        key={n.id}
                        className="p-3.5 rounded-xl bg-sand-soft border border-sand-border flex items-start justify-between gap-3"
                      >
                        <div>
                          <p className="text-[11px] font-bold uppercase tracking-wider text-orange-dark">
                            {n.category.replace('-', ' ')}
                          </p>
                          <h4 className="text-sm font-bold text-pine">{n.title}</h4>
                          <p className="text-xs sm:text-sm text-ink mt-1 whitespace-pre-wrap">
                            {n.content}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDeleteNote(n.id)}
                          aria-label="Delete note"
                          className="p-1 text-mist hover:text-error"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Important Travel Info */}
              {trip.importantInfo && (
                <div className="bg-white rounded-2xl border border-sand-border p-6 shadow-card space-y-4">
                  <h2 className="font-display text-2xl font-bold text-pine">
                    Important Local Travel Info
                  </h2>

                  {trip.importantInfo.liveWeather && (
                    <div className="rounded-xl border border-sand-border bg-pine-50/60 p-4 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-pine flex items-center gap-1.5">
                          <CloudSun className="w-4 h-4 text-orange-brand" />
                          Live Destination Weather (Open-Meteo)
                        </span>
                        {trip.importantInfo.liveWeather.status === 'live' &&
                          trip.importantInfo.liveWeather.currentTempC !== undefined && (
                            <span className="font-display text-lg font-bold text-pine tabular-nums">
                              {trip.importantInfo.liveWeather.currentTempC}°C ·{' '}
                              {trip.importantInfo.liveWeather.conditionText || 'Live'}
                            </span>
                          )}
                      </div>
                      {trip.importantInfo.liveWeather.status === 'live' ? (
                        <>
                          {trip.importantInfo.liveWeather.clothingAdvice && (
                            <p className="text-xs sm:text-sm text-ink">
                              {trip.importantInfo.liveWeather.clothingAdvice}
                            </p>
                          )}
                          {trip.importantInfo.liveWeather.forecastDays &&
                            trip.importantInfo.liveWeather.forecastDays.length > 0 && (
                              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1">
                                {trip.importantInfo.liveWeather.forecastDays.slice(0, 5).map((f) => (
                                  <div
                                    key={f.date}
                                    className="rounded-lg bg-white border border-sand-border p-2 text-[11px]"
                                  >
                                    <p className="font-semibold text-pine">{f.date}</p>
                                    <p className="text-slate truncate">{f.conditionText}</p>
                                    <p className="font-bold text-ink tabular-nums">
                                      {f.tempMinC}°–{f.tempMaxC}°C
                                    </p>
                                  </div>
                                ))}
                              </div>
                            )}
                        </>
                      ) : (
                        <p className="text-xs text-slate">
                          {trip.importantInfo.liveWeather.unavailableReason ||
                            'Live weather forecast is temporarily unavailable.'}
                        </p>
                      )}
                    </div>
                  )}

                  <p className="text-sm text-ink bg-sand-soft rounded-xl p-3.5 border border-sand-border">
                    <strong>Weather & Timing:</strong> {trip.importantInfo.weatherSummary}
                  </p>

                  {trip.importantInfo.localFoodRecommendations &&
                    trip.importantInfo.localFoodRecommendations.length > 0 && (
                      <div>
                        <h3 className="font-bold text-pine text-sm mb-1.5 flex items-center gap-1.5">
                          <Utensils className="w-4 h-4 text-orange-brand" />
                          Local Food Recommendations
                        </h3>
                        <ul className="list-disc list-inside text-slate space-y-1 text-sm">
                          {trip.importantInfo.localFoodRecommendations.map((item) => (
                            <li key={item}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                  <div className="space-y-3 text-sm">
                    <div>
                      <h3 className="font-bold text-pine text-sm mb-1">Culture & Customs</h3>
                      <ul className="list-disc list-inside text-slate space-y-1">
                        {trip.importantInfo.localCultureAndCustoms.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <h3 className="font-bold text-pine text-sm mb-1">Local Rules & Permits</h3>
                      <ul className="list-disc list-inside text-slate space-y-1">
                        {trip.importantInfo.localRulesAndPermits.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <h3 className="font-bold text-pine text-sm mb-1">Mistakes to Avoid</h3>
                      <ul className="list-disc list-inside text-slate space-y-1">
                        {trip.importantInfo.mistakesToAvoid.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Safety Support & Verified Indian Helplines */}
            <div className="space-y-6">
              <div className="bg-pine text-white rounded-2xl p-6 shadow-card space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-display text-2xl font-bold text-gold-brand flex items-center gap-2">
                      <PhoneCall className="w-5 h-5" />
                      Safety Support & Helplines
                    </h2>
                    <p className="text-xs text-white/75 mt-1">
                      Official Indian public emergency & tourism helplines.
                    </p>
                  </div>
                  <Button type="button" variant="orange" size="sm" onClick={() => void handleCopyShareSummary()}>
                    <Copy className="w-3.5 h-3.5" />
                    Share Trip
                  </Button>
                </div>

                {/* Honest disclaimer per requirements */}
                <div className="bg-white/10 border border-white/15 rounded-xl p-3.5 text-xs text-white/85">
                  <strong>Important Transparency Note:</strong> Safarly provides reference helpline numbers and shareable itinerary summaries for your trusted contacts. Safarly does not perform live GPS tracking or active emergency dispatch monitoring.
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  {(trip.importantInfo?.emergencyHelplines ?? []).map((help) => (
                    <a
                      key={help.number}
                      href={`tel:${help.number}`}
                      className="bg-white/10 hover:bg-white/15 rounded-xl p-3.5 border border-white/10 transition-colors block"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-white/90">{help.label}</span>
                        <span className="font-display text-lg font-bold text-gold-brand tabular-nums">
                          {help.number}
                        </span>
                      </div>
                      <p className="text-[11px] text-white/70 mt-1">{help.notes}</p>
                    </a>
                  ))}
                </div>

                {trip.importantInfo?.safetyAdvice && trip.importantInfo.safetyAdvice.length > 0 && (
                  <div className="pt-2 border-t border-white/15">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-gold-brand mb-2">
                      Destination Safety Advice
                    </h3>
                    <ul className="space-y-1.5 text-xs sm:text-sm text-white/85 list-disc list-inside">
                      {trip.importantInfo.safetyAdvice.map((tip) => (
                        <li key={tip}>{tip}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
