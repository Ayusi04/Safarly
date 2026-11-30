import type { UserProfile } from '../../../shared/types/index.js';
import type { AuthenticatedUser } from '../types/express.js';
import type { UpdateProfileInput } from '../validators/user.validator.js';
import {
  getFavouriteIds,
  getOrCreateProfileRecord,
  toggleFavouriteDestination,
  updateProfileRecord,
} from './storage.service.js';

export async function getOrCreateUserProfile(authUser: AuthenticatedUser): Promise<UserProfile> {
  return getOrCreateProfileRecord(authUser.uid);
}

export async function updateUserProfile(
  authUser: AuthenticatedUser,
  input: UpdateProfileInput,
): Promise<UserProfile> {
  return updateProfileRecord(authUser.uid, input);
}

export async function getUserFavouriteIds(authUser: AuthenticatedUser): Promise<string[]> {
  return getFavouriteIds(authUser.uid);
}

export async function toggleUserFavourite(
  authUser: AuthenticatedUser,
  destinationId: string,
): Promise<{ savedIds: string[]; isSaved: boolean }> {
  return toggleFavouriteDestination(authUser.uid, destinationId);
}
