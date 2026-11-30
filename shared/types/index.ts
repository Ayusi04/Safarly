/**
 * Shared TypeScript types used across both the React client and Node.js server.
 * Keeping data shapes in one place prevents frontend/backend mismatches.
 */

export type BudgetTier = 'budget' | 'moderate' | 'comfort';
export type PlannerBudgetTier = 'ultra-budget' | 'budget' | 'moderate' | 'comfort';
export type TravelPace = 'relaxed' | 'balanced' | 'packed';
export type TravellerType = 'solo' | 'couple' | 'friends' | 'family';
export type TripStatus = 'planning' | 'upcoming' | 'current' | 'completed' | 'archived';

export type TravelStyleId =
  | 'mountains-hills'
  | 'beaches-islands'
  | 'adventure-trekking'
  | 'nature-wildlife'
  | 'historical-places'
  | 'culture-heritage'
  | 'spiritual-peaceful'
  | 'food-local'
  | 'romantic-getaways'
  | 'hidden-gems'
  | 'road-trips'
  | 'budget-travel'
  | 'weekend-escapes'
  | 'photography'
  | 'camping-stargazing';

export interface TravelStyleCategory {
  id: TravelStyleId;
  label: string;
  shortDescription: string;
  imageUrl: string;
  matchingTags: string[];
}

export type TripPreferenceOption =
  | 'adventure'
  | 'sightseeing'
  | 'relaxation'
  | 'food'
  | 'shopping'
  | 'nature'
  | 'culture'
  | 'photography';

export type TripTransportPreference =
  | 'train'
  | 'bus'
  | 'flight'
  | 'personal-vehicle'
  | 'local-transit';

export type ActivityCategory =
  | 'sightseeing'
  | 'food'
  | 'transit'
  | 'stay'
  | 'leisure'
  | 'shopping';

export type ExpenseCategory =
  | 'transportation'
  | 'stay'
  | 'transport'
  | 'food'
  | 'sightseeing'
  | 'activities'
  | 'contingency'
  | 'misc';

export type ChecklistCategory =
  | 'documents'
  | 'clothing'
  | 'footwear'
  | 'toiletries'
  | 'electronics'
  | 'medicines'
  | 'activity-specific'
  | 'bookings'
  | 'health';

export interface Coordinates {
  lat: number;
  lng: number;
}

export interface ImageAttribution {
  source: string;
  authorName?: string;
  authorUrl?: string;
}

export interface UserPreferences {
  budgetTier: BudgetTier;
  travelPace: TravelPace;
  interests: string[];
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string | null;
  homeCity?: string;
  preferences: UserPreferences;
  savedDestinationIds?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface DestinationAttraction {
  name: string;
  summary: string;
  category: string;
  location?: string;
  imageUrl?: string | null;
  coordinates: Coordinates;
  estimatedTimeMinutes: number;
  entryFeeINR: number;
  distanceFromPrevKm?: number;
  source?: 'curated' | 'wikipedia' | 'osm' | 'google';
}

export interface WeatherForecastDay {
  date: string;
  tempMinC: number;
  tempMaxC: number;
  conditionText: string;
  precipitationProbPct: number | null;
}

export interface LiveWeatherSummary {
  status: 'live' | 'unavailable';
  source: 'open-meteo' | 'unavailable';
  currentTempC?: number;
  apparentTempC?: number;
  conditionText?: string;
  windKmh?: number;
  humidityPct?: number;
  precipitationMm?: number;
  clothingAdvice?: string;
  forecastDays?: WeatherForecastDay[];
  fetchedAt: string;
  unavailableReason?: string;
}

export interface Destination {
  id: string;
  name: string;
  state: string;
  region: 'North' | 'South' | 'East' | 'West' | 'Northeast' | 'Central';
  tagline: string;
  description: string;
  tags: string[];
  styles: TravelStyleId[];
  aliases: string[];
  searchKeywords: string[];
  budgetTier: BudgetTier;
  avgDailyBudgetMinINR: number;
  avgDailyBudgetMaxINR: number;
  idealDurationDays: { min: number; max: number };
  bestMonths: string[];
  bestTimeSummary: string;
  highlights: string[];
  attractions: DestinationAttraction[];
  travelTips: string[];
  coordinates: Coordinates;
  imageUrl: string;
  wikipediaTitle?: string;
  imageAttribution?: ImageAttribution | null;
  popularityScore: number;
  trending?: boolean;
  hiddenGem?: boolean;
  firstTimerFriendly?: boolean;
  weekendGetaway?: boolean;
  sourceType?: 'curated' | 'live-osm-wiki';
  liveWeather?: LiveWeatherSummary;
}

export interface EstimatedBreakdown {
  transportationINR: number;
  stayINR: number;
  transportINR: number;
  foodINR: number;
  sightseeingINR: number;
  activitiesINR: number;
  contingencyINR: number;
  miscINR: number;
}

export interface BudgetAssessment {
  status: 'within-budget' | 'tight' | 'exceeds-budget';
  targetBudgetINR: number;
  estimatedTotalINR: number;
  perPersonINR: number;
  explanation: string;
  adjustmentSuggestions: string[];
}

export interface TransportOptionGuide {
  mode: string;
  routeSummary: string;
  estimatedDuration: string;
  estimatedCostPerPersonINR: number;
  bookingNote: string;
  certainty: 'verified-reference' | 'estimate';
}

export interface TransportationGuide {
  overview: string;
  gettingThere: TransportOptionGuide[];
  localTransport: {
    recommendedModes: string[];
    walkingRoutesNote: string;
    estimatedDailyLocalINR: number;
    tips: string[];
  };
}

export interface EmergencyHelpline {
  label: string;
  number: string;
  notes: string;
}

export interface ImportantTravelInfo {
  weatherSummary: string;
  liveWeather?: LiveWeatherSummary;
  localFoodRecommendations?: string[];
  localCultureAndCustoms: string[];
  localRulesAndPermits: string[];
  safetyAdvice: string[];
  bestTimesToVisit: string[];
  mistakesToAvoid: string[];
  emergencyHelplines: EmergencyHelpline[];
}

export interface Activity {
  id: string;
  order: number;
  timeSlot: string;
  title: string;
  placeName: string;
  category: ActivityCategory;
  description: string;
  durationMinutes: number;
  estimatedCostINR: number;
  distanceFromPrevKm?: number;
  travelTimeFromPrevMin?: number;
  breakNote?: string;
  coordinates: Coordinates | null;
  locationLabel?: string;
  imageUrl?: string | null;
  tips?: string;
  visited?: boolean;
  skipped?: boolean;
  verifiedStatus?: 'verified-place' | 'ai-estimate';
  priceCertainty?: 'verified-curated' | 'estimate';
}

export interface TripDay {
  id: string;
  dayNumber: number;
  date: string;
  theme: string;
  summary?: string;
  estimatedDayCostINR: number;
  activities: Activity[];
  updatedAt: string;
}

export interface Trip {
  id: string;
  userId: string;
  destinationId?: string | null;
  destinationIds?: string[];
  title: string;
  destinationName: string;
  destinationNames?: string[];
  originCity?: string;
  originCoordinates?: Coordinates | null;
  startDate: string;
  endDate: string;
  flexibleDates?: boolean;
  durationDays: number;
  adultsCount?: number;
  childrenCount?: number;
  travellersCount: number;
  travellerType: TravellerType;
  budgetTier?: PlannerBudgetTier;
  travelPace: TravelPace;
  travelStyle?: string;
  interests: string[];
  transportPreferences?: TripTransportPreference[];
  targetBudgetINR: number;
  estimatedTotalINR: number;
  actualSpentINR: number;
  estimatedBreakdown: EstimatedBreakdown;
  budgetAssessment?: BudgetAssessment;
  transportationGuide?: TransportationGuide;
  importantInfo?: ImportantTravelInfo;
  centerCoordinates: Coordinates | null;
  coverImageUrl?: string;
  status: TripStatus;
  isFavourite: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Expense {
  id: string;
  title: string;
  category: ExpenseCategory;
  amountINR: number;
  dayNumber?: number | null;
  spentAt: string;
  notes?: string;
  createdAt: string;
}

export interface ChecklistItem {
  id: string;
  label: string;
  category: ChecklistCategory;
  reason?: string;
  isCompleted: boolean;
  isCustom: boolean;
  createdAt: string;
}

export interface TripNote {
  id: string;
  title: string;
  content: string;
  category: 'note' | 'saved-place' | 'memory';
  placeName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  suggestedActions?: string[];
}

export interface FullTripData {
  trip: Trip;
  days: TripDay[];
  expenses: Expense[];
  checklist: ChecklistItem[];
  notes: TripNote[];
}

export interface GenerateTripInput {
  destinations: {
    id?: string;
    name: string;
    state?: string;
    coordinates?: Coordinates | null;
  }[];
  originCity: string;
  originCoordinates?: Coordinates | null;
  durationDays: number;
  startDate?: string;
  endDate?: string;
  flexibleDates: boolean;
  preferredMonth?: string;
  adultsCount: number;
  childrenCount: number;
  travellerType: TravellerType;
  budgetTier: PlannerBudgetTier;
  customBudgetINR?: number;
  preferences: TripPreferenceOption[];
  transportModes: TripTransportPreference[];
  travelPace: TravelPace;
  travelStyle?: string;
}

export interface DestinationSearchResult {
  query: string;
  results: Destination[];
  hasLiveFallback: boolean;
  liveSearchError?: string | null;
}

export interface GeocodeLocationResult {
  query: string;
  placeName: string;
  displayName: string;
  state: string;
  coordinates: Coordinates;
  provider: 'curated' | 'google' | 'nominatim';
}

export interface ReverseGeocodeResult {
  locality?: string;
  city: string;
  state: string;
  displayName: string;
  inIndia: boolean;
  coordinates: Coordinates;
  matchedDestination: Destination | null;
  provider: 'google' | 'nominatim' | 'nearest-curated' | 'gps-only';
}

export type NearbyCategory = 'attraction' | 'restaurant' | 'hotel' | 'transport';

export interface NearbyPlace {
  id: string;
  name: string;
  category: NearbyCategory;
  subcategory: string;
  description: string;
  location: string;
  coordinates: Coordinates;
  distanceKm: number;
  estimatedTravelMin: number;
  estimatedTimeMinutes: number;
  imageUrl?: string | null;
  matchingTags: string[];
  source: 'curated' | 'wikipedia' | 'overpass' | 'google';
}

export interface NearbyDiscoveryResult {
  center: Coordinates;
  radiusKm: number;
  places: NearbyPlace[];
  sourcesUsed: string[];
}

export interface RecommendationGroups {
  personalized: Destination[];
  trending: Destination[];
  hiddenGems: Destination[];
  underBudget: Destination[];
  weekendGetaways: Destination[];
  natureEscapes: Destination[];
  firstTimerFriendly: Destination[];
}

export interface GeneratedTripResponseData extends FullTripData {
  destination: string;
  itinerary: TripDay[];
  transportation?: TransportationGuide;
  budget: {
    targetINR: number;
    estimatedTotalINR: number;
    perPersonINR: number;
    breakdown: EstimatedBreakdown;
    assessment?: BudgetAssessment;
  };
  packingList: ChecklistItem[];
  safetyTips: string[];
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?:
    | string
    | {
        code: string;
        message: string;
      };
  code?: string;
}

export interface HealthStatus {
  status: 'ok';
  service: string;
  environment: string;
  aiConfigured?: boolean;
  timestamp: string;
}
