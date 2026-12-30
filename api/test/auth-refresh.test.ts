import { randomUUID } from 'node:crypto';
import type { Express } from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { REUSE_GRACE_MS } from '../src/modules/auth/auth.service.js';
import { hashToken } from '../src/modules/auth/tokens.js';
import { createApp } from '../src/app.js';
import { prisma } from '../src/shared/db.js';
import { logger } from '../src/shared/logger.js';
import { expectError } from './expect-error.js';
import { resetDb } from './helpers.js';

let app: Express;

beforeEach(async () => {
  await resetDb();
  app = createApp();
});

afterEach(() => {
  vi.restoreAllMocks();
});

const PASSWORD = 'secret123';

function cookieOf(res: request.Response): string {
  const setCookie = res.headers['set-cookie'] as unknown as string[] | undefined;
  const cookie = (setCookie?.[0] ?? '').split(';')[0] ?? '';
  expect(cookie).toMatch(/^refresh_token=.+/);
  return cookie;
}

const rawOf = (cookie: string) => decodeURIComponent(cookie.slice('refresh_token='.length));

async function signUp() {
  const email = `u-${randomUUID()}@test.local`;
  const res = await request(app).post('/api/auth/register').send({ email, password: PASSWORD, name: 'Test' });
  expect(res.status).toBe(201);
  return { email, cookie: cookieOf(res) };
}

async function login(email: string) {
  const res = await request(app).post('/api/auth/login').send({ email, password: PASSWORD });
  expect(res.status).toBe(200);
  return cookieOf(res);
}

const refresh = (cookie: string) => request(app).post('/api/auth/refresh').set('Cookie', cookie);

async function rotate(cookie: string) {
  const res = await refresh(cookie);
  expect(res.status).toBe(200);
  return cookieOf(res);
}

async function ageRevocation(cookie: string) {
  await prisma.refreshToken.update({
    where: { tokenHash: hashToken(rawOf(cookie)) },
    data: { revokedAt: new Date(Date.now() - REUSE_GRACE_MS - 1000) },
  });
}

describe('refresh token rotation', () => {
  it('rotates T1 → T2 → T3 inside one family', async () => {
    const { cookie: t1 } = await signUp();

    const t2 = await rotate(t1);
    const t3 = await rotate(t2);

    expect(new Set([t1, t2, t3]).size).toBe(3);
    const tokens = await prisma.refreshToken.findMany({ orderBy: { createdAt: 'asc' } });
    expect(tokens).toHaveLength(3);
    expect(new Set(tokens.map((t) => t.familyId)).size).toBe(1);
    expect(tokens.filter((t) => t.revokedAt === null)).toHaveLength(1);
  });

  it('gives each login its own family', async () => {
    const { email } = await signUp();
    await login(email);

    const families = await prisma.refreshToken.findMany({ select: { familyId: true } });
    expect(new Set(families.map((f) => f.familyId)).size).toBe(2);
  });
});

describe('reuse detection', () => {
  it('answers REFRESH_TOKEN_ROTATED inside the grace period and keeps the family alive', async () => {
    const { cookie: t1 } = await signUp();
    const t2 = await rotate(t1);

    const reused = await refresh(t1);

    expectError(reused, 401, 'REFRESH_TOKEN_ROTATED');
    expect((await refresh(t2)).status).toBe(200);
  });

  it('revokes the whole family when an old token comes back after the grace period', async () => {
    const warn = vi.spyOn(logger, 'warn');
    const { cookie: t1 } = await signUp();
    const t2 = await rotate(t1);
    await ageRevocation(t1);

    const reused = await refresh(t1);
    const afterReuse = await refresh(t2);

    expectError(reused, 401, 'REFRESH_INVALID');
    expectError(afterReuse, 401, 'REFRESH_INVALID');
    expect(await prisma.refreshToken.count({ where: { revokedAt: null } })).toBe(0);
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({ event: 'refresh_token_reuse' }),
      'refresh token reuse detected',
    );
  });

  it('does not touch other sessions of the same user', async () => {
    const { email, cookie: laptop } = await signUp();
    const phone = await login(email);
    const laptop2 = await rotate(laptop);
    await ageRevocation(laptop);

    expectError(await refresh(laptop), 401, 'REFRESH_INVALID');
    expectError(await refresh(laptop2), 401, 'REFRESH_INVALID');

    expect((await refresh(phone)).status).toBe(200);
  });
});

describe('race', () => {
  it('lets exactly one of two parallel refreshes with the same token win', async () => {
    const { cookie: t1 } = await signUp();

    const results = await Promise.all([refresh(t1), refresh(t1)]);

    const statuses = results.map((r) => r.status).sort();
    expect(statuses).toEqual([200, 401]);
    const loser = results.find((r) => r.status === 401)!;
    expectError(loser, 401, 'REFRESH_TOKEN_ROTATED');
    expect(await prisma.refreshToken.count({ where: { revokedAt: null } })).toBe(1);
  });
});

describe('logout', () => {
  it('revokes every token of the session, not only the current one', async () => {
    const { cookie: t1 } = await signUp();
    const t2 = await rotate(t1);
    const t3 = await rotate(t2);

    const out = await request(app).post('/api/auth/logout').set('Cookie', t3);
    expect(out.status).toBe(204);

    for (const token of [t1, t2, t3]) {
      const res = await refresh(token);
      expect(res.status).toBe(401);
    }
    expect(await prisma.refreshToken.count({ where: { revokedAt: null } })).toBe(0);
  });

  it('logs the session out even when called with an already rotated token', async () => {
    const { cookie: t1 } = await signUp();
    const t2 = await rotate(t1);

    await request(app).post('/api/auth/logout').set('Cookie', t1);

    expectError(await refresh(t2), 401, 'REFRESH_INVALID');
  });

  it('keeps other sessions logged in', async () => {
    const { email, cookie: laptop } = await signUp();
    const phone = await login(email);

    await request(app).post('/api/auth/logout').set('Cookie', laptop);

    expect((await refresh(phone)).status).toBe(200);
  });
});
