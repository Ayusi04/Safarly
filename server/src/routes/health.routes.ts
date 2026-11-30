import { Router } from 'express';
import { env, isGeminiConfigured } from '../config/env.js';
import type { ApiResponse, HealthStatus } from '../../../shared/types/index.js';

export const healthRouter = Router();

healthRouter.get('/', (_req, res) => {
  const payload: ApiResponse<HealthStatus> = {
    success: true,
    data: {
      status: 'ok',
      service: 'safarly-api',
      environment: env.NODE_ENV,
      aiConfigured: isGeminiConfigured,
      timestamp: new Date().toISOString(),
    },
  };

  res.status(200).json(payload);
});
