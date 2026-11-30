import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { env, isFirebaseAdminConfigured } from './env.js';
import { AppError } from '../utils/AppError.js';

let firebaseApp: App | null = null;

function normalizePrivateKey(rawKey: string): string {
  return rawKey
    .trim()
    .replace(/^["']|["']$/g, '')
    .replace(/\\n/g, '\n');
}

function ensureFirebaseAdminApp(): App {
  if (!isFirebaseAdminConfigured) {
    throw new AppError(
      'Firebase Admin is not configured yet. Add FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY to server/.env.',
      503,
      'FIREBASE_NOT_CONFIGURED',
    );
  }

  if (firebaseApp) {
    return firebaseApp;
  }

  const existingApps = getApps();
  const namedApp = existingApps.find((app) => app.name === '[DEFAULT]');
  if (namedApp) {
    firebaseApp = namedApp;
    return firebaseApp;
  }

  firebaseApp = initializeApp({
    credential: cert({
      projectId: env.FIREBASE_PROJECT_ID.trim(),
      clientEmail: env.FIREBASE_CLIENT_EMAIL.trim(),
      privateKey: normalizePrivateKey(env.FIREBASE_PRIVATE_KEY),
    }),
  });

  return firebaseApp;
}

export function getAdminDb(): Firestore {
  return getFirestore(ensureFirebaseAdminApp());
}
