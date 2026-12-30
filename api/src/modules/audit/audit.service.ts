import { type AuditEvent } from "../../generated/prisma/client.js";
import { prisma } from "../../shared/db.js";
import { paginate, type PaginationQuery, toSkipTake } from "../../shared/pagination.js";
import { type LoadedTask } from "../tasks/tasks.service.js";
import { type ListAuditQuery } from "./audit.schemas.js";

const withActor = { actor: { select: { id: true, name: true } } } as const;
type EventWithActor = AuditEvent & { actor: { id: string; name: string } };

function toAuditDto(e: EventWithActor) {
  return {
    id: e.id,
    action: e.action,
    entityType: e.entityType,
    entityId: e.entityId,
    data: e.data,
    actor: e.actor,
    createdAt: e.createdAt,
  };
}

const ORDER = [{ createdAt: "desc" }, { id: "desc" }] as const;

export async function listWorkspaceEvents(
  workspaceId: string,
  { page, limit, ...filters }: ListAuditQuery,
) {
  const where = { workspaceId, ...filters };
  const [rows, total] = await prisma.$transaction([
    prisma.auditEvent.findMany({
      where,
      include: withActor,
      orderBy: [...ORDER],
      ...toSkipTake({ page, limit }),
    }),
    prisma.auditEvent.count({ where }),
  ]);
  return paginate(rows.map(toAuditDto), total, { page, limit });
}

export async function listTaskHistory(
  task: LoadedTask,
  { page, limit }: PaginationQuery,
) {
  const where = {
    workspaceId: task.workspaceId,
    entityType: "task",
    entityId: task.id
  };
  const [rows, total] = await prisma.$transaction([
    prisma.auditEvent.findMany({
      where,
      include: withActor,
      orderBy: [...ORDER],
      ...toSkipTake({ page, limit }),
    }),
    prisma.auditEvent.count({ where }),
  ]);
  return paginate(rows.map(toAuditDto), total, { page, limit });
}
