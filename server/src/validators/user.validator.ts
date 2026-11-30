import { z } from 'zod';

export const updateProfileSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(1, 'Display name is required')
    .max(80, 'Display name must be 80 characters or fewer'),
  homeCity: z
    .string()
    .trim()
    .max(80, 'Home city must be 80 characters or fewer')
    .optional()
    .default(''),
  preferences: z.object({
    budgetTier: z.enum(['budget', 'moderate', 'comfort']),
    travelPace: z.enum(['relaxed', 'balanced', 'packed']),
    interests: z
      .array(z.string().trim().min(1).max(40))
      .max(12, 'Please select up to 12 interests'),
  }),
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
