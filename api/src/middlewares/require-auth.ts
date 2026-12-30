import type { RequestHandler } from "express";
import { AppError } from "../shared/errors.js";
import { verifyAccessToken } from "../modules/auth/tokens.js";

export const requireAuth: RequestHandler = (req, res, next) => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    throw new AppError(401, 'TOKEN_MISSING', 'Authorization header is missing');
  }
  const token = header.slice('Bearer '.length);
  res.locals.userId = verifyAccessToken(token);
  next();
};