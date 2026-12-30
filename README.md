# TaskFlow

[![CI](https://github.com/pasha1932/TaskManager/actions/workflows/ci.yml/badge.svg)](https://github.com/pasha1932/TaskManager/actions/workflows/ci.yml)

A multi-tenant task manager for small teams. It has workspaces, roles, invitations, deadline reminders and a full change history for every task.

**Live demo:** coming soon (deployment plan in [docs/deployment.md](docs/deployment.md)).

![Task list with status, priority, assignee and deadline filters](docs/images/tasks.png)

## Features

- Workspaces with Owner / Admin / Member roles, email invitations and ownership transfer
- Projects that can be archived and restored; archived projects are read-only
- A task list with filters (status, priority, assignee, project, overdue), search, sorting and pagination, all kept in the URL so a link opens the same view
- Instant status changes in the list, rolled back if the server rejects them
- A task page with inline editing, comments with "Load more", and a readable change history ("Olia changed status from To do to Done · 2 hours ago")
- Email reminders for the assignee 24 hours before a deadline
- Sessions that stay signed in across tabs and devices, with logout per device

## Tech stack

| Layer | Technologies |
|-------|--------------|
| Backend | Node.js 24, TypeScript, Express 5, Prisma 7, PostgreSQL, Redis, BullMQ, Zod 4, pino |
| Frontend | Next.js 16 (App Router), React 19, TanStack Query 5, React Hook Form + Zod, Tailwind CSS 4 |
| Infra | Docker (multi-stage images), Docker Compose, GitHub Actions, GHCR; target hosting Render + Vercel + Neon |

## Architecture

```mermaid
flowchart LR
  Browser -->|HTTPS| Web["Web (Next.js)"]
  Web -->|"rewrite /api/*"| API["API (Express)"]
  API -->|SQL| PG[(PostgreSQL)]
  API -->|"cache, rate limit, enqueue jobs"| Redis[(Redis)]
  Worker -->|dequeue jobs| Redis
  Worker -->|SQL| PG
  Worker -->|SMTP / HTTPS| Mail["Email provider"]
```

The browser talks only to the web app. Next.js proxies `/api/*` to the API, so the refresh cookie is first-party and CORS is not needed. The API and the worker are one Docker image with two start commands. More detail is in [docs/architecture.md](docs/architecture.md).

## Engineering decisions

- **Access token in memory, refresh token in an `httpOnly` cookie with rotation and reuse detection.** XSS cannot read the long-lived token, and a replayed refresh token revokes that device's whole session family. See [docs/security.md](docs/security.md).
- **Authorization order 401 → 404 → 403.** A non-member gets 404, not 403, so the API never confirms that a workspace exists. Roles are a single permission matrix that 76 integration tests check for each role. See [docs/errors.md](docs/errors.md).
- **The audit log is written in the same transaction as the change.** Task history cannot drift from the data it describes.
- **Redis is an accelerator, not a dependency.** If Redis is down, the membership cache falls back to Postgres and rate limiting fails open, so a Redis outage is not a TaskFlow outage. See [docs/adr/002-redis.md](docs/adr/002-redis.md).
- **PostgreSQL over a document store.** The data is relational (users ↔ workspaces ↔ projects ↔ tasks), and unique constraints and foreign keys enforce rules such as "one membership per user and workspace". See [docs/database.md](docs/database.md).
- **Email and reminders run as background jobs.** Each job has 5 retries with exponential backoff and a deterministic job id that prevents duplicates, so a slow or failing mail server never breaks an HTTP request.
- **Migrations run as a separate one-off step,** not in the API's start command, so several instances never migrate at once and the runtime image has no Prisma CLI.

## Testing

- **API:** 347 tests (Vitest + Supertest). Integration tests run against a real PostgreSQL and Redis, not mocks, and cover the full permission matrix, refresh-token reuse, rate limits and background jobs. Coverage: 91% of statements, 93% of lines.
- **Web:** 31 unit and component tests (Vitest, Testing Library, MSW for the API).
- **E2E:** Playwright runs the core flow (sign up → workspace → project → task → status change) and checks security headers against the real API and database.
- CI on every push and PR runs lint, type checks, tests with coverage, E2E, `npm audit` and a Docker build. A push to `main` publishes the images to GHCR.

## Security

The project was reviewed against the OWASP Top 10:2025. Highlights:

- Passwords are hashed with argon2id, and refresh and invitation tokens are stored only as SHA-256 hashes.
- Rate limits on login and registration are shared through Redis, and login takes the same time for unknown emails, so an attacker cannot use it to check which emails exist.
- `helmet` sets the security headers, and every request body is validated with strict Zod schemas, which also blocks mass assignment.

The review, with the file or test behind every mitigation and an honest list of accepted risks, is in [docs/security.md](docs/security.md).

## Getting started

Prerequisites: Node.js 24 and Docker.

```bash
git clone https://github.com/pasha1932/TaskManager.git taskflow && cd taskflow
cp api/.env.example api/.env
cp web/.env.example web/.env.local
docker compose up -d
```

`docker compose up -d` starts PostgreSQL, Redis and Mailpit. Put a real secret into `JWT_ACCESS_SECRET` in `api/.env` (`openssl rand -hex 32`).

```bash
cd api
npm ci
npx prisma generate
npx prisma migrate deploy
npm run dev
```

The API runs on http://localhost:3000. In a second terminal, start the worker, which sends emails and reminders:

```bash
cd api && npm run dev:worker
```

In a third terminal, start the web app:

```bash
cd web
npm ci
npm run dev
```

Open http://localhost:3001. Emails arrive in Mailpit at http://localhost:8025.

Tests: `npm test` in `api/` (uses a separate `taskflow_test` database) and in `web/`; `npm run e2e` in `web/`.

### Run everything with Docker

```bash
cp api/.env.docker.example api/.env.docker
docker compose --profile app up --build
```

The web app is at http://localhost:3100 and the API at http://localhost:4100. Migrations run automatically before the API starts.

## Project structure

```text
taskflow/
├── api/
│   ├── prisma/            schema and migrations
│   ├── src/
│   │   ├── modules/       auth, workspaces, members, invitations, projects, tasks, comments, audit
│   │   ├── middlewares/   auth, membership, authorize, validation, rate limit, errors
│   │   ├── jobs/          queues, workers, deadline scan, token cleanup
│   │   ├── mail/          templates and transports (SMTP, Resend)
│   │   ├── shared/        config, db, redis, cache, permissions
│   │   ├── server.ts      HTTP entry point
│   │   └── worker.ts      background worker entry point
│   └── test/              integration tests and helpers
├── web/
│   ├── app/               Next.js routes (auth, workspaces, projects, tasks, invite)
│   ├── features/          workspaces, projects, tasks, comments
│   ├── lib/               API client, auth, validation, permissions
│   ├── components/        shared UI
│   └── e2e/               Playwright tests
├── docs/                  architecture, database, errors, security, deployment, ADRs
└── compose.yaml
```

## Known limitations & roadmap

Known limitations (details in [docs/security.md](docs/security.md#accepted-risks)):

- On free hosting the API sleeps after 15 minutes idle, so the first request is slow and reminders can run late.
- There is no Content-Security-Policy on the web app yet.
- An access token stays valid for up to 5 minutes after its session is revoked.
- There is no 2FA and no email verification.

Next steps:

- Real-time updates over WebSocket instead of refetch on focus
- File attachments on tasks
- A Kanban board view with drag and drop
- `@mentions` in comments with notifications

## License

[MIT](LICENSE)
