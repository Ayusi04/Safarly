import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';

// Load environment variables from server/.env or repo root .env regardless of cwd
const candidateEnvPaths = [
  path.resolve(process.cwd(), '.env'),
  path.resolve(process.cwd(), '../.env'),
  path.resolve(process.cwd(), 'server/.env'),
];

for (const envPath of candidateEnvPaths) {
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath });
  }
}

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  SERVE_CLIENT: z
    .string()
    .optional()
    .transform((val) => val !== 'false'),
  CLIENT_DIST_PATH: z.string().optional(),
  CORS_ORIGIN: z.string().default(''),
  FIREBASE_PROJECT_ID: z.string().optional().default(''),
  FIREBASE_CLIENT_EMAIL: z.string().optional().default(''),
  FIREBASE_PRIVATE_KEY: z.string().optional().default(''),
  GEMINI_API_KEY: z.string().optional().default(''),
  GOOGLE_MAPS_SERVER_API_KEY: z.string().optional().default(''),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;

export const isFirebaseAdminConfigured = Boolean(
  env.FIREBASE_PROJECT_ID.trim() &&
    env.FIREBASE_CLIENT_EMAIL.trim() &&
    env.FIREBASE_PRIVATE_KEY.trim(),
);

export const isGeminiConfigured = Boolean(env.GEMINI_API_KEY.trim());
export const isGoogleMapsServerConfigured = Boolean(env.GOOGLE_MAPS_SERVER_API_KEY.trim());
