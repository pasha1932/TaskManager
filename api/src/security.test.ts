import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { resetDb } from '../test/helpers.js';
import { expectError } from '../test/expect-error.js';
import { createApp } from './app.js';

let app: Express;

beforeEach(async () => {
  await resetDb();
  app = createApp();
});

describe('security headers', () => {
  it.each(['/health/live', '/api/auth/me', '/api/nope'])('%s: helmet headers, no X-Powered-By', async (path) => {
    const res = await request(app).get(path);

    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['strict-transport-security']).toMatch(/max-age=\d+/);
    expect(res.headers['content-security-policy']).toContain('frame-ancestors');
  });
});

describe('login rate limit key: IP + email', () => {
  const fail = (email: string) =>
    request(app).post('/api/auth/login').send({ email, password: 'wrong-password' });

  it('blocks the attacked account on the 6th attempt', async () => {
    for (let i = 0; i < 5; i++) expect((await fail('victim@test.local')).status).toBe(401);

    expectError(await fail('victim@test.local'), 429, 'TOO_MANY_REQUESTS');
  });

  it('does not block another account from the same IP', async () => {
    for (let i = 0; i < 5; i++) await fail('victim@test.local');

    expect((await fail('colleague@test.local')).status).toBe(401);
  });

  it('treats the email case-insensitively and ignores spaces', async () => {
    for (let i = 0; i < 5; i++) await fail('victim@test.local');

    expectError(await fail('  VICTIM@Test.Local '), 429, 'TOO_MANY_REQUESTS');
  });

  it('still limits requests without an email by IP', async () => {
    for (let i = 0; i < 5; i++) {
      await request(app).post('/api/auth/login').send({ password: 'x' });
    }

    const sixth = await request(app).post('/api/auth/login').send({ password: 'x' });
    expectError(sixth, 429, 'TOO_MANY_REQUESTS');
  });
});
