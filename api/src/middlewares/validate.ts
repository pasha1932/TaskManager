import { z } from "zod";
import type { RequestHandler } from "express";
import { BadRequestError } from "../shared/errors.js";

export function validate(schemas: {body?: z.ZodType, params?: z.ZodType, query?: z.ZodType}): RequestHandler {
  return (req, res, next) => {
    if (schemas.body) {
      const result = schemas.body.safeParse(req.body);
      if (!result.success) {
        throw new BadRequestError('Invalid request body', formatIssues(result.error, 'body'))
      }
      req.body = result.data;
    }
    if (schemas.query) {
      const result = schemas.query.safeParse(req.query);
      if (!result.success) {
        throw new BadRequestError('Invalid query', formatIssues(result.error, 'query'))
      }
      res.locals.query = result.data;
    }
    if (schemas.params) {
      const result = schemas.params.safeParse(req.params);
      if (!result.success) {
        throw new BadRequestError('Invalid request params', formatIssues(result.error, 'params'))
      }
      res.locals.params = result.data;
    }
    next();
  }
}

export function formatIssues(error: z.ZodError, part?: string) {
  return error.issues.map((issue) => ({
    path: [part, ...issue.path].filter((p) => p !== undefined).join('.'),
    message: issue.message,
  }));
}