import type { Role, Workspace } from "../../generated/prisma/client.js";
import { cacheKeys, invalidate } from "../../shared/cache.js";
import { prisma } from "../../shared/db.js";
import { type UpdateWorkspaceInput, type CreateWorkspaceInput } from "./workspaces.schemas.js";

export function toWorkspaceDto(workspace: Pick<Workspace, 'id' | 'name' | 'createdAt'>, role: Role) {
  return {
    id: workspace.id,
    name: workspace.name,
    role,
    createdAt: workspace.createdAt,
  }
};

export async function getWorkspace(workspaceId: string) {
  return prisma.workspace.findUniqueOrThrow({where: {id: workspaceId}})
}

export async function deleteWorkspace(workspaceId: string) {
  const members = await prisma.membership.findMany({ where: { workspaceId }, select: { userId: true } });
  await prisma.workspace.delete({ where: { id: workspaceId } });
  await invalidate(...members.map((m) => cacheKeys.membership(workspaceId, m.userId)));
}

export async function createWorkspace(userId: string, {name}: CreateWorkspaceInput) {
  const workspace = await prisma.workspace.create({
    data: {
      name,
      memberships: {create: {userId, role: 'OWNER'}}
    }
  })

  return {workspace, role: 'OWNER' as const};
}

export async function listMyWorkspaces(userId: string) {
  const memberships = await prisma.membership.findMany({
    where: {userId},
    include: {workspace: true},
    orderBy: {createdAt: 'asc'}
  });
  return memberships.map((m) => toWorkspaceDto(m.workspace, m.role))
}

export async function updateWorkspace(workspaceId: string, data: UpdateWorkspaceInput) {
  return prisma.workspace.update({where: {id : workspaceId}, data})
}

