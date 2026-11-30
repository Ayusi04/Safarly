import { GoogleGenAI, Type } from '@google/genai';
import { generateText, jsonSchema, Output } from 'ai';
import crypto from 'node:crypto';
import { z } from 'zod';
import type {
  Activity,
  AssistantMessage,
  BudgetAssessment,
  ChecklistItem,
  Coordinates,
  Destination,
  DestinationAttraction,
  FullTripData,
  GenerateTripInput,
  ImportantTravelInfo,
  LiveWeatherSummary,
  TransportationGuide,
  Trip,
  TripDay,
} from '../../../shared/types/index.js';
import { env, isGeminiConfigured } from '../config/env.js';
import { CURATED_DESTINATIONS, INDIAN_EMERGENCY_HELPLINES } from '../data/destinations.data.js';
import { geocodePlaceInIndia, getDestinationById } from './destination.service.js';
import { getLiveWeather } from './weather.service.js';
import { AppError } from '../utils/AppError.js';
import {
  estimateTravelMinutesFromKm,
  haversineKm,
  isValidIndiaCoordinates,
} from '../utils/geo.js';

const GEMINI_MODEL = 'gemini-4-hydrogen';
const AI_GATEWAY_MODEL = `google/${GEMINI_MODEL}`;

type GeminiResponseSchema = Record<string, unknown>;

interface StructuredAiClient {
  generateJson(prompt: string, responseSchema: GeminiResponseSchema): Promise<{ text: string }>;
}

// Converts Gemini's OpenAPI-style schema (uppercase types, `nullable`) to standard JSON Schema.
function geminiSchemaToJsonSchema(schema: unknown): unknown {
  if (Array.isArray(schema)) return schema.map(geminiSchemaToJsonSchema);
  if (!schema || typeof schema !== 'object') return schema;
  const source = schema as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(source)) {
    if (key === 'type' && typeof value === 'string') {
      out.type = value.toLowerCase();
    } else if (key === 'nullable' || key === 'propertyOrdering') {
      continue;
    } else {
      out[key] = geminiSchemaToJsonSchema(value);
    }
  }
  if (source.nullable === true && typeof out.type === 'string') {
    out.type = [out.type, 'null'];
  }
  return out;
}

function getGeminiClient(): StructuredAiClient {
  if (isGeminiConfigured) {
    const genai = new GoogleGenAI({
      apiKey: env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    return {
      async generateJson(prompt, responseSchema) {
        const response = await genai.models.generateContent({
          model: GEMINI_MODEL,
          contents: prompt,
          config: { responseMimeType: 'application/json', responseSchema },
        });
        return { text: response.text ?? '' };
      },
    };
  }

  // No direct key: use Vercel AI Gateway, authenticated automatically via OIDC on Vercel.
  return {
    async generateJson(prompt, responseSchema) {
      const schema = jsonSchema<unknown>(
        geminiSchemaToJsonSchema(responseSchema) as Parameters<typeof jsonSchema>[0],
        // Zod schemas downstream do the lenient validation and normalization.
        { validate: (value) => ({ success: true, value }) },
      );
      const { output } = await generateText({
        model: AI_GATEWAY_MODEL,
        prompt,
        output: Output.object({ schema }),
      });
      return { text: JSON.stringify(output) };
    },
  };
}

function normalizePlaceKey(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const optStr = z
  .string()
  .nullish()
  .transform((v) => {
    const trimmed = typeof v === 'string' ? v.trim() : '';
    return trimmed.length > 0 ? trimmed : undefined;
  });

const optNum = z.preprocess(
  (v) => (v === null || v === undefined || v === '' ? undefined : Number(v)),
  z.number().finite().optional(),
);

const nonNegInt = z.preprocess(
  (v) => (v === null || v === undefined || v === '' ? 0 : Number(v)),
  z
    .number()
    .finite()
    .catch(0)
    .transform((n) => Math.max(0, Math.round(n))),
);

const posInt = (fallback: number) =>
  z.preprocess(
    (v) => (v === null || v === undefined || v === '' ? fallback : Number(v)),
    z
      .number()
      .finite()
      .catch(fallback)
      .transform((n) => Math.max(1, Math.round(n))),
  );

const stringList = z
  .array(z.string())
  .nullish()
  .transform((arr) =>
    Array.isArray(arr) ? arr.map((s) => s.trim()).filter(Boolean) : [],
  );

function extractBalancedJsonObject(input: string): string | null {
  const start = input.indexOf('{');
  if (start === -1) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < input.length; i++) {
    const ch = input[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === '\\' && inString) {
      escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (!inString) {
      if (ch === '{') depth += 1;
      else if (ch === '}') {
        depth -= 1;
        if (depth === 0) {
          return input.slice(start, i + 1);
        }
      }
    }
  }
  return null;
}

/**
 * Safely parses Gemini JSON responses even when wrapped in Markdown code fences,
 * prefixed/suffixed with prose, or containing minor trailing commas.
 */
export function extractAndParseGeminiJson(rawText: string): unknown {
  const cleaned = rawText
    .replace(/^\uFEFF/, '')
    .trim()
    .replace(/^```(?:json|JSON)?\s*\r?\n?/g, '')
    .replace(/\r?\n?```\s*$/g, '')
    .trim();

  if (!cleaned) {
    throw new Error('AI returned an empty response body.');
  }

  try {
    return JSON.parse(cleaned);
  } catch {
    // Attempt extraction of outermost balanced JSON object
    const balanced = extractBalancedJsonObject(cleaned);
    if (balanced) {
      try {
        return JSON.parse(balanced);
      } catch {
        const noTrailingCommas = balanced.replace(/,\s*([}\]])/g, '$1');
        return JSON.parse(noTrailingCommas);
      }
    }
    const noTrailingCommas = cleaned.replace(/,\s*([}\]])/g, '$1');
    return JSON.parse(noTrailingCommas);
  }
}

async function callGeminiWithTimeout<T>(
  promise: Promise<T>,
  timeoutMs = 45_000,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`AI_TIMEOUT: Gemini request exceeded ${Math.round(timeoutMs / 1000)}s.`));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function classifyGeminiError(err: unknown): {
  retryable: boolean;
  appError: AppError;
} {
  if (err instanceof AppError) {
    return { retryable: false, appError: err };
  }
  const msg = err instanceof Error ? err.message : String(err);
  const status =
    typeof err === 'object' && err !== null && 'status' in err
      ? Number((err as { status: unknown }).status)
      : undefined;

  if (/customer_verification_required|valid credit card/i.test(msg)) {
    return {
      retryable: false,
      appError: new AppError(
        'AI trip generation is paused: the Vercel AI Gateway for this project needs a credit card on file to unlock its free credits. Add one in your Vercel team settings under AI Gateway.',
        503,
        'AI_GATEWAY_BILLING_REQUIRED',
      ),
    };
  }

  if (
    status === 401 ||
    status === 403 ||
    /PERMISSION_DENIED|API_KEY_INVALID|API key not valid/i.test(msg)
  ) {
    return {
      retryable: false,
      appError: new AppError(
        isGeminiConfigured
          ? 'Gemini AI authentication failed on the server. Verify GEMINI_API_KEY configuration.'
          : 'AI Gateway authentication failed on the server. Verify the Vercel AI Gateway is enabled for this project.',
        502,
        'AI_AUTH_ERROR',
      ),
    };
  }

  if (status === 429 || /RESOURCE_EXHAUSTED|quota|rate limit/i.test(msg)) {
    return {
      retryable: false,
      appError: new AppError(
        'Gemini AI quota or rate limit reached. Please try again in a minute.',
        429,
        'AI_RATE_LIMITED',
      ),
    };
  }

  if (status === 404 || (/NOT_FOUND/i.test(msg) && /model/i.test(msg))) {
    return {
      retryable: false,
      appError: new AppError(
        'Configured Gemini AI model was not found upstream.',
        502,
        'AI_MODEL_NOT_FOUND',
      ),
    };
  }

  if (/AI_TIMEOUT/i.test(msg)) {
    return {
      retryable: true,
      appError: new AppError(
        'Gemini AI took too long to generate your itinerary. Please try again.',
        504,
        'AI_TIMEOUT',
      ),
    };
  }

  return {
    retryable: true,
    appError: new AppError(
      `Unable to generate structured itinerary right now: ${msg}`,
      502,
      'AI_GENERATION_FAILED',
    ),
  };
}

const aiActivitySchema = z.object({
  order: posInt(1),
  timeSlot: z.string().trim().min(1).catch('09:30 AM'),
  title: z.string().trim().min(1),
  placeName: z.string().trim().min(1),
  category: z
    .enum(['sightseeing', 'food', 'transit', 'stay', 'leisure', 'shopping'])
    .catch('sightseeing'),
  description: z.string().trim().min(1).catch('Curated itinerary stop.'),
  durationMinutes: posInt(60),
  estimatedCostINR: nonNegInt,
  distanceFromPrevKm: optNum.transform((n) => (n !== undefined && n >= 0 ? n : undefined)),
  travelTimeFromPrevMin: optNum.transform((n) => (n !== undefined && n >= 0 ? n : undefined)),
  breakNote: optStr,
  lat: optNum,
  lng: optNum,
  tips: optStr,
  verifiedStatus: z.enum(['verified-place', 'ai-estimate']).nullish().transform((v) => v ?? undefined),
});

const aiDaySchema = z.object({
  dayNumber: posInt(1),
  theme: z.string().trim().min(1).catch('Day Highlights'),
  summary: z.string().trim().min(1).catch('Balanced local exploration and meals.'),
  activities: z.array(aiActivitySchema).min(1),
});

const aiTripResponseSchema = z.object({
  title: z.string().trim().min(1),
  centerLat: z.coerce.number().finite().catch(20.5937),
  centerLng: z.coerce.number().finite().catch(78.9629),
  days: z.array(aiDaySchema).min(1),
  transportationGuide: z
    .object({
      overview: z.string().trim().min(1).catch('Compare rail, road, and local transit options below.'),
      gettingThere: z
        .array(
          z.object({
            mode: z.string().trim().min(1),
            routeSummary: z.string().trim().min(1),
            estimatedDuration: z.string().trim().min(1).catch('Varies by service'),
            estimatedCostPerPersonINR: nonNegInt,
            bookingNote: z.string().trim().min(1).catch('Check official IRCTC or state transport portals.'),
            certainty: z.enum(['verified-reference', 'estimate']).catch('estimate'),
          }),
        )
        .nullish()
        .transform((v) => v ?? []),
      localTransport: z
        .object({
          recommendedModes: stringList,
          walkingRoutesNote: z.string().trim().min(1).catch('Clustered stops allow short walks between highlights.'),
          estimatedDailyLocalINR: nonNegInt,
          tips: stringList,
        })
        .catch({
          recommendedModes: ['Auto-rickshaw', 'Cycle-rickshaw', 'Walking'],
          walkingRoutesNote: 'Most historic quarters are best explored on foot.',
          estimatedDailyLocalINR: 350,
          tips: ['Confirm fares upfront or use metered/app rides where available.'],
        }),
    })
    .catch({
      overview: 'Compare intercity train, bus, flight, and local transit options below.',
      gettingThere: [],
      localTransport: {
        recommendedModes: ['Auto-rickshaw', 'Walking', 'Local transit'],
        walkingRoutesNote: 'Walk between closely clustered local sights.',
        estimatedDailyLocalINR: 350,
        tips: ['Confirm local fares before starting rides.'],
      },
    }),
  budgetBreakdown: z.object({
    transportationINR: nonNegInt,
    accommodationINR: nonNegInt,
    foodINR: nonNegInt,
    localTravelINR: nonNegInt,
    sightseeingINR: nonNegInt,
    activitiesINR: nonNegInt,
    contingencyINR: nonNegInt,
    budgetStatus: z.enum(['within-budget', 'tight', 'exceeds-budget']).catch('within-budget'),
    explanation: z.string().trim().min(1).catch('Estimated group budget across transport, stay, food, and activities.'),
    adjustmentSuggestions: stringList,
  }),
  packingChecklist: z
    .array(
      z.object({
        label: z.string().trim().min(1),
        category: z
          .enum([
            'clothing',
            'footwear',
            'toiletries',
            'documents',
            'electronics',
            'medicines',
            'activity-specific',
            'bookings',
          ])
          .catch('clothing'),
        reason: optStr,
      }),
    )
    .nullish()
    .transform((v) => v ?? []),
  importantInfo: z
    .object({
      weatherSummary: z.string().trim().min(1).catch('Check seasonal weather conditions before departure.'),
      localFoodRecommendations: stringList,
      localCultureAndCustoms: stringList,
      localRulesAndPermits: stringList,
      safetyAdvice: stringList,
      bestTimesToVisit: stringList,
      mistakesToAvoid: stringList,
    })
    .catch({
      weatherSummary: 'Check local forecast before packing.',
      localFoodRecommendations: [],
      localCultureAndCustoms: ['Dress modestly at religious sites and remove footwear where requested.'],
      localRulesAndPermits: ['Carry valid government photo ID (Aadhaar / Passport / DL) for check-in.'],
      safetyAdvice: ['Keep digital copies of tickets and emergency numbers accessible offline.'],
      bestTimesToVisit: ['Early mornings offer softer light and smaller crowds.'],
      mistakesToAvoid: ['Avoid overpacking midday outdoor walks during peak afternoon heat.'],
    }),
});

const TRIP_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    centerLat: { type: Type.NUMBER },
    centerLng: { type: Type.NUMBER },
    days: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          dayNumber: { type: Type.INTEGER },
          theme: { type: Type.STRING },
          summary: { type: Type.STRING },
          activities: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                order: { type: Type.INTEGER },
                timeSlot: { type: Type.STRING },
                title: { type: Type.STRING },
                placeName: { type: Type.STRING },
                category: {
                  type: Type.STRING,
                  enum: ['sightseeing', 'food', 'transit', 'stay', 'leisure', 'shopping'],
                },
                description: { type: Type.STRING },
                durationMinutes: { type: Type.INTEGER },
                estimatedCostINR: { type: Type.NUMBER },
                distanceFromPrevKm: { type: Type.NUMBER },
                travelTimeFromPrevMin: { type: Type.NUMBER },
                breakNote: { type: Type.STRING },
                lat: { type: Type.NUMBER },
                lng: { type: Type.NUMBER },
                tips: { type: Type.STRING },
                verifiedStatus: {
                  type: Type.STRING,
                  enum: ['verified-place', 'ai-estimate'],
                },
              },
              required: [
                'order',
                'timeSlot',
                'title',
                'placeName',
                'category',
                'description',
                'durationMinutes',
                'estimatedCostINR',
              ],
            },
          },
        },
        required: ['dayNumber', 'theme', 'summary', 'activities'],
      },
    },
    transportationGuide: {
      type: Type.OBJECT,
      properties: {
        overview: { type: Type.STRING },
        gettingThere: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              mode: { type: Type.STRING },
              routeSummary: { type: Type.STRING },
              estimatedDuration: { type: Type.STRING },
              estimatedCostPerPersonINR: { type: Type.NUMBER },
              bookingNote: { type: Type.STRING },
              certainty: { type: Type.STRING, enum: ['verified-reference', 'estimate'] },
            },
            required: [
              'mode',
              'routeSummary',
              'estimatedDuration',
              'estimatedCostPerPersonINR',
              'bookingNote',
              'certainty',
            ],
          },
        },
        localTransport: {
          type: Type.OBJECT,
          properties: {
            recommendedModes: { type: Type.ARRAY, items: { type: Type.STRING } },
            walkingRoutesNote: { type: Type.STRING },
            estimatedDailyLocalINR: { type: Type.NUMBER },
            tips: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['recommendedModes', 'walkingRoutesNote', 'estimatedDailyLocalINR', 'tips'],
        },
      },
      required: ['overview', 'gettingThere', 'localTransport'],
    },
    budgetBreakdown: {
      type: Type.OBJECT,
      properties: {
        transportationINR: { type: Type.NUMBER },
        accommodationINR: { type: Type.NUMBER },
        foodINR: { type: Type.NUMBER },
        localTravelINR: { type: Type.NUMBER },
        sightseeingINR: { type: Type.NUMBER },
        activitiesINR: { type: Type.NUMBER },
        contingencyINR: { type: Type.NUMBER },
        budgetStatus: { type: Type.STRING, enum: ['within-budget', 'tight', 'exceeds-budget'] },
        explanation: { type: Type.STRING },
        adjustmentSuggestions: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
      required: [
        'transportationINR',
        'accommodationINR',
        'foodINR',
        'localTravelINR',
        'sightseeingINR',
        'activitiesINR',
        'contingencyINR',
        'budgetStatus',
        'explanation',
        'adjustmentSuggestions',
      ],
    },
    packingChecklist: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          label: { type: Type.STRING },
          category: {
            type: Type.STRING,
            enum: [
              'clothing',
              'footwear',
              'toiletries',
              'documents',
              'electronics',
              'medicines',
              'activity-specific',
              'bookings',
            ],
          },
          reason: { type: Type.STRING },
        },
        required: ['label', 'category'],
      },
    },
    importantInfo: {
      type: Type.OBJECT,
      properties: {
        weatherSummary: { type: Type.STRING },
        localFoodRecommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
        localCultureAndCustoms: { type: Type.ARRAY, items: { type: Type.STRING } },
        localRulesAndPermits: { type: Type.ARRAY, items: { type: Type.STRING } },
        safetyAdvice: { type: Type.ARRAY, items: { type: Type.STRING } },
        bestTimesToVisit: { type: Type.ARRAY, items: { type: Type.STRING } },
        mistakesToAvoid: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
      required: [
        'weatherSummary',
        'localFoodRecommendations',
        'localCultureAndCustoms',
        'localRulesAndPermits',
        'safetyAdvice',
        'bestTimesToVisit',
        'mistakesToAvoid',
      ],
    },
  },
  required: [
    'title',
    'centerLat',
    'centerLng',
    'days',
    'transportationGuide',
    'budgetBreakdown',
    'packingChecklist',
    'importantInfo',
  ],
};

function computeDefaultBudgetINR(input: GenerateTripInput): number {
  const totalTravellers = Math.max(1, input.adultsCount + input.childrenCount);
  const perPersonPerDay: Record<GenerateTripInput['budgetTier'], number> = {
    'ultra-budget': 1250,
    budget: 2300,
    moderate: 4200,
    comfort: 8000,
  };
  if (input.customBudgetINR && input.customBudgetINR > 0) {
    return input.customBudgetINR;
  }
  return Math.round(perPersonPerDay[input.budgetTier] * input.durationDays * totalTravellers);
}

function addDaysIso(startIso: string, offset: number): string {
  const d = new Date(startIso);
  if (Number.isNaN(d.getTime())) {
    const base = new Date();
    base.setDate(base.getDate() + offset + 7);
    return base.toISOString().slice(0, 10);
  }
  d.setDate(d.getDate() + offset);
  return d.toISOString().slice(0, 10);
}

function matchCuratedAttraction(
  placeName: string,
  title: string,
  knownAttractions: DestinationAttraction[],
): DestinationAttraction | null {
  const np = normalizePlaceKey(placeName);
  const nt = normalizePlaceKey(title);
  if (!np && !nt) return null;

  for (const attr of knownAttractions) {
    const na = normalizePlaceKey(attr.name);
    if (!na) continue;
    if (na === np || na === nt) return attr;
    if (np.length >= 5 && (na.includes(np) || np.includes(na))) return attr;
    if (nt.length >= 6 && (na.includes(nt) || nt.includes(na))) return attr;
  }
  return null;
}

/**
 * Recompute sequential Haversine distances and travel times across non-skipped activities.
 */
export function recomputeSequentialDistances(activities: Activity[], isHilly = false): Activity[] {
  let prevCoords: Coordinates | null = null;
  return activities.map((act, idx) => {
    const base = { ...act, order: idx + 1 };
    if (act.skipped) {
      return { ...base, distanceFromPrevKm: 0, travelTimeFromPrevMin: 0 };
    }
    if (!act.coordinates) {
      return base;
    }
    if (!prevCoords) {
      prevCoords = act.coordinates;
      return { ...base, distanceFromPrevKm: 0, travelTimeFromPrevMin: 0 };
    }
    const km = haversineKm(prevCoords, act.coordinates);
    prevCoords = act.coordinates;
    return {
      ...base,
      distanceFromPrevKm: km,
      travelTimeFromPrevMin: estimateTravelMinutesFromKm(km, isHilly),
    };
  });
}

type GeocodeLookupResult = Awaited<ReturnType<typeof geocodePlaceInIndia>>;

async function groundAndNormalizeActivities(
  rawActivities: z.infer<typeof aiActivitySchema>[],
  dayNumber: number,
  knownAttractions: DestinationAttraction[],
  centerCoords: Coordinates | null,
  destinationLabel: string,
  isHilly: boolean,
  seenPlacesGlobal: Set<string>,
  geocodeCache: Map<string, Promise<GeocodeLookupResult>>,
): Promise<Activity[]> {
  const uniqueActivities: z.infer<typeof aiActivitySchema>[] = [];

  for (const act of rawActivities) {
    const placeKey = normalizePlaceKey(act.placeName || act.title);
    if (
      act.category === 'sightseeing' &&
      placeKey.length >= 4 &&
      seenPlacesGlobal.has(placeKey)
    ) {
      continue;
    }
    if (act.category === 'sightseeing' && placeKey.length >= 4) {
      seenPlacesGlobal.add(placeKey);
    }
    uniqueActivities.push(act);
  }

  const grounded = await Promise.all(
    uniqueActivities.map(async (act, idx): Promise<Activity> => {
      const matchedKnown = matchCuratedAttraction(act.placeName, act.title, knownAttractions);
      let coordinates: Coordinates | null = null;
      let locationLabel = destinationLabel;
      let imageUrl: string | null = null;
      let verifiedStatus: 'verified-place' | 'ai-estimate' = 'ai-estimate';
      let priceCertainty: 'verified-curated' | 'estimate' = 'estimate';

      if (matchedKnown) {
        coordinates = matchedKnown.coordinates;
        locationLabel = matchedKnown.location || destinationLabel;
        imageUrl = matchedKnown.imageUrl ?? null;
        verifiedStatus = 'verified-place';
        if (matchedKnown.source === 'curated') {
          priceCertainty = 'verified-curated';
        }
      } else {
        const query = `${act.placeName}, ${destinationLabel}`;
        const cacheKey = normalizePlaceKey(query);
        let pending = geocodeCache.get(cacheKey);
        if (!pending) {
          pending = geocodePlaceInIndia(query, centerCoords, 65).catch(() => null);
          geocodeCache.set(cacheKey, pending);
        }
        const geocoded = await pending;

        if (geocoded) {
          coordinates = geocoded.coordinates;
          locationLabel = geocoded.displayName;
          verifiedStatus = 'verified-place';
        } else if (
          typeof act.lat === 'number' &&
          typeof act.lng === 'number' &&
          isValidIndiaCoordinates({ lat: act.lat, lng: act.lng })
        ) {
          const candidate = { lat: act.lat, lng: act.lng };
          if (!centerCoords || haversineKm(centerCoords, candidate) <= 45) {
            coordinates = candidate;
            verifiedStatus = 'ai-estimate';
          }
        }
      }

      return {
        id: `act-${dayNumber}-${idx + 1}-${crypto.randomUUID().slice(0, 4)}`,
        order: idx + 1,
        timeSlot: act.timeSlot,
        title: act.title,
        placeName: act.placeName,
        category: act.category,
        description: act.description,
        durationMinutes: act.durationMinutes,
        estimatedCostINR: Math.round(act.estimatedCostINR),
        distanceFromPrevKm: act.distanceFromPrevKm ?? 0,
        travelTimeFromPrevMin: act.travelTimeFromPrevMin ?? 0,
        breakNote: act.breakNote,
        coordinates,
        locationLabel,
        imageUrl,
        tips: act.tips,
        visited: false,
        skipped: false,
        verifiedStatus,
        priceCertainty,
      };
    }),
  );

  return recomputeSequentialDistances(grounded, isHilly);
}

export async function generateSmartTripWithAI(
  userId: string,
  input: GenerateTripInput,
): Promise<FullTripData> {
  const ai = getGeminiClient();
  const totalTravellers = Math.max(1, input.adultsCount + input.childrenCount);
  const targetBudgetINR = computeDefaultBudgetINR(input);
  const destinationList = input.destinations.map((d) =>
    d.state ? `${d.name} (${d.state})` : d.name,
  );

  // Resolve curated + live destination context & live weather in parallel BEFORE calling Gemini
  const resolvedDestinations = (
    await Promise.all(
      input.destinations.map(async (d) => {
        if (d.id) {
          const full = await getDestinationById(d.id);
          if (full) return full;
        }
        const curated = CURATED_DESTINATIONS.find(
          (c) => c.name.toLowerCase() === d.name.toLowerCase(),
        );
        if (curated) {
          return getDestinationById(curated.id);
        }
        return null;
      }),
    )
  ).filter((d): d is Destination => Boolean(d));

  const primaryResolved = resolvedDestinations[0] ?? null;
  let primaryCenter: Coordinates | null =
    primaryResolved?.coordinates ?? input.destinations[0]?.coordinates ?? null;
  if (!primaryCenter && input.destinations[0]?.name) {
    const geocodedDest = await geocodePlaceInIndia(input.destinations[0].name);
    primaryCenter = geocodedDest?.coordinates ?? null;
  }

  let originCoords: Coordinates | null = input.originCoordinates ?? null;
  if (!originCoords && input.originCity?.trim()) {
    const geocodedOrigin = await geocodePlaceInIndia(input.originCity.trim());
    originCoords = geocodedOrigin?.coordinates ?? null;
  }
  const approxOriginDistanceKm =
    originCoords && primaryCenter ? Math.round(haversineKm(originCoords, primaryCenter)) : null;

  let liveWeather: LiveWeatherSummary | undefined = primaryResolved?.liveWeather;
  if (!liveWeather && primaryCenter) {
    liveWeather = await getLiveWeather(primaryCenter);
  }

  const allKnownAttractions: DestinationAttraction[] = resolvedDestinations.flatMap(
    (d) => d.attractions,
  );

  const curatedContext = resolvedDestinations
    .map(
      (c) =>
        `- ${c.name}, ${c.state}: center (${c.coordinates.lat}, ${c.coordinates.lng}); verified places: ${c.attractions
          .map(
            (a) =>
              `${a.name} [${a.category}, ${a.coordinates.lat.toFixed(4)},${a.coordinates.lng.toFixed(4)}, entry ${a.entryFeeINR > 0 ? `₹${a.entryFeeINR}` : 'Free'}]`,
          )
          .join('; ')}; typical ₹${c.avgDailyBudgetMinINR}–₹${c.avgDailyBudgetMaxINR}/day/person`,
    )
    .join('\n');

  const weatherPromptContext =
    liveWeather?.status === 'live'
      ? `LIVE CURRENT WEATHER (Open-Meteo): ${liveWeather.currentTempC}°C (feels like ${liveWeather.apparentTempC}°C), ${liveWeather.conditionText}, wind ${liveWeather.windKmh} km/h. 5-day forecast: ${(liveWeather.forecastDays ?? [])
          .map((f) => `${f.date}: ${f.tempMinC}–${f.tempMaxC}°C ${f.conditionText}`)
          .join('; ')}. Clothing advice: ${liveWeather.clothingAdvice}`
      : 'Live weather forecast is currently unavailable; give honest seasonal climate guidance without claiming live current temperatures.';

  const prompt = `You are Safarly's expert Indian domestic travel planner. Build a complete, honest, realistic itinerary in INR (₹) for Indian domestic travel ONLY.

Trip Parameters:
- Destinations: ${destinationList.join(' -> ')}
- Starting / Origin City: ${input.originCity || 'Delhi'}${approxOriginDistanceKm ? ` (~${approxOriginDistanceKm} km straight-line distance to ${destinationList[0]})` : ''}
- Exact Duration: ${input.durationDays} day(s) — you MUST return exactly ${input.durationDays} day objects (Day 1 to Day ${input.durationDays}).
- Dates: ${input.flexibleDates ? `Flexible dates (preferred season/month: ${input.preferredMonth || 'Best upcoming season'})` : `${input.startDate || 'Upcoming'} to ${input.endDate || 'End of trip'}`}
- Travellers: ${input.adultsCount} adult(s), ${input.childrenCount} child(ren) (Total: ${totalTravellers}, type: ${input.travellerType})
- Budget Tier: ${input.budgetTier}
- Target Total Budget for entire group: ₹${targetBudgetINR.toLocaleString('en-IN')}
- Travel Pace: ${input.travelPace}
- Preferred Travel Style: ${input.travelStyle || 'Balanced Explorer'}
- Interests & Preferences: ${input.preferences.join(', ') || 'sightseeing, food, culture'}
- Preferred Transportation Modes: ${input.transportModes.join(', ') || 'train, local-transit'} (give concrete intercity corridor routes, travel durations & realistic INR fares from ${input.originCity || 'Delhi'} to ${destinationList[0]})

Verified Geography & Places Context:
${curatedContext || 'Use accurate real-world Indian geography and realistic INR pricing.'}

${weatherPromptContext}

CRITICAL HONESTY & QUALITY RULES:
1. Only include real, verifiable Indian landmarks, museums, eateries, cafés, markets, and viewpoints. Never invent fictional attractions or repeat the same landmark across multiple days.
2. Structure each day logically across Morning, Afternoon, and Evening (clustered geographically to minimize backtracking), with realistic start times, durationMinutes, and natural meal/rest breaks ("breakNote").
3. Distinguish verified facts vs estimates: mark transport routes with certainty ("verified-reference" for well-known rail/highway corridors, "estimate" for dynamic prices/times) and never pretend live ticket availability or exact live hotel rates exist.
4. Provide realistic 7-category INR costs for the WHOLE group of ${totalTravellers} travellers across ${input.durationDays} days: transportationINR (intercity), accommodationINR, foodINR, localTravelINR, sightseeingINR (entry tickets), activitiesINR, contingencyINR.
5. If ₹${targetBudgetINR} is unrealistically low for ${totalTravellers} people over ${input.durationDays} days including intercity transit from ${input.originCity || 'Delhi'}, set budgetStatus to "exceeds-budget" (or "tight") and provide honest, practical adjustmentSuggestions.
6. Include 10–14 practical packingChecklist items tailored to the live weather / terrain and planned activities across clothing, footwear, toiletries, documents, electronics, medicines, activity-specific, and bookings.
7. Include 4–6 authentic localFoodRecommendations (specific regional dishes & famous streets/eateries), localCultureAndCustoms, localRulesAndPermits, safetyAdvice, bestTimesToVisit, and mistakesToAvoid.`;

  let parsedData: z.infer<typeof aiTripResponseSchema> | null = null;
  let lastClassified: { retryable: boolean; appError: AppError } | null = null;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await callGeminiWithTimeout(
        ai.generateJson(prompt, TRIP_RESPONSE_SCHEMA),
        45_000,
      );

      const rawText = response.text ?? '';
      const jsonObj = extractAndParseGeminiJson(rawText);
      const checked = aiTripResponseSchema.safeParse(jsonObj);
      if (checked.success) {
        parsedData = checked.data;
        break;
      }
      const issues = checked.error.issues
        .slice(0, 4)
        .map((i) => `${i.path.join('.') || 'root'}: ${i.message}`)
        .join('; ');
      console.warn(`[Safarly AI] Schema mismatch (attempt ${attempt + 1}): ${issues}`);
      lastClassified = {
        retryable: true,
        appError: new AppError(
          `AI returned an incomplete itinerary format (${issues}). Please try again.`,
          502,
          'AI_INVALID_RESPONSE',
        ),
      };
    } catch (err) {
      console.error(`[Safarly AI] Trip generation failed (attempt ${attempt + 1}):`, err);
      lastClassified = classifyGeminiError(err);
      if (!lastClassified.retryable) {
        break;
      }
    }
  }

  if (!parsedData) {
    throw (
      lastClassified?.appError ??
      new AppError(
        'Unable to generate structured itinerary right now. Please try again.',
        502,
        'AI_GENERATION_FAILED',
      )
    );
  }

  const nowIso = new Date().toISOString();
  const baseStartDate = input.startDate || addDaysIso(nowIso.slice(0, 10), 7);
  const baseEndDate = input.endDate || addDaysIso(baseStartDate, input.durationDays - 1);
  const tripId = `trip-${crypto.randomUUID().slice(0, 8)}`;

  const resolvedCenter: Coordinates | null =
    primaryCenter ??
    (isValidIndiaCoordinates({ lat: parsedData.centerLat, lng: parsedData.centerLng })
      ? { lat: parsedData.centerLat, lng: parsedData.centerLng }
      : null);

  const isHilly = resolvedDestinations.some(
    (d) => d.styles.includes('mountains-hills') || d.tags.includes('mountains'),
  );
  const destLabel = input.destinations.map((d) => d.name).join(', ');
  const seenPlacesGlobal = new Set<string>();
  const geocodeCache = new Map<string, Promise<GeocodeLookupResult>>();

  const daysSlice = parsedData.days.slice(0, input.durationDays);
  const days: TripDay[] = await Promise.all(
    daysSlice.map(async (day, idx) => {
      const dayNum = idx + 1;
      const activities = await groundAndNormalizeActivities(
        day.activities,
        dayNum,
        allKnownAttractions,
        resolvedCenter,
        destLabel,
        isHilly,
        seenPlacesGlobal,
        geocodeCache,
      );
      const estimatedDayCostINR = activities.reduce((sum, a) => sum + a.estimatedCostINR, 0);
      return {
        id: `day-${dayNum}`,
        dayNumber: dayNum,
        date: addDaysIso(baseStartDate, idx),
        theme: day.theme,
        summary: day.summary,
        estimatedDayCostINR,
        activities,
        updatedAt: nowIso,
      };
    }),
  );

  const b = parsedData.budgetBreakdown;
  const estimatedTotalINR = Math.round(
    b.transportationINR +
      b.accommodationINR +
      b.foodINR +
      b.localTravelINR +
      b.sightseeingINR +
      b.activitiesINR +
      b.contingencyINR,
  );
  const perPersonINR = Math.round(estimatedTotalINR / totalTravellers);

  const budgetAssessment: BudgetAssessment = {
    status: b.budgetStatus,
    targetBudgetINR,
    estimatedTotalINR,
    perPersonINR,
    explanation: b.explanation,
    adjustmentSuggestions: b.adjustmentSuggestions,
  };

  const transportationGuide: TransportationGuide = parsedData.transportationGuide;
  const weatherPrefix =
    liveWeather?.status === 'live'
      ? `Live (${liveWeather.currentTempC}°C, ${liveWeather.conditionText}): `
      : '';
  const importantInfo: ImportantTravelInfo = {
    ...parsedData.importantInfo,
    weatherSummary: `${weatherPrefix}${parsedData.importantInfo.weatherSummary}`,
    liveWeather,
    emergencyHelplines: INDIAN_EMERGENCY_HELPLINES,
  };

  const checklist: ChecklistItem[] = parsedData.packingChecklist.map((item, idx) => ({
    id: `chk-${idx + 1}-${crypto.randomUUID().slice(0, 4)}`,
    label: item.label,
    category: item.category,
    reason: item.reason,
    isCompleted: false,
    isCustom: false,
    createdAt: nowIso,
  }));

  const trip: Trip = {
    id: tripId,
    userId,
    destinationId: primaryResolved?.id ?? input.destinations[0]?.id ?? null,
    destinationIds: input.destinations.map((d) => d.id).filter((v): v is string => Boolean(v)),
    title: parsedData.title,
    destinationName: input.destinations.map((d) => d.name).join(' → '),
    destinationNames: input.destinations.map((d) => d.name),
    originCity: input.originCity || 'Delhi',
    originCoordinates: originCoords,
    startDate: baseStartDate,
    endDate: baseEndDate,
    flexibleDates: input.flexibleDates,
    durationDays: input.durationDays,
    adultsCount: input.adultsCount,
    childrenCount: input.childrenCount,
    travellersCount: totalTravellers,
    travellerType: input.travellerType,
    budgetTier: input.budgetTier,
    travelPace: input.travelPace,
    travelStyle: input.travelStyle,
    interests: input.preferences,
    transportPreferences: input.transportModes,
    targetBudgetINR,
    estimatedTotalINR,
    actualSpentINR: 0,
    estimatedBreakdown: {
      transportationINR: Math.round(b.transportationINR),
      stayINR: Math.round(b.accommodationINR),
      transportINR: Math.round(b.localTravelINR),
      foodINR: Math.round(b.foodINR),
      sightseeingINR: Math.round(b.sightseeingINR),
      activitiesINR: Math.round(b.activitiesINR),
      contingencyINR: Math.round(b.contingencyINR),
      miscINR: Math.round(b.contingencyINR),
    },
    budgetAssessment,
    transportationGuide,
    importantInfo,
    centerCoordinates: resolvedCenter,
    coverImageUrl: primaryResolved?.imageUrl || '/images/hero-himalayas.jpg',
    status: 'upcoming',
    isFavourite: false,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  return {
    trip,
    days,
    expenses: [],
    checklist,
    notes: [],
  };
}

export async function regenerateTripDayWithAI(
  trip: Trip,
  day: TripDay,
  instruction: string,
): Promise<TripDay> {
  const ai = getGeminiClient();

  const dest = trip.destinationId ? await getDestinationById(trip.destinationId) : null;
  const knownAttractions = dest?.attractions ?? [];
  const isHilly = Boolean(dest?.styles.includes('mountains-hills'));

  const prompt = `Regenerate Day ${day.dayNumber} of this Indian domestic trip.
Trip: ${trip.title}
Destinations: ${trip.destinationName}
Travellers: ${trip.travellersCount} (${trip.travellerType})
Remaining/Target Budget Guidance: Target trip budget ₹${trip.targetBudgetINR}
Travel Pace: ${trip.travelPace}
Travel Style: ${trip.travelStyle || 'Balanced'}
Preferences: ${trip.interests.join(', ')}

Current Day ${day.dayNumber} Theme: ${day.theme}
Current Activities: ${day.activities.map((a) => `${a.timeSlot} ${a.title} (${a.placeName})`).join('; ')}

User Change Request: ${instruction || 'Optimize flow, reduce backtracking, and keep realistic INR costs.'}

Return a single updated Day object in JSON with real Indian places, times, breakNotes, distances, travel times, and INR costs.`;

  const singleDaySchema = {
    type: Type.OBJECT,
    properties: {
      dayNumber: { type: Type.INTEGER },
      theme: { type: Type.STRING },
      summary: { type: Type.STRING },
      activities: TRIP_RESPONSE_SCHEMA.properties.days.items.properties.activities,
    },
    required: ['dayNumber', 'theme', 'summary', 'activities'],
  };

  let parsedDay: z.infer<typeof aiDaySchema>;
  try {
    const response = await callGeminiWithTimeout(
      ai.generateJson(prompt, singleDaySchema),
      35_000,
    );
    const jsonObj = extractAndParseGeminiJson(response.text ?? '');
    const checked = aiDaySchema.safeParse(jsonObj);
    if (!checked.success) {
      throw new AppError('Could not regenerate this day cleanly. Please try again.', 502, 'AI_INVALID_RESPONSE');
    }
    parsedDay = checked.data;
  } catch (err) {
    console.error('[Safarly AI] Day regeneration failed:', err);
    throw classifyGeminiError(err).appError;
  }

  const nowIso = new Date().toISOString();
  const activities = await groundAndNormalizeActivities(
    parsedDay.activities,
    day.dayNumber,
    knownAttractions,
    trip.centerCoordinates,
    trip.destinationName,
    isHilly,
    new Set<string>(),
    new Map<string, Promise<GeocodeLookupResult>>(),
  );

  return {
    ...day,
    theme: parsedDay.theme,
    summary: parsedDay.summary,
    activities,
    estimatedDayCostINR: activities.reduce((sum, a) => sum + a.estimatedCostINR, 0),
    updatedAt: nowIso,
  };
}

export async function askTripAssistantWithAI(
  fullTrip: FullTripData,
  question: string,
  history: AssistantMessage[] = [],
): Promise<{ reply: string; suggestedActions: string[] }> {
  const ai = getGeminiClient();
  const { trip, days, expenses } = fullTrip;
  const remainingBudgetINR = trip.targetBudgetINR - trip.actualSpentINR;

  const itinerarySummary = days
    .map(
      (d) =>
        `Day ${d.dayNumber} (${d.theme}): ` +
        d.activities
          .filter((a) => !a.skipped)
          .map((a) => `${a.timeSlot} ${a.placeName}${a.visited ? ' [VISITED]' : ''}`)
          .join(' -> '),
    )
    .join('\n');

  const historyText = history
    .slice(-6)
    .map((m) => `${m.role === 'user' ? 'Traveller' : 'Safarly Assistant'}: ${m.content}`)
    .join('\n');

  const prompt = `You are Safarly's on-trip AI Travel Companion for domestic India travel. Give practical, concise, honest advice in INR (₹). Clearly distinguish verified facts from rough estimates and never claim live seat availability, live weather radar, or GPS monitoring.

Active Trip Context:
- Trip: ${trip.title} (${trip.destinationName})
- Origin: ${trip.originCity || 'Not set'} | Duration: ${trip.durationDays} days | Travellers: ${trip.travellersCount} (${trip.travellerType})
- Target Budget: ₹${trip.targetBudgetINR.toLocaleString('en-IN')} | Actual Spent So Far: ₹${trip.actualSpentINR.toLocaleString('en-IN')} | Remaining: ₹${remainingBudgetINR.toLocaleString('en-IN')}
- Recent Expenses Count: ${expenses.length}
- Weather Context: ${trip.importantInfo?.weatherSummary || 'Seasonal Indian weather'}

Itinerary:
${itinerarySummary}

Recent Conversation:
${historyText || 'None'}

Traveller Question: ${question}

Return JSON with "reply" (clear formatted helpful advice in plain text with bullet points if useful) and "suggestedActions" (up to 3 short optional next-step action tips).`;

  try {
    const response = await callGeminiWithTimeout(
      ai.generateJson(prompt, {
        type: Type.OBJECT,
        properties: {
          reply: { type: Type.STRING },
          suggestedActions: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ['reply', 'suggestedActions'],
      }),
      30_000,
    );

    const parsed = z
      .object({
        reply: z.string().trim().min(1),
        suggestedActions: z
          .array(z.string())
          .nullish()
          .transform((arr) => (Array.isArray(arr) ? arr.slice(0, 4) : [])),
      })
      .safeParse(extractAndParseGeminiJson(response.text ?? ''));

    if (!parsed.success) {
      throw new AppError('Could not process assistant response.', 502, 'AI_INVALID_RESPONSE');
    }

    return parsed.data;
  } catch (err) {
    console.error('[Safarly AI] Assistant request failed:', err);
    throw classifyGeminiError(err).appError;
  }
}
