import type { Membership, User } from "../../generated/prisma/client.js";
import { cacheKeys, invalidate } from "../../shared/cache.js";
import { prisma } from "../../shared/db.js";
import { AppError, ForbiddenError } from "../../shared/errors.js";
import { orNotFound } from "../../shared/not-found.js";
import { canManageMember } from "../../shared/permissions.js";
import type { CurrentMembership } from "../../types/express.js";
import { recordEvent } from "../audit/audit.js";

function toMemberDto(m: Membership, user: Pick<User, "id" | "name" | "email">) {
  return {
    userId: user.id,
    name: user.name,
    email: user.email,
    role: m.role,
    joinedAt: m.createdAt,
  };
}

export async function listMembers(workspaceId: string) {
  const memberships = await prisma.membership.findMany({
    where: { workspaceId },
    include: { user: { select: { id: true, name: true, email: true } } },
    orderBy: { createdAt: "asc" },
  });
  return memberships.map((m) => toMemberDto(m, m.user));
}

async function getMemberOrThrow(workspaceId: string, userId: string) {
  return orNotFound(
    await prisma.membership.findUnique({
      where: { userId_workspaceId: { userId, workspaceId } },
    }),
    "MEMBER_NOT_FOUND",
  );
}

export async function changeRole(
  workspaceId: string,
  actorId: string,
  targetUserId: string,
  role: "ADMIN" | "MEMBER",
) {
  if (targetUserId === actorId) {
    throw new AppError(
      409,
      "CANNOT_CHANGE_OWN_ROLE",
      "You cannot change your own role",
    );
  }
  const target = await getMemberOrThrow(workspaceId, targetUserId);
  const result = await prisma.$transaction(async (tx) => {
    const m = await tx.membership.update({
      where: { userId_workspaceId: { userId: targetUserId, workspaceId } },
      data: { role },
      include: { user: { select: { id: true, name: true, email: true } } },
    });
    await recordEvent(tx, {
      workspaceId,
      actorId,
      action: "member.role_changed",
      entityType: "membership",
      entityId: m.id,
      data: { userId: targetUserId, role: { from: target.role, to: role } },
    });
    return toMemberDto(m, m.user);
  });

  await invalidate(cacheKeys.membership(workspaceId, targetUserId));
  return result;
}

export async function removeMember(
  workspaceId: string,
  actor: CurrentMembership,
  targetUserId: string,
) {
  if (targetUserId === actor.userId) {
    throw new AppError(
      409,
      "USE_LEAVE_TO_REMOVE_YOURSELF",
      "You cannot delete yourself",
    );
  }

  const target = await getMemberOrThrow(workspaceId, targetUserId);
  if (!canManageMember(actor.role, target.role)) {
    throw new ForbiddenError();
  }

  await detachMember(workspaceId, targetUserId, actor.userId);
}

export async function leave(workspaceId: string, actor: CurrentMembership) {
  if (actor.role === "OWNER") {
    throw new AppError(
      409,
      "OWNER_MUST_TRANSFER_OWNERSHIP",
      "You should transfer ownership",
    );
  }
  await detachMember(workspaceId, actor.userId, actor.userId);
}

async function detachMember(
  workspaceId: string,
  targetUserId: string,
  actorId: string,
) {
  await prisma.$transaction(async (tx) => {
    const removed = await tx.membership.delete({
      where: { userId_workspaceId: { userId: targetUserId, workspaceId } },
    });
    await tx.task.updateMany({
      where: { workspaceId, assigneeId: targetUserId },
      data: { assigneeId: null },
    });
    await recordEvent(tx, {
      workspaceId,
      actorId,
      action: "member.removed",
      entityType: "membership",
      entityId: removed.id,
      data: { userId: targetUserId },
    });
  });
  await invalidate(cacheKeys.membership(workspaceId, targetUserId));
}

export async function transferOwnership(
  workspaceId: string,
  ownerId: string,
  targetUserId: string,
) {
  if (targetUserId === ownerId)
    throw new AppError(422, "ALREADY_OWNER", "User already the owner");

  const target = await prisma.membership.findUnique({
    where: { userId_workspaceId: { userId: targetUserId, workspaceId } },
  });
  if (!target)
    throw new AppError(422, "TARGET_NOT_A_MEMBER", "The user not a member");

  await prisma.$transaction(async (tx) => {
    await tx.membership.update({
      where: { userId_workspaceId: { userId: targetUserId, workspaceId } },
      data: { role: "OWNER" },
    });
    await tx.membership.update({
      where: { userId_workspaceId: { userId: ownerId, workspaceId } },
      data: { role: "ADMIN" },
    });
    await recordEvent(tx, {
      workspaceId,
      actorId: ownerId,
      action: "workspace.ownership_transferred",
      entityType: "workspace",
      entityId: workspaceId,
      data: { from: ownerId, to: targetUserId },
    });
  });
  await invalidate(
  cacheKeys.membership(workspaceId, ownerId),
  cacheKeys.membership(workspaceId, targetUserId),
);
  return { ownerId: targetUserId };
}
