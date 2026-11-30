import cors from 'cors';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import { destinationRouter } from './routes/destination.routes.js';
import { healthRouter } from './routes/health.routes.js';
import { tripRouter } from './routes/trip.routes.js';
import { userRouter } from './routes/user.routes.js';

function resolveClientDistPath(): string | null {
  const candidates = [
    env.CLIENT_DIST_PATH ? path.resolve(env.CLIENT_DIST_PATH) : null,
    path.resolve(process.cwd(), '../client/dist'),
    path.resolve(process.cwd(), 'client/dist'),
  ].filter((p): p is string => Boolean(p));

  return candidates.find((candidate) => fs.existsSync(candidate)) ?? null;
}

export function createApp() {
  const app = express();

  // Security headers (CSP adjusted later if serving Google Maps / external curated images)
  app.use(
    helmet({
      contentSecurityPolicy: false,
    }),
  );

  // Configurable CORS so frontend can be hosted separately in the future if needed
  const allowedOrigins = env.CORS_ORIGIN.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin: allowedOrigins.length > 0 ? allowedOrigins : true,
      credentials: true,
    }),
  );

  app.use(express.json({ limit: '1mb' }));

  // API routes
  app.use('/api/health', healthRouter);
  app.use('/api/users', userRouter);
  app.use('/api/destinations', destinationRouter);
  app.use('/api/trips', tripRouter);

  // 404 handler for unknown API endpoints
  app.use('/api/*', (_req, res) => {
    res.status(404).json({
      success: false,
      error: 'API endpoint not found',
      code: 'NOT_FOUND',
    });
  });

  // Single-server mode: serve compiled React client static files when present
  const clientDistPath = resolveClientDistPath();
  if (clientDistPath) {
    app.use(express.static(clientDistPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(clientDistPath, 'index.html'));
    });
  } else if (env.SERVE_CLIENT) {
    console.warn('SERVE_CLIENT=true, but client/dist build directory was not found.');
  }

  app.use(errorHandler);

  return app;
}

// Vercel's Express runtime loads this module and requires the app as the default export.
const app = createApp();
export default app;
