import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

/**
 * Global Express error-handling middleware.
 * Ensures all errors return a consistent JSON envelope without leaking stack traces in production.
 */
export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      error: err.message,
      code: err.code,
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      success: false,
      error: err.errors.map((e) => `${e.path.join('.')}: ${e.message}`).join('; '),
      code: 'VALIDATION_ERROR',
    });
    return;
  }

  console.error('Unhandled server error:', err);

  res.status(500).json({
    success: false,
    error:
      env.NODE_ENV === 'production'
        ? 'Something went wrong. Please try again.'
        : err instanceof Error
          ? err.message
          : 'Unknown error',
    code: 'INTERNAL_SERVER_ERROR',
  });
}
