import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import type {
  ChecklistItem,
  Expense,
  FullTripData,
  Trip,
  TripDay,
  TripNote,
  UserPreferences,
  UserProfile,
} from '../../../shared/types/index.js';
import { isFirebaseAdminConfigured } from '../config/env.js';
import { getAdminDb } from '../config/firebase.js';

// Serverless deployments have a read-only filesystem except for /tmp.
const LOCAL_DATA_FILE = process.env.VERCEL
  ? path.join(os.tmpdir(), '.safarly-data.json')
  : path.resolve(process.cwd(), '.safarly-data.json');

interface LocalStoreSchema {
  profiles: Record<string, UserProfile>;
  favourites: Record<string, string[]>;
  trips: Record<string, FullTripData>;
}

const DEFAULT_PREFERENCES: UserPreferences = {
  budgetTier: 'budget',
  travelPace: 'balanced',
  interests: ['heritage', 'food', 'nature'],
};

let memoryCache: LocalStoreSchema | null = null;
let writeQueue: Promise<void> = Promise.resolve();

function serializeTimestamp(value: unknown, fallbackIso: string): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string' && value.length > 0) {
    return value;
  }
  return fallbackIso;
}

async function readLocalStore(): Promise<LocalStoreSchema> {
  if (memoryCache) return memoryCache;
  try {
    const raw = await fs.readFile(LOCAL_DATA_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<LocalStoreSchema>;
    memoryCache = {
      profiles: parsed.profiles ?? {},
      favourites: parsed.favourites ?? {},
      trips: parsed.trips ?? {},
    };
  } catch {
    memoryCache = {
      profiles: {},
      favourites: {},
      trips: {},
    };
  }
  return memoryCache;
}

async function writeLocalStore(data: LocalStoreSchema): Promise<void> {
  memoryCache = data;
  writeQueue = writeQueue.then(async () => {
    try {
      await fs.writeFile(LOCAL_DATA_FILE, JSON.stringify(data, null, 2), 'utf-8');
    } catch (err) {
      console.warn('Unable to flush local Safarly store:', err);
    }
  });
  await writeQueue;
}

async function useFirestoreSafely<T>(
  firestoreFn: () => Promise<T>,
  fallbackFn: () => Promise<T>,
): Promise<T> {
  if (!isFirebaseAdminConfigured) {
    return fallbackFn();
  }
  try {
    return await firestoreFn();
  } catch (err) {
    const code = typeof err === 'object' && err !== null && 'code' in err ? (err as { code: unknown }).code : undefined;
    const message = err instanceof Error ? err.message : String(err);
    // 5 NOT_FOUND (Firestore database not created), 7 PERMISSION_DENIED, 16 UNAUTHENTICATED
    if (
      code === 5 ||
      code === 7 ||
      code === 16 ||
      message.includes('PERMISSION_DENIED') ||
      message.includes('UNAUTHENTICATED') ||
      message.includes('Could not load the default credentials') ||
      message.includes('Failed to parse private key')
    ) {
      console.warn('Firestore unavailable, using local fallback store:', message);
      return fallbackFn();
    }
    throw err;
  }
}

export async function getOrCreateProfileRecord(uid: string): Promise<UserProfile> {
  return useFirestoreSafely(
    async () => {
      const db = getAdminDb();
      const userRef = db.collection('users').doc(uid);
      const snapshot = await userRef.get();
      const nowIso = new Date().toISOString();
      if (snapshot.exists) {
        const data = snapshot.data() ?? {};
        const rawPrefs = (data.preferences ?? {}) as Partial<UserPreferences>;
        return {
          uid,
          email: typeof data.email === 'string' ? data.email : '',
          displayName: typeof data.displayName === 'string' && data.displayName ? data.displayName : 'Traveller',
          photoURL: typeof data.photoURL === 'string' ? data.photoURL : null,
          homeCity: typeof data.homeCity === 'string' ? data.homeCity : '',
          preferences: {
            budgetTier: rawPrefs.budgetTier ?? DEFAULT_PREFERENCES.budgetTier,
            travelPace: rawPrefs.travelPace ?? DEFAULT_PREFERENCES.travelPace,
            interests: Array.isArray(rawPrefs.interests) ? rawPrefs.interests : DEFAULT_PREFERENCES.interests,
          },
          savedDestinationIds: Array.isArray(data.savedDestinationIds) ? (data.savedDestinationIds as string[]) : [],
          createdAt: serializeTimestamp(data.createdAt, nowIso),
          updatedAt: serializeTimestamp(data.updatedAt, nowIso),
        };
      }
      const created: UserProfile = {
        uid,
        email: '',
        displayName: 'Traveller',
        photoURL: null,
        homeCity: '',
        preferences: DEFAULT_PREFERENCES,
        savedDestinationIds: [],
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await userRef.set({
        ...created,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      return created;
    },
    async () => {
      const store = await readLocalStore();
      if (store.profiles[uid]) {
        return {
          ...store.profiles[uid],
          savedDestinationIds: store.favourites[uid] ?? store.profiles[uid].savedDestinationIds ?? [],
        };
      }
      const nowIso = new Date().toISOString();
      const created: UserProfile = {
        uid,
        email: '',
        displayName: 'Traveller',
        photoURL: null,
        homeCity: '',
        preferences: DEFAULT_PREFERENCES,
        savedDestinationIds: store.favourites[uid] ?? [],
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      store.profiles[uid] = created;
      await writeLocalStore(store);
      return created;
    },
  );
}

export async function updateProfileRecord(
  uid: string,
  payload: { displayName: string; homeCity?: string; preferences: UserPreferences },
): Promise<UserProfile> {
  return useFirestoreSafely(
    async () => {
      const db = getAdminDb();
      const userRef = db.collection('users').doc(uid);
      await userRef.set(
        {
          uid,
          email: '',
          displayName: payload.displayName,
          homeCity: payload.homeCity ?? '',
          preferences: payload.preferences,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
      return getOrCreateProfileRecord(uid);
    },
    async () => {
      const store = await readLocalStore();
      const existing = await getOrCreateProfileRecord(uid);
      const updated: UserProfile = {
        ...existing,
        displayName: payload.displayName,
        homeCity: payload.homeCity ?? '',
        preferences: payload.preferences,
        updatedAt: new Date().toISOString(),
      };
      store.profiles[uid] = updated;
      await writeLocalStore(store);
      return updated;
    },
  );
}

export async function getFavouriteIds(uid: string): Promise<string[]> {
  return useFirestoreSafely(
    async () => {
      const profile = await getOrCreateProfileRecord(uid);
      return profile.savedDestinationIds ?? [];
    },
    async () => {
      const store = await readLocalStore();
      return store.favourites[uid] ?? [];
    },
  );
}

export async function toggleFavouriteDestination(
  uid: string,
  destinationId: string,
): Promise<{ savedIds: string[]; isSaved: boolean }> {
  return useFirestoreSafely(
    async () => {
      const db = getAdminDb();
      const userRef = db.collection('users').doc(uid);
      const current = await getFavouriteIds(uid);
      const exists = current.includes(destinationId);
      const next = exists
        ? current.filter((id) => id !== destinationId)
        : [...current, destinationId];
      await userRef.set(
        { savedDestinationIds: next, updatedAt: FieldValue.serverTimestamp() },
        { merge: true },
      );
      return { savedIds: next, isSaved: !exists };
    },
    async () => {
      const store = await readLocalStore();
      const current = store.favourites[uid] ?? [];
      const exists = current.includes(destinationId);
      const next = exists
        ? current.filter((id) => id !== destinationId)
        : [...current, destinationId];
      store.favourites[uid] = next;
      if (store.profiles[uid]) {
        store.profiles[uid].savedDestinationIds = next;
      }
      await writeLocalStore(store);
      return { savedIds: next, isSaved: !exists };
    },
  );
}

export async function saveFullTripRecord(fullTrip: FullTripData): Promise<FullTripData> {
  return useFirestoreSafely(
    async () => {
      const db = getAdminDb();
      const tripRef = db.collection('trips').doc(fullTrip.trip.id);
      await tripRef.set(fullTrip.trip);
      const batch = db.batch();
      for (const day of fullTrip.days) {
        batch.set(tripRef.collection('days').doc(day.id), day);
      }
      for (const item of fullTrip.checklist) {
        batch.set(tripRef.collection('checklist').doc(item.id), item);
      }
      for (const exp of fullTrip.expenses) {
        batch.set(tripRef.collection('expenses').doc(exp.id), exp);
      }
      for (const note of fullTrip.notes) {
        batch.set(tripRef.collection('notes').doc(note.id), note);
      }
      await batch.commit();
      return fullTrip;
    },
    async () => {
      const store = await readLocalStore();
      store.trips[fullTrip.trip.id] = fullTrip;
      await writeLocalStore(store);
      return fullTrip;
    },
  );
}

export async function listTripsForUser(uid: string): Promise<Trip[]> {
  return useFirestoreSafely(
    async () => {
      const db = getAdminDb();
      const snap = await db.collection('trips').where('userId', '==', uid).get();
      return snap.docs
        .map((d) => d.data() as Trip)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    },
    async () => {
      const store = await readLocalStore();
      return Object.values(store.trips)
        .map((entry) => entry.trip)
        .filter((trip) => trip.userId === uid)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    },
  );
}

export async function getFullTripRecord(tripId: string): Promise<FullTripData | null> {
  return useFirestoreSafely(
    async () => {
      const db = getAdminDb();
      const tripRef = db.collection('trips').doc(tripId);
      const tripSnap = await tripRef.get();
      if (!tripSnap.exists) return null;
      const [daysSnap, expSnap, chkSnap, notesSnap] = await Promise.all([
        tripRef.collection('days').orderBy('dayNumber', 'asc').get(),
        tripRef.collection('expenses').get(),
        tripRef.collection('checklist').get(),
        tripRef.collection('notes').get(),
      ]);
      return {
        trip: tripSnap.data() as Trip,
        days: daysSnap.docs.map((d) => d.data() as TripDay),
        expenses: expSnap.docs.map((d) => d.data() as Expense),
        checklist: chkSnap.docs.map((d) => d.data() as ChecklistItem),
        notes: notesSnap.docs.map((d) => d.data() as TripNote),
      };
    },
    async () => {
      const store = await readLocalStore();
      return store.trips[tripId] ?? null;
    },
  );
}

export async function updateFullTripRecord(
  tripId: string,
  updater: (current: FullTripData) => FullTripData,
): Promise<FullTripData | null> {
  const existing = await getFullTripRecord(tripId);
  if (!existing) return null;
  const next = updater(existing);
  next.trip.updatedAt = new Date().toISOString();
  await saveFullTripRecord(next);
  return next;
}

export async function deleteTripRecord(tripId: string): Promise<boolean> {
  return useFirestoreSafely(
    async () => {
      const db = getAdminDb();
      const tripRef = db.collection('trips').doc(tripId);
      const snap = await tripRef.get();
      if (!snap.exists) return false;
      const subcollections = ['days', 'expenses', 'checklist', 'notes'];
      for (const sub of subcollections) {
        const docs = await tripRef.collection(sub).listDocuments();
        for (const docRef of docs) {
          await docRef.delete();
        }
      }
      await tripRef.delete();
      return true;
    },
    async () => {
      const store = await readLocalStore();
      if (!store.trips[tripId]) return false;
      delete store.trips[tripId];
      await writeLocalStore(store);
      return true;
    },
  );
}
