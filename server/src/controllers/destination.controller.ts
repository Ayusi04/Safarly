import type { NextFunction, Request, Response } from 'express';
import type { PlannerBudgetTier, TravelStyleId } from '../../../shared/types/index.js';
import {
  geocodePlaceInIndia,
  getDestinationById,
  getNearbyPlaces,
  getRecommendations,
  getTravelStyles,
  listDestinations,
  reverseGeocodeIndia,
  searchDestinations,
} from '../services/destination.service.js';
import { AppError } from '../utils/AppError.js';

export async function getStyles(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    res.status(200).json({
      success: true,
      data: getTravelStyles(),
    });
  } catch (err) {
    next(err);
  }
}

export async function getAllDestinations(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const region = typeof req.query.region === 'string' ? req.query.region : undefined;
    const budgetTier = typeof req.query.budgetTier === 'string' ? req.query.budgetTier : undefined;
    const style = typeof req.query.style === 'string' ? req.query.style : undefined;
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;

    const items = await listDestinations({ region, budgetTier, style, q });
    res.status(200).json({
      success: true,
      data: items,
    });
  } catch (err) {
    next(err);
  }
}

export async function searchDestinationsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const limitParam = typeof req.query.limit === 'string' ? Number.parseInt(req.query.limit, 10) : 10;
    const limit = Number.isFinite(limitParam) && limitParam > 0 && limitParam <= 25 ? limitParam : 10;

    const result = await searchDestinations(q, limit);
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function reverseGeocodeHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const lat = Number.parseFloat(typeof req.query.lat === 'string' ? req.query.lat : '');
    const lng = Number.parseFloat(typeof req.query.lng === 'string' ? req.query.lng : '');
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      throw new AppError('Valid lat and lng query parameters are required.', 400, 'INVALID_COORDINATES');
    }
    const result = await reverseGeocodeIndia(lat, lng);
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function geocodePlaceHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (q.length < 2) {
      throw new AppError('Search query q (at least 2 characters) is required.', 400, 'INVALID_QUERY');
    }
    const nearLat = Number.parseFloat(typeof req.query.nearLat === 'string' ? req.query.nearLat : '');
    const nearLng = Number.parseFloat(typeof req.query.nearLng === 'string' ? req.query.nearLng : '');
    const maxKmRaw = Number.parseFloat(typeof req.query.maxKm === 'string' ? req.query.maxKm : '');
    const allowGlobal = req.query.scope === 'global';
    const nearCoords =
      Number.isFinite(nearLat) && Number.isFinite(nearLng)
        ? { lat: nearLat, lng: nearLng }
        : undefined;
    const maxDistanceKm = Number.isFinite(maxKmRaw) && maxKmRaw > 0 ? maxKmRaw : 85;

    const result = await geocodePlaceInIndia(q, nearCoords, maxDistanceKm, allowGlobal);
    if (!result) {
      throw new AppError(
        allowGlobal
          ? `Could not find coordinates for "${q}".`
          : `Could not find verified coordinates for "${q}" in India.`,
        404,
        'PLACE_NOT_FOUND',
      );
    }
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function getNearbyPlacesHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const lat = Number.parseFloat(typeof req.query.lat === 'string' ? req.query.lat : '');
    const lng = Number.parseFloat(typeof req.query.lng === 'string' ? req.query.lng : '');
    const radiusRaw = Number.parseFloat(typeof req.query.radiusKm === 'string' ? req.query.radiusKm : '');
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      throw new AppError('Valid lat and lng query parameters are required.', 400, 'INVALID_COORDINATES');
    }
    const radiusKm = Number.isFinite(radiusRaw) && radiusRaw > 0 ? radiusRaw : 8;
    const result = await getNearbyPlaces(lat, lng, radiusKm);
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function getRecommendationsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const stylesRaw = typeof req.query.styles === 'string' ? req.query.styles : '';
    const styles = stylesRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean) as TravelStyleId[];

    const budgetTier = (typeof req.query.budgetTier === 'string' ? req.query.budgetTier : 'all') as
      | PlannerBudgetTier
      | 'all';
    const durationRaw = typeof req.query.duration === 'string' ? Number.parseInt(req.query.duration, 10) : undefined;
    const month = typeof req.query.month === 'string' ? req.query.month : undefined;
    const experience = (typeof req.query.experience === 'string' ? req.query.experience : 'all') as
      | 'all'
      | 'first-timer'
      | 'offbeat'
      | 'solo'
      | 'family';

    const groups = await getRecommendations({
      styles,
      budgetTier,
      durationDays: Number.isFinite(durationRaw) ? durationRaw : undefined,
      month,
      experience,
    });

    res.status(200).json({
      success: true,
      data: groups,
    });
  } catch (err) {
    next(err);
  }
}

export async function getDestinationDetailHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const id = String(req.params.id || '');
    const dest = await getDestinationById(id);
    if (!dest) {
      throw new AppError('Destination not found.', 404, 'DESTINATION_NOT_FOUND');
    }
    res.status(200).json({
      success: true,
      data: dest,
    });
  } catch (err) {
    next(err);
  }
}
