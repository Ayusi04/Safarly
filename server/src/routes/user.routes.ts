import { Router } from 'express';
import {
  getFavourites,
  getMe,
  toggleFavourite,
  updateMe,
} from '../controllers/user.controller.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { updateProfileSchema } from '../validators/user.validator.js';

export const userRouter = Router();

userRouter.get('/me', getMe);
userRouter.put('/me', validateBody(updateProfileSchema), updateMe);
userRouter.get('/me/favourites', getFavourites);
userRouter.post('/me/favourites/toggle', toggleFavourite);
