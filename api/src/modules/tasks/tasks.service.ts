import type {
  Prisma,
  Task,
} from "../../generated/prisma/client.js";
import { prisma } from "../../shared/db.js";
import { AppError, ForbiddenError } from "../../shared/errors.js";
import { orNotFound } from "../../shared/not-found.js";
import { paginate, toSkipTake } from "../../shared/pagination.js";
import { canDeleteTask } from "../../shared/permissions.js";
import type { CurrentMembership } from "../../types/express.js";
import { diff, recordEvent } from "../audit/audit.js";
import {
  type ListTasksQuery,
  type UpdateTaskInput,
  type CreateTaskInput,
  type TaskSort,
} from "./tasks.schemas.js";

const taskInclude = {                                   // було withAssignee
  assignee: { select: { id: true, name: true } },
  project: { select: { id: true, name: true, archivedAt: true } },
} as const;

type TaskWithRelations = Task & {                       // було TaskWithAssignee
  assignee: { id: string; name: string } | null;
  project: { id: string; name: string, archivedAt: Date | null };
};

const TASK_TRACKED = [
  "title",
  "status",
  "priority",
  "dueDate",
  "assigneeId",
] as const;

export function toTaskDto(t: TaskWithRelations) {
  return {
    id: t.id,
    projectId: t.projectId,
    title: t.title,
    description: t.description,
    status: t.status,
    priority: t.priority,
    dueDate: t.dueDate,
    assignee: t.assignee,
    createdById: t.createdById,
    createdAt: t.createdAt,
    updatedAt: t.updatedAt,
    project: t.project
  };
}

export async function getTaskOrThrow(workspaceId: string, taskId: string) {
  return orNotFound(
    await prisma.task.findFirst({
      where: { id: taskId, workspaceId },
      include: taskInclude,
    }),
    "TASK_NOT_FOUND",
  );
}

export type LoadedTask = Awaited<ReturnType<typeof getTaskOrThrow>>;

async function assertAssigneeIsMember(
  workspaceId: string,
  assigneeId: string | null | undefined,
) {
  if (!assigneeId) return;
  const m = await prisma.membership.findUnique({
    where: { userId_workspaceId: { userId: assigneeId, workspaceId } },
  });
  if (!m)
    throw new AppError(
      422,
      "ASSIGNEE_NOT_A_MEMBER",
      "Assignee is not a member",
    );
}

export async function createTask(
  workspaceId: string,
  userId: string,
  data: CreateTaskInput,
) {
  const project = orNotFound(
    await prisma.project.findFirst({
      where: { id: data.projectId, workspaceId },
    }),
    "PROJECT_NOT_FOUND",
  );
  if (project.archivedAt)
    throw new AppError(409, "PROJECT_ARCHIVED", "Project is archived");
  await assertAssigneeIsMember(workspaceId, data.assigneeId);

  return prisma.$transaction(async (tx) => {
    const task = await tx.task.create({
      data: {
        ...data,
        dueDate: data.dueDate ? new Date(data.dueDate) : undefined,
        workspaceId,
        createdById: userId,
      },
      include: taskInclude,
    });

    await recordEvent(tx, {
      workspaceId,
      actorId: userId,
      action: "task.created",
      entityType: "task",
      entityId: task.id,
      data: { title: task.title },
    });
    return task;
  });
}

export async function updateTask(
  workspaceId: string,
  userId: string,
  taskId: string,
  data: UpdateTaskInput,
) {
  const task = await getTaskOrThrow(workspaceId, taskId);
  const before = await getTaskOrThrow(workspaceId, taskId);
  if (task.project.archivedAt)
    throw new AppError(409, "PROJECT_ARCHIVED", "Project is archived");
  if (data.assigneeId !== undefined)
    await assertAssigneeIsMember(workspaceId, data.assigneeId);

  const dueDate =
    data.dueDate === undefined
      ? undefined
      : data.dueDate === null
        ? null
        : new Date(data.dueDate);

  const dueDateChanged = dueDate !== undefined && dueDate?.getTime() !== before.dueDate?.getTime();

  return prisma.$transaction(async (tx) => {
    const after = await tx.task.update({
      where: { id: taskId },
      data: { ...data, dueDate, ...(dueDateChanged ? { reminderSentAt: null } : {}) },
      include: taskInclude,
    });
    const changes = diff(before, after, TASK_TRACKED);
    if (Object.keys(changes).length > 0) {
      await recordEvent(tx, {
        workspaceId,
        actorId: userId,
        action: "task.updated",
        entityType: "task",
        entityId: taskId,
        data: changes,
      });
    }
    return after;
  });
}

export async function deleteTask(
  workspaceId: string,
  membership: CurrentMembership,
  taskId: string,
) {
  const task = await getTaskOrThrow(workspaceId, taskId);
  if (!canDeleteTask(membership.role, membership.userId, task))
    throw new ForbiddenError();
  if (task.project.archivedAt)
    throw new AppError(409, "PROJECT_ARCHIVED", "Project is archived");
  return prisma.$transaction(async (tx) => {
    await tx.task.delete({ where: { id: taskId } });
    await recordEvent(tx, {
      workspaceId,
      actorId: membership.userId,
      action: "task.deleted",
      entityType: "task",
      entityId: taskId,
      data: { title: task.title },
    });
  });
}

export async function listTasks(
  workspaceId: string,
  userId: string,
  query: ListTasksQuery,
) {
  const where = buildTaskWhere(workspaceId, userId, query);
  const { page, limit } = query;

  const [rows, total] = await prisma.$transaction([
    prisma.task.findMany({
      where,
      include: taskInclude,
      orderBy: buildTaskOrderBy(query.sort),
      ...toSkipTake({ page, limit }),
    }),
    prisma.task.count({ where }),
  ]);
  return paginate(rows.map(toTaskDto), total, { page, limit });
}

function buildTaskWhere(
  workspaceId: string,
  userId: string,
  query: ListTasksQuery,
) {
  const where: Prisma.TaskWhereInput = { workspaceId };
  const and: Prisma.TaskWhereInput[] = [];

  if (query.projectId) where.projectId = query.projectId;
  if (query.status) where.status = { in: query.status };
  if (query.priority) where.priority = { in: query.priority };

  if (query.assigneeId === "me") where.assigneeId = userId;
  else if (query.assigneeId === "none") where.assigneeId = null;
  else if (query.assigneeId) where.assigneeId = query.assigneeId;

  if (query.q) {
    where.OR = [
      { title: { contains: query.q, mode: "insensitive" } },
      { description: { contains: query.q, mode: "insensitive" } },
    ];
  }

  if (query.overdue)
    and.push({ dueDate: { lt: new Date() } }, { status: { not: "DONE" } });
  if (query.dueBefore) and.push({ dueDate: { lt: new Date(query.dueBefore) } });
  if (query.dueAfter) and.push({ dueDate: { gte: new Date(query.dueAfter) } });

  if (and.length > 0) where.AND = and;
  return where;
}

const TASK_ORDER: Record<TaskSort, Prisma.TaskOrderByWithRelationInput> = {
  createdAt: { createdAt: "asc" },
  "-createdAt": { createdAt: "desc" },
  dueDate: { dueDate: { sort: "asc", nulls: "last" } },
  "-dueDate": { dueDate: { sort: "desc", nulls: "last" } },
  priority: { priority: "asc" },
  "-priority": { priority: "desc" },
  title: { title: "asc" },
  "-title": { title: "desc" },
};

function buildTaskOrderBy(
  sort: TaskSort,
): Prisma.TaskOrderByWithRelationInput[] {
  return [TASK_ORDER[sort], { id: "asc" }];
}
