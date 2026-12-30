import { expect, test } from '@playwright/test';

test('web pages send the security headers and hide the framework', async ({ request }) => {
  const res = await request.get('/login');
  const headers = res.headers();

  expect(res.status()).toBe(200);
  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
  expect(headers['x-frame-options']).toBe('DENY');
  expect(headers['permissions-policy']).toBe('camera=(), microphone=(), geolocation=()');
  expect(headers['x-powered-by']).toBeUndefined();
});

test('API responses through the proxy have no X-Powered-By', async ({ request }) => {
  const res = await request.get('/api/auth/me');

  expect(res.status()).toBe(401);
  expect(res.headers()['x-powered-by']).toBeUndefined();
});
