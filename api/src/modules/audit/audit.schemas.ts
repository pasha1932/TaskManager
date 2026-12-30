import { z } from "zod";
import { idSchema } from "../../shared/id.js";
import { paginationQuerySchema } from "../../shared/pagination.js";
import { AUDIT_ACTIONS, ENTITY_TYPES } from "./audit.js";

export const listAuditQuerySchema = paginationQuerySchema.extend({
  action: z.enum(AUDIT_ACTIONS).optional(),
  entityType: z.enum(ENTITY_TYPES).optional(),
  actorId: idSchema.optional(),
});

export type ListAuditQuery = z.infer<typeof listAuditQuerySchema>;
