import express from 'express';
import request from 'supertest';
import { expectError } from '../test/expect-error.js';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createApp } from './app.js';
import { errorHandler } from './middlewares/error-handler.js';
import { requestId } from './middlewares/request-id.js';
import { validate } from './middlewares/validate.js';

describe('app', () => {
  it('GET /health/live → 200', async () => {
    const res = await request(createApp()).get('/health/live');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('unknown route → 404 ROUTE_NOT_FOUND', async () => {
    const res = await request(createApp()).get('/nope');

    expectError(res, 404, 'ROUTE_NOT_FOUND');
  });

  it('validate: invalid body → 400 VALIDATION_ERROR', async () => {
    // A separate mini app: createApp() already ends with notFoundHandler,
    // so a route added to it afterwards would never be reached.
    const app = express();
    app.use(requestId);
    app.use(express.json());
    app.post('/test', validate({ body: z.object({ name: z.string().min(1) }) }), (_req, res) => {
      res.json({ ok: true });
    });
    app.use(errorHandler);

    const res = await request(app).post('/test').send({});

    expectError(res, 400, 'VALIDATION_ERROR');
  });
});
