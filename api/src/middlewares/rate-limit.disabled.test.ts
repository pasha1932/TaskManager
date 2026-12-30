import request from 'supertest';
import { beforeEach, expect, it, vi } from 'vitest';
import { resetDb } from '../../test/helpers.js';

vi.hoisted(() => {
  process.env.RATE_LIMIT_ENABLED = 'false';
});

const { createApp } = await import('../app.js');

beforeEach(async () => {
  await resetDb();
});

it('does not return 429 when RATE_LIMIT_ENABLED=false', async () => {
  const app = createApp();
  const statuses: number[] = [];
  for (let i = 0; i < 8; i++) {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: `nobody-${i}@test.local`, password: 'wrong-password' });
    statuses.push(res.status);
  }
  expect(statuses).not.toContain(429);
  expect(new Set(statuses)).toEqual(new Set([401]));
});
