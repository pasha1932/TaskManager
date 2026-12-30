import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { server } from '@/test/msw';
import { refreshAccessToken } from './client';
import { getAccessToken, setAccessToken } from './token';

const rotated = () =>
  HttpResponse.json(
    { error: { code: 'REFRESH_TOKEN_ROTATED', message: 'Refresh token was just rotated', requestId: 'r' } },
    { status: 401 },
  );
const invalid = () =>
  HttpResponse.json(
    { error: { code: 'REFRESH_INVALID', message: 'Refresh token is invalid or expired', requestId: 'r' } },
    { status: 401 },
  );

beforeEach(() => {
  setAccessToken(null);
});

describe('refreshAccessToken', () => {
  it('retries once after REFRESH_TOKEN_ROTATED and uses the new cookie', async () => {
    let calls = 0;
    server.use(
      http.post('/api/auth/refresh', () => {
        calls += 1;
        return calls === 1 ? rotated() : HttpResponse.json({ accessToken: 'fresh' });
      }),
    );

    await expect(refreshAccessToken()).resolves.toBe('fresh');
    expect(calls).toBe(2);
    expect(getAccessToken()).toBe('fresh');
  });

  it('gives up after the second REFRESH_TOKEN_ROTATED', async () => {
    let calls = 0;
    server.use(
      http.post('/api/auth/refresh', () => {
        calls += 1;
        return rotated();
      }),
    );

    await expect(refreshAccessToken()).resolves.toBeNull();
    expect(calls).toBe(2);
  });

  it('does not retry another 401', async () => {
    let calls = 0;
    server.use(
      http.post('/api/auth/refresh', () => {
        calls += 1;
        return invalid();
      }),
    );

    await expect(refreshAccessToken()).resolves.toBeNull();
    expect(calls).toBe(1);
    expect(getAccessToken()).toBeNull();
  });
});
