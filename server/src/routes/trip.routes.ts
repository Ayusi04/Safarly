import { Router } from 'express';
import {
  addChecklistItemHandler,
  addExpenseHandler,
  addTripNoteHandler,
  deleteChecklistItemHandler,
  deleteExpenseHandler,
  deleteTripHandler,
  deleteTripNoteHandler,
  generateTripHandler,
  getTripDetailHandler,
  listTripsHandler,
  regenerateTripDayHandler,
  toggleChecklistItemHandler,
  tripAssistantHandler,
  updateTripDayHandler,
  updateTripHandler,
} from '../controllers/trip.controller.js';
import { validateBody } from '../middleware/validate.middleware.js';
import {
  addChecklistSchema,
  addExpenseSchema,
  addNoteSchema,
  assistantChatSchema,
  generateTripSchema,
  regenerateDaySchema,
  updateChecklistSchema,
  updateTripDaySchema,
  updateTripSchema,
} from '../validators/trip.validator.js';

export const tripRouter = Router();

tripRouter.get('/', listTripsHandler);
tripRouter.post('/generate', validateBody(generateTripSchema), generateTripHandler);
tripRouter.get('/:tripId', getTripDetailHandler);
tripRouter.patch('/:tripId', validateBody(updateTripSchema), updateTripHandler);
tripRouter.delete('/:tripId', deleteTripHandler);

tripRouter.patch('/:tripId/days/:dayId', validateBody(updateTripDaySchema), updateTripDayHandler);
tripRouter.post(
  '/:tripId/days/:dayId/regenerate',
  validateBody(regenerateDaySchema),
  regenerateTripDayHandler,
);

tripRouter.post('/:tripId/expenses', validateBody(addExpenseSchema), addExpenseHandler);
tripRouter.delete('/:tripId/expenses/:expenseId', deleteExpenseHandler);

tripRouter.post('/:tripId/checklist', validateBody(addChecklistSchema), addChecklistItemHandler);
tripRouter.patch(
  '/:tripId/checklist/:itemId',
  validateBody(updateChecklistSchema),
  toggleChecklistItemHandler,
);
tripRouter.delete('/:tripId/checklist/:itemId', deleteChecklistItemHandler);

tripRouter.post('/:tripId/notes', validateBody(addNoteSchema), addTripNoteHandler);
tripRouter.delete('/:tripId/notes/:noteId', deleteTripNoteHandler);

tripRouter.post('/:tripId/assistant', validateBody(assistantChatSchema), tripAssistantHandler);
