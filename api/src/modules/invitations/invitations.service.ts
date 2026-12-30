import { type Invitation, Prisma } from "../../generated/prisma/client.js";
import { enqueueEmail } from "../../jobs/queue.js";
import { config } from "../../shared/config.js";
import { prisma } from "../../shared/db.js";
import { AppError, ForbiddenError } from "../../shared/errors.js";
import { logger } from "../../shared/logger.js";
import { orNotFound } from "../../shared/not-found.js";
import { canManageMember } from "../../shared/permissions.js";
import type { CurrentMembership } from "../../types/express.js";
import { recordEvent } from "../audit/audit.js";
import { generateRefreshToken, hashToken } from "../auth/tokens.js";
import { type CreateInvitationInput } from "./invitations.schemas.js";

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function toInvitationDto(i: Invitation) {
  return {
    id: i.id,
    email: i.email,
    role: i.role,
    expiresAt: i.expiresAt,
    createdAt: i.createdAt,
  };
}

export async function createInvitation(
  workspaceId: string,
  actor: CurrentMembership,
  { email, role }: CreateInvitationInput,
) {
  if (!canManageMember(actor.role, role)) throw new ForbiddenError();

  const existing = await prisma.membership.findFirst({
    where: { workspaceId, user: { email } },
  });
  if (existing)
    throw new AppError(
      409,
      "ALREADY_MEMBER",
      "User already a member of the workspace",
    );

  const token = generateRefreshToken();
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + INVITE_TTL_MS);

  const invitation = await prisma.invitation.upsert({
    where: { workspaceId_email: { workspaceId, email } },
    create: {
      workspaceId,
      email,
      role,
      tokenHash,
      invitedById: actor.userId,
      expiresAt,
    },
    update: {
      role,
      tokenHash,
      invitedById: actor.userId,
      expiresAt,
      acceptedAt: null,
    },
  });

  const [workspace, inviter] = await Promise.all([
    prisma.workspace.findUniqueOrThrow({
      where: { id: workspaceId },
      select: { name: true },
    }),
    prisma.user.findUniqueOrThrow({
      where: { id: actor.userId },
      select: { name: true },
    }),
  ]);

  try {
    await enqueueEmail({
      kind: "invitation",
      to: email,
      workspaceName: workspace.name,
      inviterName: inviter.name,
      token,
    });
  } catch (err) {
    logger.error(
      { err, invitationId: invitation.id },
      "failed to enqueue invitation email",
    );
  }

  return {
    invitation: toInvitationDto(invitation),
    inviteUrl: `${config.WEB_URL}/invite/${token}`,
  };
}

export async function listInvitations(workspaceId: string) {
  const items = await prisma.invitation.findMany({
    where: { workspaceId, acceptedAt: null },
    orderBy: { createdAt: "asc" },
  });
  return items.map((i) => toInvitationDto(i));
}

export async function revokeInvitation(
  workspaceId: string,
  invitationId: string,
) {
  orNotFound(
    await prisma.invitation.findFirst({
      where: { workspaceId, id: invitationId },
    }),
    "INVITATION_NOT_FOUND",
  );
  await prisma.invitation.delete({ where: { id: invitationId } });
}

export async function acceptInvitation(userId: string, token: string) {
  const invitation = await prisma.invitation.findUnique({
    where: { tokenHash: hashToken(token) },
  });

  if (!invitation || invitation.acceptedAt !== null) {
    throw new AppError(404, "INVITATION_NOT_FOUND", "Invitation not found");
  }
  if (invitation.expiresAt < new Date())
    throw new AppError(410, "INVITATION_EXPIRED", "The invitation expired");
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
  });
  if (user.email !== invitation.email)
    throw new AppError(
      403,
      "INVITATION_EMAIL_MISMATCH",
      "This is not your invitation",
    );
  try {
    await prisma.$transaction(async (tx) => {
      const m = await tx.membership.create({
        data: {
          userId,
          workspaceId: invitation.workspaceId,
          role: invitation.role,
        },
      });
      await tx.invitation.update({
        where: { id: invitation.id },
        data: { acceptedAt: new Date() },
      });
      await recordEvent(tx, {
        workspaceId: invitation.workspaceId,
        actorId: userId,
        action: "member.joined",
        entityType: "membership",
        entityId: m.id,
        data: { userId, role: m.role },
      });
    });
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      throw new AppError(409, "ALREADY_MEMBER", "The user already a member");
    }
    throw err;
  }

  return { workspaceId: invitation.workspaceId, role: invitation.role };
}
