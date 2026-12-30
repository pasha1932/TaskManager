# TaskFlow — Deployment

Goal: a working public demo link for a portfolio, on free plans only.

```
Browser ──▶ Vercel (web, Next.js) ──rewrite /api/*──▶ Render web service: taskflow-api (image from GHCR)
                                                          │  API + BullMQ workers in one process
                                                          ├──▶ Neon Postgres (pooled URL)
                                                          ├──▶ Render Key Value (Valkey, internal URL)
                                                          └──▶ Resend (email over HTTPS)
```

All server-side parts run in Frankfurt (Render `frankfurt`, Neon `aws-eu-central-1`), so internal URLs work and the API ↔ database round trip stays short.

## Decisions

### 1. Worker: inside the API process (`RUN_WORKER_IN_API=true`)

Render has no free plan for background workers. The API image already contains the worker code, so with `RUN_WORKER_IN_API=true` `server.ts` calls `startWorkers()` from `src/jobs/workers.ts` in the same process. `node dist/worker.js` still works for a separate worker (local compose, or a paid Render worker later). On `SIGTERM` the API stops the workers first, then closes the queue, Prisma and Redis.

**Cost.** A free Render web service sleeps after 15 minutes without traffic. While it sleeps, the deadline scan does not run and queued emails wait. When the next request wakes the service, the scheduler catches up. A reminder can come late, but it is not lost: the scan picks every task with `reminderSentAt = null` inside the 24-hour window.

**Switch to a separate worker when:** reminders must arrive on time, or the API needs to scale to more than one instance. More instances with `RUN_WORKER_IN_API=true` would each run workers. That is safe with BullMQ, but it wastes memory.

### 2. Email: Resend over HTTPS (`MAIL_TRANSPORT=resend`)

Free Render web services block outgoing SMTP ports 25, 465 and 587. `src/mail/mailer.ts` has two transports behind one `sendMail()`:

| `MAIL_TRANSPORT` | Used in | How |
|---|---|---|
| `smtp` (default) | local dev, compose | nodemailer → Mailpit |
| `resend` | production | `POST https://api.resend.com/emails` with `RESEND_API_KEY` |

A non-2xx answer from Resend throws, so BullMQ retries the job (5 attempts, exponential backoff). The config refuses to start with `MAIL_TRANSPORT=resend` and no key.

**Cost.** Without a verified domain, Resend accepts only `onboarding@resend.dev` as the sender and delivers only to the email of the Resend account owner. Invitations to anyone else fail after the retries. This is enough for a demo.

**Revisit when:** there is a custom domain. Verify it in Resend and change `MAIL_FROM`.

### 3. Database: Neon Postgres, queues in Render Key Value

Free Render Postgres is deleted after 30 days, which would break the demo link. Neon's free plan has no expiry. Render Key Value (free) keeps data in memory only.

| Store | Plan | What is lost on restart |
|---|---|---|
| Neon Postgres | free | nothing |
| Render Key Value | free, `maxmemory-policy noeviction` | BullMQ queues and schedulers, the membership cache, rate-limit counters |

Losing Key Value data is acceptable for a demo:
- the job schedulers are recreated by `upsertJobScheduler` on every start;
- the cache and the rate-limit counters rebuild themselves;
- reminders that were not enqueued yet are found by the next scan.

What is lost: emails that were already in the queue. `scanDueTasks` sets `reminderSentAt` right after it enqueues a reminder, so a reminder sitting in the queue during a restart is not found again. A lost invitation email is less of a problem, because the inviter still gets `inviteUrl` in the API response and can share it by hand.

`noeviction` is required by BullMQ: any other eviction policy lets Redis silently drop jobs under memory pressure.

Neon gives two connection strings:

| URL | Host | Used by |
|---|---|---|
| pooled | `…-pooler.…neon.tech` | the API (`DATABASE_URL` on Render) |
| direct | `….neon.tech` | migrations only. `prisma migrate` needs session-level advisory locks, which the transaction pooler does not keep. |

Both already contain `sslmode=require`.

## Environment variables (Render dashboard, never in the repository)

| Variable | Value |
|---|---|
| `NODE_ENV` | `production` |
| `PORT` | not set, Render injects it, `config.ts` and the image healthcheck read it |
| `DATABASE_URL` | Neon **pooled** URL |
| `REDIS_URL` | Render Key Value **internal** URL (`redis://red-…:6379`) |
| `JWT_ACCESS_SECRET` | new value, `openssl rand -base64 48`, never the local one |
| `WEB_URL` | `https://<project>.vercel.app`, used in email links |
| `MAIL_TRANSPORT` | `resend` |
| `RESEND_API_KEY` | from the Resend dashboard |
| `MAIL_FROM` | `TaskFlow <onboarding@resend.dev>` |
| `RUN_WORKER_IN_API` | `true` |
| `RATE_LIMIT_ENABLED` | `true` |
| `TRUST_PROXY` | `0`. Change it only after checking which proxies add `X-Forwarded-For` in front of the API |
| `LOG_LEVEL` | `info` |

Enter values **without quotes**. Render stores them literally, so `"TaskFlow <…>"` would reach the mail provider with the quotes and be rejected as an invalid sender.

## Images and releases

CI pushes on every push to `main` (job `images` in `.github/workflows/ci.yml`):

- `ghcr.io/<owner>/taskflow-api:<sha>` and `:latest`: runtime target, used for the API (and for a separate worker if one is added);
- `ghcr.io/<owner>/taskflow-migrate:<sha>` and `:latest`: Prisma CLI, the schema and the migrations.

The packages stay private. Render pulls them with a GitHub PAT (classic, `read:packages` only), saved as a Container Registry Credential in the Render workspace.

**Deploy a release:** set the Render image to `taskflow-api:<sha>`. Render switches traffic only after the health check (`/health/ready`: database and Redis reachable) answers 200.

**Roll back:** deploy the previous `<sha>`. Migrations are not rolled back automatically, so a migration must stay compatible with the previous release (add columns first, remove them in a later release).

## Migrations

Migrations run as a separate step before a new API version, never in the API start command (see `docs/architecture.md`).

First time, from a developer machine, with the **direct** Neon URL:

```
docker login ghcr.io
docker run --rm -e DATABASE_URL="<Neon direct URL>" ghcr.io/<owner>/taskflow-migrate:<sha>
```

Expected output: `All migrations have been successfully applied`.

## Checks after a deploy

- `https://<api>.onrender.com/health/ready` → `{"status":"ok","db":"up","redis":"up"}`.
- The first request after a pause takes 30–60 s: the free service was asleep and Render starts the container on demand.
- Register, create a task, invite yourself (the Resend account email) → the email arrives.

## Accepted risks of this setup

Also listed in `docs/security.md`.

- The API sleeps after 15 minutes idle: slow first request, reminders are delayed while it sleeps.
- Queues live in memory: a Key Value restart drops emails that are waiting in the queue, reminders included (they already have `reminderSentAt`). Fix later: set `reminderSentAt` in the email job after a successful send, or use a persistent Redis.
- Resend without a domain delivers only to the account owner.
- Free plans have no SLA and small limits (Neon compute suspends when idle, Render 512 MB RAM).
