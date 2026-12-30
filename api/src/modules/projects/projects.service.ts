import { Prisma, type Project } from "../../generated/prisma/client.js";
import { prisma } from "../../shared/db.js";
import { AppError } from "../../shared/errors.js";
import { orNotFound } from "../../shared/not-found.js";
import { paginate, toSkipTake } from "../../shared/pagination.js";
import { diff, recordEvent } from "../audit/audit.js";
import type {
  CreateProjectInput,
  ListProjectsQuery,
  UpdateProjectInput,
} from "./projects.schemas.js";

const withTaskCount = { _count: { select: { tasks: true } } } as const;

type ProjectWithCount = Project & { _count: { tasks: number } };

export function toProjectDto(p: ProjectWithCount) {
  return {
    id: p.id,
    name: p.name,
    description: p.description,
    archivedAt: p.archivedAt,
    taskCount: p._count.tasks,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

export async function getProjectOrThrow(
  workspaceId: string,
  projectId: string,
) {
  return orNotFound(
    await prisma.project.findFirst({
      where: { id: projectId, workspaceId },
      include: withTaskCount,
    }),
    "PROJECT_NOT_FOUND",
  );
}

export async function createProject(
  workspaceId: string,
  data: CreateProjectInput,
  actorId: string,
) {
  return prisma.$transaction(async (tx) => {
    const p = await tx.project.create({
      data: { ...data, workspaceId },
      include: withTaskCount,
    });
    await recordEvent(tx, {
      workspaceId,
      actorId,
      action: "project.created",
      entityType: "project",
      entityId: p.id,
      data: { name: p.name },
    });
    return p;
  });
}

export async function listProjects(
  workspaceId: string,
  { status, q, page, limit }: ListProjectsQuery,
) {
  const where: Prisma.ProjectWhereInput = { workspaceId };
  if (status === "active") where.archivedAt = null;
  if (status === "archived") where.archivedAt = { not: null };
  if (q) where.name = { contains: q, mode: "insensitive" };

  const [rows, total] = await prisma.$transaction([
    prisma.project.findMany({
      where,
      include: withTaskCount,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      ...toSkipTake({ page, limit }),
    }),
    prisma.project.count({ where }),
  ]);

  return paginate(rows.map(toProjectDto), total, { page, limit });
}

export async function updateProject(
  workspaceId: string,
  projectId: string,
  data: UpdateProjectInput,
  actorId: string,
) {
  const project = await getProjectOrThrow(workspaceId, projectId);
  if (project.archivedAt !== null)
    throw new AppError(409, "PROJECT_ARCHIVED", "Project is archived");

  return prisma.$transaction(async (tx) => {
    const p = await tx.project.update({
      where: { id: projectId },
      data,
      include: withTaskCount,
    });
    const changes = diff(project, p, ["name"]);
    if (Object.keys(changes).length > 0) {
      await recordEvent(tx, {
        workspaceId,
        actorId,
        action: "project.updated",
        entityType: "project",
        entityId: projectId,
        data: changes
      });
    }
    return p;
  });
}

export async function archiveProject(
  workspaceId: string,
  projectId: string,
  actorId: string,
) {
  const project = await getProjectOrThrow(workspaceId, projectId);
  if (project.archivedAt) return project;

  return prisma.$transaction(async (tx) => {
    const p = await tx.project.update({
      where: { id: projectId },
      data: { archivedAt: new Date() },
      include: withTaskCount,
    });
    await recordEvent(tx, {
      workspaceId,
      actorId,
      action: "project.archived",
      entityType: "project",
      entityId: projectId,
    });
    return p;
  });
}

export async function unarchiveProject(
  workspaceId: string,
  projectId: string,
  actorId: string,
) {
  const project = await getProjectOrThrow(workspaceId, projectId);
  if (!project.archivedAt) return project;

  return prisma.$transaction(async (tx) => {
    const p = await tx.project.update({
      where: { id: projectId },
      data: { archivedAt: null },
      include: withTaskCount,
    });
    await recordEvent(tx, {
      workspaceId,
      actorId,
      action: "project.unarchived",
      entityType: "project",
      entityId: projectId,
    });
    return p;
  });
}

export async function deleteProject(
  workspaceId: string,
  projectId: string,
  actorId: string,
) {
  const project = await getProjectOrThrow(workspaceId, projectId);
  if (project._count.tasks > 0)
    throw new AppError(409, "PROJECT_HAS_TASKS", "Project has tasks");
  return prisma.$transaction(async (tx) => {
    const p = await tx.project.delete({ where: { id: projectId } });
    await recordEvent(tx, {
      workspaceId,
      actorId,
      action: "project.deleted",
      entityType: "project",
      entityId: projectId,
      data: { name: p.name },
    });
    return p;
  });
}
