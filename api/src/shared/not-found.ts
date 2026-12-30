import { type ErrorCode } from "./error-codes.js";
import { AppError } from "./errors.js";

export function orNotFound<T>(value: T | null, code: ErrorCode, message = 'Not found'): T {
  if (value === null) {
    throw new AppError(404, code, message);
  }
  return value;
}