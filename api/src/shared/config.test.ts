import { describe, expect, it } from 'vitest';
import { parseConfig } from './config.js';

const base = {
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  JWT_ACCESS_SECRET: 'x'.repeat(32),
};

const issuesOf = (env: Record<string, string>) => {
  const r = parseConfig(env);
  return r.success ? [] : r.error.issues.map((i) => i.path.join('.'));
};

describe('config', () => {
  it('defaults to SMTP and no in-process worker', () => {
    const r = parseConfig(base);
    expect(r.success).toBe(true);
    expect(r.data).toMatchObject({ MAIL_TRANSPORT: 'smtp', RUN_WORKER_IN_API: false });
  });

  it('requires RESEND_API_KEY when MAIL_TRANSPORT=resend', () => {
    expect(issuesOf({ ...base, MAIL_TRANSPORT: 'resend' })).toEqual(['RESEND_API_KEY']);
    expect(issuesOf({ ...base, MAIL_TRANSPORT: 'resend', RESEND_API_KEY: '' })).toEqual(['RESEND_API_KEY']);
    expect(issuesOf({ ...base, MAIL_TRANSPORT: 'resend', RESEND_API_KEY: 're_test_123' })).toEqual([]);
  });

  it('treats an empty RESEND_API_KEY as unset, so a copied .env.example still starts', () => {
    const r = parseConfig({ ...base, RESEND_API_KEY: '' });
    expect(r.success).toBe(true);
    expect(r.data?.RESEND_API_KEY).toBeUndefined();
  });

  it('requires REDIS_URL when RUN_WORKER_IN_API=true', () => {
    expect(issuesOf({ ...base, RUN_WORKER_IN_API: 'true' })).toEqual(['REDIS_URL']);
    expect(issuesOf({ ...base, RUN_WORKER_IN_API: 'true', REDIS_URL: 'redis://localhost:6379' })).toEqual([]);
  });

  it('rejects an unknown MAIL_TRANSPORT', () => {
    expect(issuesOf({ ...base, MAIL_TRANSPORT: 'sendgrid' })).toEqual(['MAIL_TRANSPORT']);
  });
});
