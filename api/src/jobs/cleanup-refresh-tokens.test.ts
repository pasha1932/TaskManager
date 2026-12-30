import { randomUUID } from 'node:crypto';
import { beforeEach, expect, it } from 'vitest';
import { createOutsider, resetDb } from '../../test/helpers.js';
import { prisma } from '../shared/db.js';
import { cleanupRefreshTokens } from './cleanup-refresh-tokens.js';

const DAY = 24 * 60 * 60 * 1000;

beforeEach(async () => {
  await resetDb();
});

it('deletes expired tokens and tokens revoked more than 30 days ago', async () => {
  const user = await createOutsider();
  const now = Date.now();
  const make = (name: string, expiresIn: number, revokedAgo: number | null) =>
    prisma.refreshToken.create({
      data: {
        userId: user.id,
        familyId: randomUUID(),
        tokenHash: name,
        expiresAt: new Date(now + expiresIn),
        revokedAt: revokedAgo === null ? null : new Date(now - revokedAgo),
      },
    });
  await make('active', 10 * DAY, null);
  await make('expired', -DAY, null);
  await make('revoked-recently', 10 * DAY, 2 * DAY);
  await make('revoked-long-ago', 10 * DAY, 31 * DAY);

  const { count } = await cleanupRefreshTokens();

  expect(count).toBe(2);
  const left = await prisma.refreshToken.findMany({ select: { tokenHash: true }, orderBy: { tokenHash: 'asc' } });
  expect(left.map((t) => t.tokenHash)).toEqual(['active', 'revoked-recently']);
});
