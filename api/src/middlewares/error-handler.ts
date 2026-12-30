import type { ErrorRequestHandler, RequestHandler, Response } from "express";
import { AppError } from "../shared/errors.js";
import { type ErrorCode } from "../shared/error-codes.js";
import { z } from "zod";
import { Prisma } from "../generated/prisma/client.js";
import { formatIssues } from "./validate.js";


function sendError(res: Response, status: number, code: ErrorCode, message: string, details?: unknown) {
  res.status(status).json({
    error: { code, message, details, requestId: res.locals.requestId },
  });
}
export const notFoundHandler: RequestHandler = (req, res) => {
  sendError(res, 404, 'ROUTE_NOT_FOUND', `${req.method} ${req.path} not found`)
}

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof AppError) return sendError(res, err.status, err.code, err.message, err.details);

  if (err instanceof z.ZodError) return sendError(res, 400, 'VALIDATION_ERROR', 'Invalid data', formatIssues(err));

  const type = (err as { type?: unknown }).type;
  if (type === 'entity.parse.failed') return sendError(res, 400, 'INVALID_JSON', 'Request body is not valid JSON');
  if (type === 'entity.too.large') return sendError(res, 413, 'PAYLOAD_TOO_LARGE', 'Request body is too large');

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') return sendError(res, 409, 'CONFLICT', 'Already exists');
    if (err.code === 'P2025') return sendError(res, 404, 'NOT_FOUND', 'Not found');
    if (err.code === 'P2003') return sendError(res, 409, 'CONFLICT', 'Related record conflict');
  }

  res.locals.log.error({ err }, 'unhandled error');
  sendError(res, 500, 'INTERNAL_ERROR', 'Something went wrong');
};