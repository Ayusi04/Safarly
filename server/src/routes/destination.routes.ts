import { Router } from 'express';
import {
  geocodePlaceHandler,
  getAllDestinations,
  getDestinationDetailHandler,
  getNearbyPlacesHandler,
  getRecommendationsHandler,
  getStyles,
  reverseGeocodeHandler,
  searchDestinationsHandler,
} from '../controllers/destination.controller.js';

export const destinationRouter = Router();

destinationRouter.get('/styles', getStyles);
destinationRouter.get('/search', searchDestinationsHandler);
destinationRouter.get('/reverse-geocode', reverseGeocodeHandler);
destinationRouter.get('/geocode', geocodePlaceHandler);
destinationRouter.get('/nearby', getNearbyPlacesHandler);
destinationRouter.get('/recommendations', getRecommendationsHandler);
destinationRouter.get('/', getAllDestinations);
destinationRouter.get('/:id', getDestinationDetailHandler);
