import { randomUUID } from 'node:crypto';
import { test as base, expect } from '@playwright/test';

export type E2EUser = { id: string; email: string; password: string; accessToken: string };

export const test = base.extend<{ user: E2EUser }>({
  user: async ({ page }, provide) => {
    const email = `e2e-${randomUUID()}@test.local`;
    const password = 'Passw0rd!long';

    const registered = await page.request.post('/api/auth/register', {
      data: { email, password, name: 'E2E User' },
    });
    expect(registered.status()).toBe(201);

    const login = await page.request.post('/api/auth/login', { data: { email, password } });
    expect(login.status()).toBe(200);
    const body = (await login.json()) as { user: { id: string }; accessToken: string };

    await provide({ id: body.user.id, email, password, accessToken: body.accessToken });
  },
});

export { expect };
