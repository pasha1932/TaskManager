import { randomUUID } from "node:crypto";
import argon2 from "argon2";
import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../shared/db.js";
import { AppError, UnauthorizedError } from "../../shared/errors.js";
import { logger } from "../../shared/logger.js";
import type { LoginInput, RegisterInput } from "./auth.schemas.js";
import { generateRefreshToken, hashToken, REFRESH_TOKEN_TTL_MS, signAccessToken } from "./tokens.js";

export async function register({email, password, name}: RegisterInput) {
  const passwordHash = await argon2.hash(password);

  try {
    return await prisma.user.create({
      data: {
        email, name, passwordHash
      }, omit: {passwordHash: true}
    })
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new AppError(409, 'EMAIL_TAKEN', 'Email is already registered');
    }
    throw err;
  }
};

const DUMMY_HASH = await argon2.hash('not-a-real-password-just-for-timing');

export async function login({email, password}: LoginInput) {
  const user = await prisma.user.findUnique({
    where: {email}
  });
    if (!user) {
    await argon2.verify(DUMMY_HASH, password);
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }
  const {passwordHash, ...publicUser} = user;
  const ok = await argon2.verify(passwordHash, password);
  if (!ok) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }
  return publicUser;
}

export async function createSession(
  userId: string,
  db: Prisma.TransactionClient = prisma,
  familyId: string = randomUUID(),
) {
  const refreshToken = generateRefreshToken();
  await db.refreshToken.create({
    data: {
      userId,
      familyId,
      tokenHash: hashToken(refreshToken),
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
    },
  });
  return { accessToken: signAccessToken(userId), refreshToken };
}

export async function getUserById(id: string) {
  const user = await prisma.user.findUnique({
    where: {id}, omit: {passwordHash: true}
  });
  if (!user) {
    throw new UnauthorizedError();
  }
  return user;
}

export const REUSE_GRACE_MS = 10_000;

const rotated = () => new AppError(401, 'REFRESH_TOKEN_ROTATED', 'Refresh token was just rotated');
const invalid = () => new AppError(401, 'REFRESH_INVALID', 'Refresh token is invalid or expired');

export async function refresh(rawToken: string | undefined) {
  if (!rawToken) {
    throw new AppError(401, 'REFRESH_MISSING', 'Refresh token is missing');
  }

  const stored = await prisma.refreshToken.findUnique({ where: { tokenHash: hashToken(rawToken) } });
  const now = new Date();
  if (!stored || stored.expiresAt < now) throw invalid();

  if (stored.revokedAt !== null) {
    if (now.getTime() - stored.revokedAt.getTime() < REUSE_GRACE_MS) {
      const alive = await prisma.refreshToken.count({
        where: { familyId: stored.familyId, revokedAt: null },
      });
      throw alive > 0 ? rotated() : invalid();
    }

    await prisma.refreshToken.updateMany({
      where: { familyId: stored.familyId, revokedAt: null },
      data: { revokedAt: now },
    });
    logger.warn(
      { userId: stored.userId, familyId: stored.familyId, event: 'refresh_token_reuse' },
      'refresh token reuse detected',
    );
    throw invalid();
  }

  return prisma.$transaction(async (tx) => {
    const { count } = await tx.refreshToken.updateMany({
      where: { id: stored.id, revokedAt: null },
      data: { revokedAt: now },
    });
    if (count === 0) throw rotated();
    return createSession(stored.userId, tx, stored.familyId);
  });
}

export async function logout(rawToken: string | undefined) {
  if (!rawToken) return;
  const stored = await prisma.refreshToken.findUnique({
    where: { tokenHash: hashToken(rawToken) },
    select: { familyId: true },
  });
  if (!stored) return;
  await prisma.refreshToken.updateMany({
    where: { familyId: stored.familyId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}
