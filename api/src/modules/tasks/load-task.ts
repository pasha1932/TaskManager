import { type RequestHandler } from "express";
import { AppError } from "../../shared/errors.js";
import { idSchema } from "../../shared/id.js";
import { getTaskOrThrow } from "./tasks.service.js";

export const loadTask: RequestHandler = async (req, res, next) => {
  const parsed = idSchema.safeParse(req.params.taskId);
  if (!parsed.success) throw new AppError(404, 'TASK_NOT_FOUND', 'Task not found');

  res.locals.task = await getTaskOrThrow(res.locals.membership.workspaceId, parsed.data);
  next();
};