import { Router } from "express";
import { authorize } from "../../middlewares/authorize.js";
import { type ListAuditQuery, listAuditQuerySchema } from "./audit.schemas.js";
import { validate } from "../../middlewares/validate.js";
import { listWorkspaceEvents } from "./audit.service.js";

export function createAuditRouter() {
  const router = Router({ mergeParams: true });

  router.get(
    "/",
    authorize("audit:read"),
    validate({ query: listAuditQuerySchema }),
    async (_req, res) => {
      const result = await listWorkspaceEvents(
        res.locals.membership.workspaceId,
        res.locals.query as ListAuditQuery,
      );
      res.json(result);
    },
  );

  return router;
}
