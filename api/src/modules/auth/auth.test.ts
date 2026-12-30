import type { Express } from 'express';
import request from 'supertest';
import { errorWithoutRequestId, expectError } from '../../../test/expect-error.js';
import { beforeEach, describe, expect, it } from 'vitest';
import { registerUser, resetDb } from '../../../test/helpers.js';
import { createApp } from '../../app.js';

let app: Express;

beforeEach(async () => {
  await resetDb();
  // A fresh app per test also means a fresh rate-limit counter.
  app = createApp();
});

/** "refresh_token=abc; Path=/api/auth; HttpOnly" → "refresh_token=abc" */
function cookieValue(setCookie: string[] | string | undefined): string {
  const first = Array.isArray(setCookie) ? setCookie[0] : setCookie;
  return (first ?? '').split(';')[0] ?? '';
}

describe('POST /api/auth/register', () => {
  it('creates a user and sets the refresh cookie', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: 'ann@test.com', password: 'secret123', name: 'Ann' });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      user: { email: 'ann@test.com', name: 'Ann' },
      accessToken: expect.any(String) as unknown,
    });
    expect(res.body).not.toHaveProperty('user.passwordHash');

    const setCookie = res.headers['set-cookie'];
    expect(setCookie?.[0]).toContain('refresh_token=');
    expect(setCookie?.[0]).toContain('HttpOnly');
    expect(setCookie?.[0]).toContain('Path=/api/auth');
  });

  it('normalizes email to lowercase', async () => {
    const { user } = await registerUser(app, { email: '  Foo@Test.COM ' });

    expect(user.email).toBe('foo@test.com');
  });

  it('returns 409 EMAIL_TAKEN for a duplicate email', async () => {
    await registerUser(app, { email: 'dup@test.com' });

    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: 'DUP@test.com', password: 'secret123', name: 'Dup' });

    expectError(res, 409, 'EMAIL_TAKEN');
  });

  it('returns 400 for an invalid body', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: 'not-an-email', password: '123', name: '' });

    expectError(res, 400, 'VALIDATION_ERROR');
  });
});

describe('POST /api/auth/login', () => {
  it('logs in with correct credentials', async () => {
    await registerUser(app, { email: 'bob@test.com' });

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'bob@test.com', password: 'secret123' });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      user: { email: 'bob@test.com' },
      accessToken: expect.any(String) as unknown,
    });
    expect(res.body).not.toHaveProperty('user.passwordHash');
    expect(cookieValue(res.headers['set-cookie'])).toMatch(/^refresh_token=.+/);
  });

  it('returns 401 INVALID_CREDENTIALS for a wrong password', async () => {
    await registerUser(app, { email: 'bob@test.com' });

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'bob@test.com', password: 'wrong-password' });

    expectError(res, 401, 'INVALID_CREDENTIALS');
  });

  it('returns the same 401 for an unknown email', async () => {
    await registerUser(app, { email: 'bob@test.com' });

    const wrongPassword = await request(app)
      .post('/api/auth/login')
      .send({ email: 'bob@test.com', password: 'wrong-password' });
    const unknownEmail = await request(app)
      .post('/api/auth/login')
      .send({ email: 'ghost@test.com', password: 'wrong-password' });

    expectError(unknownEmail, 401, 'INVALID_CREDENTIALS');
    // requestId differs per request, everything else must be identical
    expect(errorWithoutRequestId(unknownEmail)).toEqual(errorWithoutRequestId(wrongPassword));
  });
});

describe('GET /api/auth/me', () => {
  it('returns the current user', async () => {
    const { user, accessToken } = await registerUser(app);

    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ user: { id: user.id, email: user.email } });
    expect(res.body).not.toHaveProperty('user.passwordHash');
  });

  it('returns 401 TOKEN_MISSING without a token', async () => {
    const res = await request(app).get('/api/auth/me');

    expectError(res, 401, 'TOKEN_MISSING');
  });

  it('returns 401 for an invalid token', async () => {
    const res = await request(app).get('/api/auth/me').set('Authorization', 'Bearer not-a-jwt');

    expectError(res, 401, 'UNAUTHORIZED');
  });
});

describe('POST /api/auth/refresh', () => {
  it('issues a new access token and rotates the cookie', async () => {
    const { cookie } = await registerUser(app);

    const res = await request(app).post('/api/auth/refresh').set('Cookie', cookieValue(cookie));

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ accessToken: expect.any(String) as unknown });
    const newCookie = cookieValue(res.headers['set-cookie']);
    expect(newCookie).toMatch(/^refresh_token=.+/);
    expect(newCookie).not.toBe(cookieValue(cookie));
  });

  it('returns 401 REFRESH_TOKEN_ROTATED for a token rotated a moment ago', async () => {
    const { cookie } = await registerUser(app);
    await request(app).post('/api/auth/refresh').set('Cookie', cookieValue(cookie));

    const res = await request(app).post('/api/auth/refresh').set('Cookie', cookieValue(cookie));

    expectError(res, 401, 'REFRESH_TOKEN_ROTATED');
  });

  it('returns 401 REFRESH_MISSING without a cookie and clears it', async () => {
    const res = await request(app).post('/api/auth/refresh');

    expectError(res, 401, 'REFRESH_MISSING');
    expect(res.headers['set-cookie']?.[0]).toContain('Expires=Thu, 01 Jan 1970');
  });
});

describe('POST /api/auth/logout', () => {
  it('revokes the refresh token', async () => {
    const { cookie } = await registerUser(app);

    const logoutRes = await request(app).post('/api/auth/logout').set('Cookie', cookieValue(cookie));
    const refreshRes = await request(app).post('/api/auth/refresh').set('Cookie', cookieValue(cookie));

    expect(logoutRes.status).toBe(204);
    expectError(refreshRes, 401, 'REFRESH_INVALID');
  });

  it('returns 204 even without a cookie', async () => {
    const res = await request(app).post('/api/auth/logout');

    expect(res.status).toBe(204);
  });
});

describe('rate limit', () => {
  it('returns 429 on the 6th login within a minute', async () => {
    const credentials = { email: 'ghost@test.com', password: 'wrong-password' };

    for (let i = 0; i < 5; i++) {
      const res = await request(app).post('/api/auth/login').send(credentials);
      expect(res.status).toBe(401);
    }
    const sixth = await request(app).post('/api/auth/login').send(credentials);

    expectError(sixth, 429, 'TOO_MANY_REQUESTS');
  });

  it('does not limit refresh', async () => {
    for (let i = 0; i < 6; i++) {
      const res = await request(app).post('/api/auth/refresh');
      expect(res.status).toBe(401);
    }
  });
});
