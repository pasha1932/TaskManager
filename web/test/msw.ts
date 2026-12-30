import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';

export const testUser = { id: 'u-1', email: 'olia@test.local', name: 'Olia' };

export const defaultHandlers = [
  http.post('/api/auth/refresh', () => HttpResponse.json({ accessToken: 'test-token' })),
  http.get('/api/auth/me', () => HttpResponse.json({ user: testUser })),
];

export const server = setupServer(...defaultHandlers);
