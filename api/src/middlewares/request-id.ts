import { type RequestHandler } from "express";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { logger } from "../shared/logger.js";

export const requestId: RequestHandler = (req, res, next) => {
  const incoming = req.get('x-request-id');
  const id = z.uuid().safeParse(incoming).success ? incoming! : randomUUID();

  res.locals.requestId = id;
  res.locals.log = logger.child({ requestId: id });
  res.setHeader('x-request-id', id);
  next();
};