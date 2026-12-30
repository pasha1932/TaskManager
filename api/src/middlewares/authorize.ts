import type { RequestHandler } from "express";
import { type Action, can } from "../shared/permissions.js";
import { ForbiddenError } from "../shared/errors.js";

export function authorize(action: Action): RequestHandler {
  return (_req, res, next) => {
    if (!can(res.locals.membership.role, action)) {
      throw new ForbiddenError();
    }
    next();
  };
}