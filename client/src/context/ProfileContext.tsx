import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import type { TravelStyleId, UserPreferences, UserProfile } from '@shared/types';
import { ApiError, apiRequest } from '@/lib/api';
import { firebaseDb } from '@/lib/firebase';

export interface UpdateProfilePayload {
  displayName: string;
  homeCity: string;
  preferences: UserPreferences;
}

interface ProfileContextValue {
  profile: UserProfile | null;
  profileLoading: boolean;
  savedDestinationIds: string[];
  selectedStyles: TravelStyleId[];
  setSelectedStyles: (styles: TravelStyleId[]) => void;
  toggleSelectedStyle: (style: TravelStyleId) => void;
  toggleSavedDestination: (destinationId: string) => Promise<boolean>;
  refreshProfile: () => Promise<void>;
  updateUserProfile: (payload: UpdateProfilePayload) => Promise<UserProfile>;
}

const DEFAULT_PROFILE_ID = 'guest';
const LOCAL_STORAGE_KEY = 'safarly_guest_profile';
const LOCAL_SAVED_KEY = 'safarly_saved_destinations';
const LOCAL_STYLES_KEY = 'safarly_selected_styles';

const DEFAULT_PREFERENCES: UserPreferences = {
  budgetTier: 'budget',
  travelPace: 'balanced',
  interests: ['heritage', 'food', 'nature'],
};

function buildDefaultProfile(overrides?: Partial<UserProfile>): UserProfile {
  const nowIso = new Date().toISOString();
  return {
    uid: DEFAULT_PROFILE_ID,
    email: '',
    displayName: overrides?.displayName?.trim() || 'Traveller',
    photoURL: null,
    homeCity: overrides?.homeCity ?? '',
    preferences: overrides?.preferences ?? DEFAULT_PREFERENCES,
    savedDestinationIds: overrides?.savedDestinationIds ?? [],
    createdAt: overrides?.createdAt || nowIso,
    updatedAt: nowIso,
  };
}

function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLocalJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota or privacy mode errors
  }
}

function serializeFirestoreTimestamp(value: unknown, fallbackIso: string): string {
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as { toDate: () => Date }).toDate === 'function'
  ) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof value === 'string' && value.length > 0) {
    return value;
  }
  return fallbackIso;
}

async function getOrCreateClientFirestoreProfile(): Promise<UserProfile> {
  if (!firebaseDb) {
    const cached = readLocalJson<UserProfile | null>(LOCAL_STORAGE_KEY, null);
    if (cached) return cached;
    const initial = buildDefaultProfile();
    writeLocalJson(LOCAL_STORAGE_KEY, initial);
    return initial;
  }

  const userRef = doc(firebaseDb, 'users', DEFAULT_PROFILE_ID);
  const snapshot = await getDoc(userRef);
  const nowIso = new Date().toISOString();

  if (snapshot.exists()) {
    const data = snapshot.data() as Record<string, unknown>;
    const rawPrefs = (data.preferences ?? {}) as Partial<UserPreferences>;
    return {
      uid: DEFAULT_PROFILE_ID,
      email: typeof data.email === 'string' ? data.email : '',
      displayName: typeof data.displayName === 'string' && data.displayName ? data.displayName : 'Traveller',
      photoURL: typeof data.photoURL === 'string' ? data.photoURL : null,
      homeCity: typeof data.homeCity === 'string' ? data.homeCity : '',
      preferences: {
        budgetTier: rawPrefs.budgetTier ?? DEFAULT_PREFERENCES.budgetTier,
        travelPace: rawPrefs.travelPace ?? DEFAULT_PREFERENCES.travelPace,
        interests: Array.isArray(rawPrefs.interests) ? rawPrefs.interests : DEFAULT_PREFERENCES.interests,
      },
      savedDestinationIds: Array.isArray(data.savedDestinationIds)
        ? (data.savedDestinationIds as string[])
        : [],
      createdAt: serializeFirestoreTimestamp(data.createdAt, nowIso),
      updatedAt: serializeFirestoreTimestamp(data.updatedAt, nowIso),
    };
  }

  const fallback = buildDefaultProfile();
  await setDoc(userRef, {
    uid: fallback.uid,
    email: fallback.email,
    displayName: fallback.displayName,
    photoURL: fallback.photoURL,
    homeCity: fallback.homeCity ?? '',
    preferences: DEFAULT_PREFERENCES,
    savedDestinationIds: [],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  return fallback;
}

const ProfileContext = createContext<ProfileContextValue | undefined>(undefined);

export function ProfileProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<UserProfile | null>(
    () => readLocalJson<UserProfile | null>(LOCAL_STORAGE_KEY, null) ?? buildDefaultProfile(),
  );
  const [profileLoading, setProfileLoading] = useState<boolean>(false);
  const [savedDestinationIds, setSavedDestinationIds] = useState<string[]>(() =>
    readLocalJson<string[]>(LOCAL_SAVED_KEY, []),
  );
  const [selectedStyles, setSelectedStylesState] = useState<TravelStyleId[]>(() =>
    readLocalJson<TravelStyleId[]>(LOCAL_STYLES_KEY, []),
  );

  const loadProfile = useCallback(async () => {
    setProfileLoading(true);
    try {
      const [loaded, favs] = await Promise.all([
        apiRequest<UserProfile>('/api/users/me'),
        apiRequest<{ savedIds: string[] }>('/api/users/me/favourites').catch(() => ({
          savedIds: readLocalJson<string[]>(LOCAL_SAVED_KEY, []),
        })),
      ]);
      setProfile(loaded);
      writeLocalJson(LOCAL_STORAGE_KEY, loaded);
      const mergedFavs = favs.savedIds.length > 0 ? favs.savedIds : loaded.savedDestinationIds ?? [];
      setSavedDestinationIds(mergedFavs);
      writeLocalJson(LOCAL_SAVED_KEY, mergedFavs);
    } catch (err) {
      if (err instanceof ApiError && err.status === 503 && firebaseDb) {
        try {
          const clientProfile = await getOrCreateClientFirestoreProfile();
          setProfile(clientProfile);
          writeLocalJson(LOCAL_STORAGE_KEY, clientProfile);
          if (clientProfile.savedDestinationIds) {
            setSavedDestinationIds(clientProfile.savedDestinationIds);
            writeLocalJson(LOCAL_SAVED_KEY, clientProfile.savedDestinationIds);
          }
          return;
        } catch {
          // Fall through to local cache
        }
      }
      const fallback = readLocalJson<UserProfile | null>(LOCAL_STORAGE_KEY, null) ?? buildDefaultProfile();
      setProfile(fallback);
    } finally {
      setProfileLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  const setSelectedStyles = useCallback((styles: TravelStyleId[]) => {
    setSelectedStylesState(styles);
    writeLocalJson(LOCAL_STYLES_KEY, styles);
  }, []);

  const toggleSelectedStyle = useCallback((style: TravelStyleId) => {
    setSelectedStylesState((prev) => {
      const next = prev.includes(style)
        ? prev.filter((item) => item !== style)
        : [...prev, style];
      writeLocalJson(LOCAL_STYLES_KEY, next);
      return next;
    });
  }, []);

  const toggleSavedDestination = useCallback(
    async (destinationId: string): Promise<boolean> => {
      const currentlySaved = savedDestinationIds.includes(destinationId);
      const optimisticNext = currentlySaved
        ? savedDestinationIds.filter((id) => id !== destinationId)
        : [...savedDestinationIds, destinationId];

      setSavedDestinationIds(optimisticNext);
      writeLocalJson(LOCAL_SAVED_KEY, optimisticNext);

      try {
        const result = await apiRequest<{ savedIds: string[]; isSaved: boolean }>(
          '/api/users/me/favourites/toggle',
          {
            method: 'POST',
            body: JSON.stringify({ destinationId }),
          },
        );
        setSavedDestinationIds(result.savedIds);
        writeLocalJson(LOCAL_SAVED_KEY, result.savedIds);
        return result.isSaved;
      } catch {
        return !currentlySaved;
      }
    },
    [savedDestinationIds],
  );

  const refreshProfile = async () => {
    await loadProfile();
  };

  const updateUserProfile = async (payload: UpdateProfilePayload): Promise<UserProfile> => {
    let updated: UserProfile;
    try {
      updated = await apiRequest<UserProfile>('/api/users/me', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 503 && firebaseDb) {
        try {
          const userRef = doc(firebaseDb, 'users', DEFAULT_PROFILE_ID);
          await setDoc(
            userRef,
            {
              uid: DEFAULT_PROFILE_ID,
              email: '',
              displayName: payload.displayName,
              homeCity: payload.homeCity ?? '',
              preferences: payload.preferences,
              updatedAt: serverTimestamp(),
            },
            { merge: true },
          );
          updated = await getOrCreateClientFirestoreProfile();
        } catch {
          updated = buildDefaultProfile({
            ...(profile ?? {}),
            displayName: payload.displayName,
            homeCity: payload.homeCity,
            preferences: payload.preferences,
          });
        }
      } else {
        updated = buildDefaultProfile({
          ...(profile ?? {}),
          displayName: payload.displayName,
          homeCity: payload.homeCity,
          preferences: payload.preferences,
        });
      }
    }

    setProfile(updated);
    writeLocalJson(LOCAL_STORAGE_KEY, updated);
    return updated;
  };

  return (
    <ProfileContext.Provider
      value={{
        profile,
        profileLoading,
        savedDestinationIds,
        selectedStyles,
        setSelectedStyles,
        toggleSelectedStyle,
        toggleSavedDestination,
        refreshProfile,
        updateUserProfile,
      }}
    >
      {children}
    </ProfileContext.Provider>
  );
}

export function useProfile(): ProfileContextValue {
  const ctx = useContext(ProfileContext);
  if (!ctx) {
    throw new Error('useProfile must be used within a ProfileProvider');
  }
  return ctx;
}
