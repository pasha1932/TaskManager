import { type ErrorCode } from "./error-codes.js";

export class AppError extends Error {
  status: number;
  code: ErrorCode
  details: unknown;
  
  constructor(status: number, code: ErrorCode, message: string, details?: unknown){
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
    this.name = new.target.name;
  }
}

export class BadRequestError extends AppError {
  constructor(message = 'Bad request', details?: unknown) {
    super(400, 'VALIDATION_ERROR', message, details);
  }
}
export class UnauthorizedError extends AppError {
  constructor(message = 'Unauthorized', details?: unknown) {
    super(401, 'UNAUTHORIZED', message, details);
  }
}
export class ForbiddenError extends AppError {
  constructor(message = 'Forbidden', details?: unknown) {
    super(403, 'FORBIDDEN', message, details);
  }
}
export class NotFoundError extends AppError {
  constructor(message = 'Not found', details?: unknown) {
    super(404, 'NOT_FOUND', message, details);
  }
}
export class ConflictError extends AppError {
  constructor(message = 'Conflict', details?: unknown) {
    super(409, 'CONFLICT', message, details);
  }
}
export class UnprocessableError extends AppError {
  constructor(message = 'Unprocessable', details?: unknown) {
    super(422, 'UNPROCESSABLE', message, details);
  }
}
export class TooManyRequestsError extends AppError {
  constructor(message = 'Too many requests, try again later', details?: unknown) {
    super(429, 'TOO_MANY_REQUESTS', message, details);
  }
}

export class GoneError extends AppError {
  constructor(message = 'Gone', details?: unknown) {
    super(410, 'GONE', message, details);
  }
}

