# 002 — Redis: membership cache and shared rate limit

Status: Accepted
Date: 2026-12-29

## Context

Every request under `/api/workspaces/:workspaceId/...` passes `requireMembership`, which runs a `SELECT` on `memberships`. It is the most frequent query in the API, and its answer (the user's role) rarely changes.

The login and register rate limits are counted in the memory of the process. With two API instances behind a load balancer, each instance keeps its own counter, so an attacker gets twice the allowed attempts.

## Decision

Add Redis as an **accelerator, not a source of truth**. Postgres stays the only place where data lives; anything in Redis can be lost without losing data. `REDIS_URL` is optional: without it the API runs exactly as before.

**Membership cache (cache-aside).**

- Only the role is cached, under `tf:membership:{workspaceId}:{userId}`. The whole `Membership` row is not cached, because its dates would come back from JSON as strings.
- TTL is 60 seconds. This is the longest window in which a stale role can be used if an invalidation is ever forgotten.
- "Not a member" is not cached. A user who accepts an invitation gets access immediately, and a request for someone else's workspace costs one indexed `SELECT`.
- Every change of a membership invalidates the key **after** the transaction commits: role change, removal, leaving, ownership transfer (both users) and workspace deletion (all members, ids read before the delete). Invalidating before the commit would let a parallel request read the old role and put it back into the cache.

**Rate limit.** Login and register each have their own `RedisStore` (prefixes `tf:rl:login:` and `tf:rl:register:`), so both instances share one counter per route and the two routes do not share a counter with each other.

All keys start with `tf:` so they do not collide with other applications using the same Redis. Tests use a separate logical database (`/1`).

## Consequences

**Redis is down: cache.** Fail-open. Every read goes straight to Postgres; the API answers normally, a little slower. `/health/ready` returns 200 with `redis: "down"` (it returns 503 only when the database is down). The client is created with `disableOfflineQueue`, so commands fail at once instead of waiting in a queue and holding the request.

**Redis is down: rate limit.** Fail-open as well (`passOnStoreError: true`). Login keeps working, but without brute-force protection until Redis is back. Each such request is logged with `logger.error`, so monitoring sees the outage. The alternative, fail-closed, would mean nobody can log in while Redis is down; for TaskFlow an outage of login is worse than a short window without the limit.

**Redis is down at startup.** The server waits for Redis at most 3 seconds and then starts anyway. The cache starts working as soon as the client reconnects in the background. The rate limit stays in process memory (the previous behaviour) until the next restart, because the store is chosen when the app is created.

**Cost.** One more service to run in development, CI and production. Every membership change must remember to invalidate; the tests in `src/shared/cache.membership.test.ts` (removed member gets 404, demoted admin gets 403 right away) exist to catch a forgotten invalidation.
