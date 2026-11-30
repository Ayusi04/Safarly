import { z } from 'zod';

export const generateTripSchema = z.object({
  destinations: z
    .array(
      z.object({
        id: z.string().optional(),
        name: z.string().trim().min(1, 'Destination name is required').max(120),
        state: z.string().trim().max(120).optional(),
        coordinates: z
          .object({
            lat: z.number(),
            lng: z.number(),
          })
          .nullable()
          .optional(),
      }),
    )
    .min(1, 'Select at least one Indian destination')
    .max(5, 'Please select up to 5 destinations per trip'),
  originCity: z.string().trim().max(100).default('Delhi'),
  originCoordinates: z
    .object({
      lat: z.number(),
      lng: z.number(),
    })
    .nullable()
    .optional(),
  durationDays: z.coerce.number().int().min(1).max(21),
  startDate: z.string().trim().optional(),
  endDate: z.string().trim().optional(),
  flexibleDates: z.boolean().default(false),
  preferredMonth: z.string().trim().max(40).optional(),
  adultsCount: z.coerce.number().int().min(1).max(20).default(1),
  childrenCount: z.coerce.number().int().min(0).max(20).default(0),
  travellerType: z.enum(['solo', 'couple', 'friends', 'family']).default('solo'),
  budgetTier: z.enum(['ultra-budget', 'budget', 'moderate', 'comfort']).default('budget'),
  customBudgetINR: z.coerce.number().nonnegative().optional(),
  preferences: z
    .array(
      z.enum([
        'adventure',
        'sightseeing',
        'relaxation',
        'food',
        'shopping',
        'nature',
        'culture',
        'photography',
      ]),
    )
    .default(['sightseeing', 'food', 'culture']),
  transportModes: z
    .array(z.enum(['train', 'bus', 'flight', 'personal-vehicle', 'local-transit']))
    .default(['train', 'local-transit']),
  travelPace: z.enum(['relaxed', 'balanced', 'packed']).default('balanced'),
  travelStyle: z.string().trim().max(80).optional(),
});

export const updateTripSchema = z.object({
  title: z.string().trim().min(1).max(140).optional(),
  status: z.enum(['planning', 'upcoming', 'current', 'completed', 'archived']).optional(),
  targetBudgetINR: z.coerce.number().positive().optional(),
  isFavourite: z.boolean().optional(),
});

export const updateTripDaySchema = z.object({
  theme: z.string().trim().min(1).max(160).optional(),
  activities: z
    .array(
      z.object({
        id: z.string().min(1),
        order: z.number().int().positive(),
        timeSlot: z.string().min(1),
        title: z.string().min(1),
        placeName: z.string().min(1),
        category: z.enum(['sightseeing', 'food', 'transit', 'stay', 'leisure', 'shopping']),
        description: z.string(),
        durationMinutes: z.number().int().positive(),
        estimatedCostINR: z.number().nonnegative(),
        distanceFromPrevKm: z.number().nonnegative().optional(),
        travelTimeFromPrevMin: z.number().nonnegative().optional(),
        breakNote: z.string().optional(),
        coordinates: z
          .object({
            lat: z.number(),
            lng: z.number(),
          })
          .nullable(),
        tips: z.string().optional(),
        locationLabel: z.string().optional(),
        imageUrl: z.string().nullable().optional(),
        visited: z.boolean().optional(),
        skipped: z.boolean().optional(),
        verifiedStatus: z.enum(['verified-place', 'ai-estimate']).optional(),
        priceCertainty: z.enum(['verified-curated', 'estimate']).optional(),
      }),
    )
    .optional(),
});

export const regenerateDaySchema = z.object({
  instruction: z.string().trim().max(400).default('Optimize stops and budget for this day.'),
});

export const addExpenseSchema = z.object({
  title: z.string().trim().min(1, 'Expense title is required').max(120),
  category: z.enum([
    'transportation',
    'stay',
    'transport',
    'food',
    'sightseeing',
    'activities',
    'contingency',
    'misc',
  ]),
  amountINR: z.coerce.number().positive('Amount must be greater than ₹0'),
  dayNumber: z.coerce.number().int().positive().nullable().optional(),
  spentAt: z.string().optional(),
  notes: z.string().trim().max(240).optional(),
});

export const addChecklistSchema = z.object({
  label: z.string().trim().min(1, 'Checklist label is required').max(160),
  category: z.enum([
    'documents',
    'clothing',
    'footwear',
    'toiletries',
    'electronics',
    'medicines',
    'activity-specific',
    'bookings',
    'health',
  ]),
  reason: z.string().trim().max(180).optional(),
});

export const updateChecklistSchema = z.object({
  isCompleted: z.boolean(),
});

export const addNoteSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(120),
  content: z.string().trim().min(1, 'Content is required').max(1500),
  category: z.enum(['note', 'saved-place', 'memory']).default('note'),
  placeName: z.string().trim().max(120).optional(),
});

export const assistantChatSchema = z.object({
  question: z.string().trim().min(1, 'Ask a question').max(600),
  history: z
    .array(
      z.object({
        id: z.string(),
        role: z.enum(['user', 'assistant']),
        content: z.string(),
        createdAt: z.string(),
      }),
    )
    .optional()
    .default([]),
});
