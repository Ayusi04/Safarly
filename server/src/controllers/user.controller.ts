import type { NextFunction, Request, Response } from 'express';
import {
  getOrCreateUserProfile,
  getUserFavouriteIds,
  toggleUserFavourite,
  updateUserProfile,
} from '../services/user.service.js';
import type { AuthenticatedUser } from '../types/express.js';
import type { UpdateProfileInput } from '../validators/user.validator.js';

const DEFAULT_USER: AuthenticatedUser = {
  uid: 'guest',
  email: '',
  name: 'Traveller',
  picture: null,
};

export async function getMe(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const profile = await getOrCreateUserProfile(req.user ?? DEFAULT_USER);
    res.status(200).json({
      success: true,
      data: profile,
    });
  } catch (err) {
    next(err);
  }
}

export async function updateMe(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const profile = await updateUserProfile(req.user ?? DEFAULT_USER, req.body as UpdateProfileInput);
    res.status(200).json({
      success: true,
      data: profile,
    });
  } catch (err) {
    next(err);
  }
}

export async function getFavourites(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const savedIds = await getUserFavouriteIds(req.user ?? DEFAULT_USER);
    res.status(200).json({
      success: true,
      data: { savedIds },
    });
  } catch (err) {
    next(err);
  }
}

export async function toggleFavourite(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const destinationId = String((req.body as { destinationId?: string }).destinationId || '').trim();
    if (!destinationId) {
      res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'destinationId is required' },
      });
      return;
    }
    const result = await toggleUserFavourite(req.user ?? DEFAULT_USER, destinationId);
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}
