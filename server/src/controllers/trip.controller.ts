import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type {
  AssistantMessage,
  ChecklistItem,
  Expense,
  GenerateTripInput,
  GeneratedTripResponseData,
  TripNote,
} from '../../../shared/types/index.js';
import {
  askTripAssistantWithAI,
  generateSmartTripWithAI,
  recomputeSequentialDistances,
  regenerateTripDayWithAI,
} from '../services/gemini.service.js';
import {
  deleteTripRecord,
  getFullTripRecord,
  listTripsForUser,
  saveFullTripRecord,
  updateFullTripRecord,
} from '../services/storage.service.js';
import { AppError } from '../utils/AppError.js';

const DEFAULT_UID = 'guest';

function getUid(req: Request): string {
  return req.user?.uid ?? DEFAULT_UID;
}

export async function listTripsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const trips = await listTripsForUser(getUid(req));
    res.status(200).json({ success: true, data: trips });
  } catch (err) {
    next(err);
  }
}

export async function getTripDetailHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const tripId = String(req.params.tripId || '');
    const record = await getFullTripRecord(tripId);
    if (!record) {
      throw new AppError('Trip not found.', 404, 'TRIP_NOT_FOUND');
    }
    res.status(200).json({ success: true, data: record });
  } catch (err) {
    next(err);
  }
}

export async function generateTripHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const input = req.body as GenerateTripInput;
    const fullTrip = await generateSmartTripWithAI(getUid(req), input);
    await saveFullTripRecord(fullTrip);

    const responseData: GeneratedTripResponseData = {
      ...fullTrip,
      destination: fullTrip.trip.destinationName,
      itinerary: fullTrip.days,
      transportation: fullTrip.trip.transportationGuide,
      budget: {
        targetINR: fullTrip.trip.targetBudgetINR,
        estimatedTotalINR: fullTrip.trip.estimatedTotalINR,
        perPersonINR: Math.round(
          fullTrip.trip.estimatedTotalINR / Math.max(1, fullTrip.trip.travellersCount),
        ),
        breakdown: fullTrip.trip.estimatedBreakdown,
        assessment: fullTrip.trip.budgetAssessment,
      },
      packingList: fullTrip.checklist,
      safetyTips: fullTrip.trip.importantInfo?.safetyAdvice ?? [],
    };

    res.status(201).json({ success: true, data: responseData });
  } catch (err) {
    next(err);
  }
}

export async function updateTripHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const tripId = String(req.params.tripId || '');
    const patch = req.body as {
      title?: string;
      status?: 'planning' | 'upcoming' | 'current' | 'completed' | 'archived';
      targetBudgetINR?: number;
      isFavourite?: boolean;
    };

    const updated = await updateFullTripRecord(tripId, (current) => ({
      ...current,
      trip: {
        ...current.trip,
        ...(patch.title !== undefined ? { title: patch.title } : {}),
        ...(patch.status !== undefined ? { status: patch.status } : {}),
        ...(patch.targetBudgetINR !== undefined ? { targetBudgetINR: patch.targetBudgetINR } : {}),
        ...(patch.isFavourite !== undefined ? { isFavourite: patch.isFavourite } : {}),
      },
    }));

    if (!updated) throw new AppError('Trip not found.', 404, 'TRIP_NOT_FOUND');
    res.status(200).json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

export async function deleteTripHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const tripId = String(req.params.tripId || '');
    const deleted = await deleteTripRecord(tripId);
    if (!deleted) throw new AppError('Trip not found.', 404, 'TRIP_NOT_FOUND');
    res.status(200).json({ success: true, data: { deleted: true, tripId } });
  } catch (err) {
    next(err);
  }
}

export async function updateTripDayHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const tripId = String(req.params.tripId || '');
    const dayId = String(req.params.dayId || '');
    const body = req.body as { theme?: string; activities?: TripDayPatchActivities };

    const updated = await updateFullTripRecord(tripId, (current) => {
      const days = current.days.map((day) => {
        if (day.id !== dayId) return day;
        const rawActivities = body.activities ?? day.activities;
        const activities = recomputeSequentialDistances(rawActivities);
        const estimatedDayCostINR = activities
          .filter((a) => !a.skipped)
          .reduce((sum, a) => sum + a.estimatedCostINR, 0);
        return {
          ...day,
          ...(body.theme !== undefined ? { theme: body.theme } : {}),
          activities,
          estimatedDayCostINR,
          updatedAt: new Date().toISOString(),
        };
      });
      return { ...current, days };
    });

    if (!updated) throw new AppError('Trip not found.', 404, 'TRIP_NOT_FOUND');
    res.status(200).json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

type TripDayPatchActivities = NonNullable<
  Awaited<ReturnType<typeof getFullTripRecord>>
>['days'][number]['activities'];

export async function regenerateTripDayHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const tripId = String(req.params.tripId || '');
    const dayId = String(req.params.dayId || '');
    const { instruction } = req.body as { instruction: string };

    const current = await getFullTripRecord(tripId);
    if (!current) throw new AppError('Trip not found.', 404, 'TRIP_NOT_FOUND');

    const targetDay = current.days.find((d) => d.id === dayId);
    if (!targetDay) throw new AppError('Trip day not found.', 404, 'DAY_NOT_FOUND');

    const regeneratedDay = await regenerateTripDayWithAI(current.trip, targetDay, instruction);
    const updated = await updateFullTripRecord(tripId, (curr) => ({
      ...curr,
      days: curr.days.map((d) => (d.id === dayId ? regeneratedDay : d)),
    }));

    res.status(200).json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

export async function addExpenseHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const tripId = String(req.params.tripId || '');
    const body = req.body as Omit<Expense, 'id' | 'createdAt'>;
    const nowIso = new Date().toISOString();
    const expense: Expense = {
      id: `exp-${crypto.randomUUID().slice(0, 8)}`,
      title: body.title,
      category: body.category,
      amountINR: Math.round(body.amountINR),
      dayNumber: body.dayNumber ?? null,
      spentAt: body.spentAt || nowIso.slice(0, 10),
      notes: body.notes,
      createdAt: nowIso,
    };

    const updated = await updateFullTripRecord(tripId, (current) => {
      const expenses = [expense, ...current.expenses];
      const actualSpentINR = expenses.reduce((sum, e) => sum + e.amountINR, 0);
      return {
        ...current,
        expenses,
        trip: { ...current.trip, actualSpentINR },
      };
    });

    if (!updated) throw new AppError('Trip not found.', 404, 'TRIP_NOT_FOUND');
    res.status(201).json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

export async function deleteExpenseHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const tripId = String(req.params.tripId || '');
    const expenseId = String(req.params.expenseId || '');

    const updated = await updateFullTripRecord(tripId, (current) => {
      const expenses = current.expenses.filter((e) => e.id !== expenseId);
      const actualSpentINR = expenses.reduce((sum, e) => sum + e.amountINR, 0);
      return {
        ...current,
        expenses,
        trip: { ...current.trip, actualSpentINR },
      };
    });

    if (!updated) throw new AppError('Trip not found.', 404, 'TRIP_NOT_FOUND');
    res.status(200).json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

export async function addChecklistItemHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const tripId = String(req.params.tripId || '');
    const body = req.body as Pick<ChecklistItem, 'label' | 'category' | 'reason'>;
    const item: ChecklistItem = {
      id: `chk-${crypto.randomUUID().slice(0, 8)}`,
      label: body.label,
      category: body.category,
      reason: body.reason,
      isCompleted: false,
      isCustom: true,
      createdAt: new Date().toISOString(),
    };

    const updated = await updateFullTripRecord(tripId, (current) => ({
      ...current,
      checklist: [...current.checklist, item],
    }));

    if (!updated) throw new AppError('Trip not found.', 404, 'TRIP_NOT_FOUND');
    res.status(201).json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

export async function toggleChecklistItemHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const tripId = String(req.params.tripId || '');
    const itemId = String(req.params.itemId || '');
    const { isCompleted } = req.body as { isCompleted: boolean };

    const updated = await updateFullTripRecord(tripId, (current) => ({
      ...current,
      checklist: current.checklist.map((item) =>
        item.id === itemId ? { ...item, isCompleted } : item,
      ),
    }));

    if (!updated) throw new AppError('Trip not found.', 404, 'TRIP_NOT_FOUND');
    res.status(200).json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

export async function deleteChecklistItemHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const tripId = String(req.params.tripId || '');
    const itemId = String(req.params.itemId || '');

    const updated = await updateFullTripRecord(tripId, (current) => ({
      ...current,
      checklist: current.checklist.filter((item) => item.id !== itemId),
    }));

    if (!updated) throw new AppError('Trip not found.', 404, 'TRIP_NOT_FOUND');
    res.status(200).json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

export async function addTripNoteHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const tripId = String(req.params.tripId || '');
    const body = req.body as Pick<TripNote, 'title' | 'content' | 'category' | 'placeName'>;
    const nowIso = new Date().toISOString();
    const note: TripNote = {
      id: `note-${crypto.randomUUID().slice(0, 8)}`,
      title: body.title,
      content: body.content,
      category: body.category,
      placeName: body.placeName,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const updated = await updateFullTripRecord(tripId, (current) => ({
      ...current,
      notes: [note, ...current.notes],
    }));

    if (!updated) throw new AppError('Trip not found.', 404, 'TRIP_NOT_FOUND');
    res.status(201).json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

export async function deleteTripNoteHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const tripId = String(req.params.tripId || '');
    const noteId = String(req.params.noteId || '');

    const updated = await updateFullTripRecord(tripId, (current) => ({
      ...current,
      notes: current.notes.filter((n) => n.id !== noteId),
    }));

    if (!updated) throw new AppError('Trip not found.', 404, 'TRIP_NOT_FOUND');
    res.status(200).json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

export async function tripAssistantHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const tripId = String(req.params.tripId || '');
    const { question, history } = req.body as {
      question: string;
      history: AssistantMessage[];
    };

    const current = await getFullTripRecord(tripId);
    if (!current) throw new AppError('Trip not found.', 404, 'TRIP_NOT_FOUND');

    const result = await askTripAssistantWithAI(current, question, history);
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}
