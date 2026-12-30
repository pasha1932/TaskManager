import { type RequestHandler } from "express";
import { idSchema } from "../shared/id.js";
import { AppError } from "../shared/errors.js";
import { prisma } from "../shared/db.js";
import { cached, cacheKeys } from "../shared/cache.js";

export const requireMembership: RequestHandler = async (req, res, next) => {
  const parsed = idSchema.safeParse(req.params.workspaceId);

  if (!parsed.success) {
    throw new AppError(404, 'WORKSPACE_NOT_FOUND', 'Workspace not found');
  }
  const workspaceId = parsed.data;
  const userId = res.locals.userId;
  const role = await cached(cacheKeys.membership(workspaceId, userId), 60, async () => {
  const m = await prisma.membership.findUnique({
    where: { userId_workspaceId: { userId, workspaceId } },
    select: { role: true },
  });

  return m?.role ?? null;
});
  if (!role) {
    throw new AppError(404, 'WORKSPACE_NOT_FOUND', 'Workspace not found');
  }

  res.locals.membership = {userId, workspaceId, role};
  next();
};
