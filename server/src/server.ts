import { createApp } from './app.js';
import { env } from './config/env.js';

const app = createApp();

const server = app.listen(env.PORT, '0.0.0.0', () => {
  console.log(`Safarly API running at http://0.0.0.0:${env.PORT} (${env.NODE_ENV})`);
});

// Allow sufficient time for multi-day Gemini AI generation and parallel geocoding
server.requestTimeout = 120_000;
server.headersTimeout = 65_000;
