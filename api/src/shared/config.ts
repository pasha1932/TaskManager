import 'dotenv/config';
import { z } from 'zod';

const Base = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: z.url({protocol: /^postgres(ql)?$/, error: 'should be postgresql://…'}),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  JWT_ACCESS_SECRET: z.string().min(32),
  ACCESS_TOKEN_TTL: z.string().default("5m"),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().default(30),
  WEB_URL: z.url().default('http://localhost:5173'),
  REDIS_URL: z.url({ protocol: /^rediss?$/, error: 'should be redis://…' }).optional(),
  SMTP_HOST: z.string().default('localhost'),
  SMTP_PORT: z.coerce.number().int().default(1025),
  MAIL_FROM: z.string().default('TaskFlow <no-reply@taskflow.local>'),
  RATE_LIMIT_ENABLED: z.stringbool().default(true),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  RUN_WORKER_IN_API: z.stringbool().default(false),
  MAIL_TRANSPORT: z.enum(['smtp', 'resend']).default('smtp'),
  RESEND_API_KEY: z.preprocess((v) => (v === '' ? undefined : v), z.string().min(1).optional()),

});

export type Config = z.infer<typeof Base>;

const Schema = Base.superRefine((c, ctx) => {
  if (c.MAIL_TRANSPORT === 'resend' && !c.RESEND_API_KEY) {
    ctx.addIssue({ code: 'custom', path: ['RESEND_API_KEY'], message: 'required when MAIL_TRANSPORT=resend' });
  }
  if (c.RUN_WORKER_IN_API && !c.REDIS_URL) {
    ctx.addIssue({ code: 'custom', path: ['REDIS_URL'], message: 'required when RUN_WORKER_IN_API=true' });
  }
});

export function parseConfig(env: NodeJS.ProcessEnv) {
  return Schema.safeParse(env);
}

const parsed = parseConfig(process.env);

if (!parsed.success) {
  const problems = parsed.error.issues.map(
    (i) => `  - ${i.path.join('.')}: ${i.message}`,
  );
  console.error(`Invalid environment variables:\n${problems.join('\n')}`);
  process.exit(1);
}

export const config = Object.freeze(parsed.data);
