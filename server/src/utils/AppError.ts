/**
 * Custom error class so services and controllers can throw predictable HTTP errors
 * (e.g., 400 Bad Request, 401 Unauthorized, 404 Not Found).
 */
export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(message: string, statusCode = 500, code = 'INTERNAL_ERROR') {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    Object.setPrototypeOf(this, AppError.prototype);
  }
}
