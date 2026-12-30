import type { Response } from 'supertest';
import { expect } from 'vitest';
import { z } from 'zod';
import { ERROR_CODES, type ErrorCode } from '../src/shared/error-codes.js';

/** The one shape every error response must have (see docs/errors.md). */
export const errorResponseSchema = z.strictObject({
  error: z.strictObject({
    code: z.enum(ERROR_CODES),
    message: z.string().min(1),
    details: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
    requestId: z.string(),
  }),
});
export type ErrorBody = z.infer<typeof errorResponseSchema>;

/** Checks the status, the code AND the shape of an error response. */
export function expectError(res: Response, status: number, code: ErrorCode) {
  expect(res.status).toBe(status);
  const parsed = errorResponseSchema.safeParse(res.body);
  expect(parsed.success, `error body has the wrong shape: ${JSON.stringify(res.body)}`).toBe(true);
  const body = res.body as ErrorBody;
  expect(body.error.code).toBe(code);
  expect(res.headers['x-request-id']).toBe(body.error.requestId);
  return body;
}

/** The error without requestId, which is different for every request: use it to compare two responses. */
export function errorWithoutRequestId(res: Response) {
  const { code, message, details } = (res.body as ErrorBody).error;
  return { code, message, details };
}
