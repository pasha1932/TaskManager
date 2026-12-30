import { type Prisma } from "../../generated/prisma/client.js";

export const AUDIT_ACTIONS = [
  "task.created",
  "task.updated",
  "task.deleted",
  "member.joined",
  "member.role_changed",
  "member.removed",
  "workspace.ownership_transferred",
  "project.created",
  "project.updated",
  "project.archived",
  "project.unarchived",
  "project.deleted",
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export const ENTITY_TYPES = ['task', 'membership', 'workspace', 'project'] as const;
export type EntityType = (typeof ENTITY_TYPES)[number];

type JsonScalar = string | number | boolean | null;
export type Changes = Record<string, { from: JsonScalar; to: JsonScalar }>;

export async function recordEvent(
  tx: Prisma.TransactionClient,
  event: {
    workspaceId: string;
    actorId: string;
    action: AuditAction;
    entityType: EntityType;
    entityId: string;
    data?: Prisma.InputJsonObject;
  },
) {
  await tx.auditEvent.create({ data: event });
}

const toJson = (v: unknown): JsonScalar =>
  v instanceof Date ? v.toISOString() : (v as JsonScalar);

export function diff<T extends object>(
  before: T,
  after: T,
  fields: readonly (keyof T & string)[],
): Changes {
  const changes: Changes = {};
  for (const f of fields) {
    const from = toJson(before[f]);
    const to = toJson(after[f]);
    if (from !== to) changes[f] = { from, to };
  }
  return changes;
}
