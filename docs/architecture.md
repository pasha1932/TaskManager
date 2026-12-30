# TaskFlow — Architecture (v0.1)

## 1. System overview

### Diagram
```mermaid
flowchart LR
  Browser["Browser"] -->|HTTPS| Web["Web (Next.js)"]
  Web -->|JSON| API["API (Express)"]
  API -->|SQL| PostgreSQL["PostgreSQL"]
  API -->|cache + enqueue jobs| Redis["Redis"]
  Worker["Worker"] -->|dequeue jobs| Redis
  Worker -->|SQL| PostgreSQL
```

### Where each part runs
| Part | Hosting | URL / domain |
|---|---|---|
| Web (Next.js) | Vercel | taskflow.vercel.app |
| API (Express) | Render | taskflow-api.onrender.com |
| PostgreSQL | Render | — |
| Redis | Render | — |
| Worker | Render | — |

### Key decisions
- How the browser reaches the API (direct cross-site calls or a proxy through the web app): The frontend proxies /api/* to the backend via rewrites in Next.js. Rewrites allow the path to be rewritten to an external address. — why: To the browser, it all appears as a single site, and the cookie issue is resolved.
- Access token: lifetime 5m, where the client keeps it in memory of js-app
- Refresh token: lifetime 30d, stored in cookies, cookie flags httpOnly
- CORS: not needed (same-site via proxy)
- Cookie: Secure; SameSite=Lax; Path=/api/auth
- Error format: {error: {code, message, details?, requestId}} — the HTTP status is not repeated in the body; codes are listed in docs/errors.md
- Pagination format: {data: [], meta: {limit, page, total, totalPages}}
- Validation schemas are duplicated in `api` and `web` on purpose: the frontend checks fields for instant hints, the backend checks everything again. A shared package used by both is a *Could*.
- Page protection runs in the browser (RequireAuth), not in the Next.js server (proxy.ts): a page request carries no refresh cookie (it is scoped to Path=/api/auth) and the access token lives only in the tab's memory, so the server cannot tell who is logged in. Trade-off: a short spinner on the first load while the client refreshes the session.
- The web image is built per environment. `next.config.ts` runs during `next build`, so the `/api/*` rewrite target (`API_URL`) and every `NEXT_PUBLIC_*` value are baked into the image. They are passed as `--build-arg` (in compose: `build.args`); `docker run -e API_URL=…` has no effect on a built image.
- Migrations run as a separate one-off step (`migrate` target of `api/Dockerfile`, a pre-deploy command in production), never in the API's start command: several API instances would migrate at once, the runtime image would need the Prisma CLI, and a failed migration would put the API into a restart loop.
- API and worker are one image (`runtime` target) with two commands: `node dist/server.js` and `node dist/worker.js`. The worker has no HTTP server, so its container runs with the image healthcheck disabled.

## 2. Modules and layers

### Modules
- auth - users (passwords), refresh tokens (sessions)
- workspaces - workspaces
- members - memberships
- invitations - invitations
- projects - projects
- tasks - tasks
- comments - comments

### Folder structure
```
src/
  app.ts
  server.ts
  middlewares/
    require-membership.ts
    require-auth.ts
    validate.ts
    errro-handler.ts
  shared/
    errors.ts
    config.ts
    db.ts
    logger.ts
  modules/
    auth/
      auth.routes.ts
      auth.schemas.ts
      auth.service.ts
    projects/
      projects.routes.ts
      projects.schemas.ts
      projects.service.ts
    workspaces/
      workspaces.routes.ts
      workspaces.schemas.ts
      workspaces.service.ts
    tasks/
      tasks.routes.ts
      tasks.schemas.ts
      tasks.service.ts
    comments/
      comments.routes.ts
      comments.schemas.ts
      comments.service.ts
    members/
      members.routes.ts
      members.schemas.ts
      members.service.ts
```

### Layers — one sentence each
- Route: receives the HTTP request, calls the service and sends the response
- Validation: checks the shape of body, params or query with schemas
- Permission check: loads the user's permission for :workspaceId and restrict access. 404 for non-members, 403 for insufficient permissions
- Service: business rules that need access to database
- Data access: Access to database (Prisma)

Every query for a workspace resource filters by both its id and workspaceId from the URL. Not found → 404.

### Where does it go? (layer + module)
| Rule | Layer / module |
|---|---|
| `title` is 1–200 chars | Validation + schemas.ts |
| Assignee must be a member of the same workspace | Service + service.ts |
| Only Owner can delete a workspace | Permission check + middleware |
| Hash the password | Service + auth.service.ts |
| Map "not found" to 404 JSON | Error handler + errors.ts |
| Write an audit event when a task status changes | Service + tasks.service.ts (same transaction as the status update) |

## 3. API and data

### Entities 

- User 1 — N Membership
- Workspace 1 — N Membership (stores role; unique per userId + workspaceId)
- Workspace 1 — N Project
- Workspace 1 — N Invitation
- Workspace 1 — N AuditEvent
- Project 1 — N Task
- Task 1 — N Comment
- User 1 — N Task (as assignee; assigneeId is optional)
- User 1 — N Task (as creator; createdById)
- User 1 — N Comment (as author)
- User 1 — N Invitation (as inviter)
- User 1 — N AuditEvent (as actor)

### Endpoints
- All endpoints except register/login/refresh return 401 without a valid access token.
- `:memberId` is the userId of the member.
- All routes are mounted under /api

| Method | Path | Who can | Success | Errors |
|---|---|---|---|---|
| POST | /auth/register | Guest | 201 | 409 email taken, 400 |
| POST | /auth/login | Guest | 200 | 401,  400, 429 |
| POST | /auth/refresh | cookie holder | 200 | 401 |   
| POST | /auth/logout | User | 204 | - |   
| GET | /auth/me | User | 200 | - |   
| GET | /workspaces | User | 200 | - |   
| GET | /workspaces/:workspaceId | any member | 200 | 404 |   
| POST | /workspaces | User | 201 | 400 |   
| PATCH | /workspaces/:workspaceId | Owner, Admin | 200 | 400, 403, 404 |   
| DELETE | /workspaces/:workspaceId | Owner | 204 | 404, 403 |   
| GET | /workspaces/:workspaceId/projects | any member | 200 | 404 not a member |   
| POST | /workspaces/:workspaceId/projects | Owner, Admin | 201 | 400, 403, 404 |   
| PATCH | /workspaces/:workspaceId/projects/:projectId | Owner, Admin | 200 | 400, 403, 404 |   
| POST | /workspaces/:workspaceId/projects/:projectId/archive | Owner, Admin | 200 | 403, 404 |   
| DELETE | /workspaces/:workspaceId/projects/:projectId | Owner | 204 | 403, 404, 409 has tasks |
| GET | /workspaces/:workspaceId/members | any member | 200 | 404 |   
| GET | /workspaces/:workspaceId/invitations | Owner, Admin | 200 | 403, 404 |   
| POST | /workspaces/:workspaceId/invitations | Owner, Admin | 201 | 400, 403, 404, 409 |   
| POST | /invitations/:token/accept | User (email = invite email) | 200 | 403, 404, 409, 410 overdue |   
| DELETE | /workspaces/:workspaceId/invitations/:invitationId | Owner, Admin | 204 | 403, 404 |   
| PATCH | /workspaces/:workspaceId/members/:memberId | Owner | 200 | 400, 403, 404, 409 cannot change own role |   
| DELETE | /workspaces/:workspaceId/members/:memberId | Owner, Admin | 204 | 403, 404, 409 use leave to remove yourself |     
| POST | /workspaces/:workspaceId/members/leave | any member | 204 | 404, 409 owner must transfer ownership first |   
| POST | /workspaces/:workspaceId/transfer-ownership | Owner | 200 | 400, 403, 404, 422 target is not a member |   
| GET | /workspaces/:workspaceId/tasks | any member | 200 | 404|   
| GET | /workspaces/:workspaceId/tasks/:taskId | any member | 200 | 404 |   
| POST | /workspaces/:workspaceId/tasks | any member | 201 | 400, 404, 409 project archived, 422 assignee is not a member|   
| PATCH | /workspaces/:workspaceId/tasks/:taskId  | any member | 200 | 400, 404, 409 project archived, 422 assignee is not a member |   
| DELETE | /workspaces/:workspaceId/tasks/:taskId | Owner, Admin, Member(author) | 204 | 404, 403 |    
| GET | /workspaces/:workspaceId/tasks/:taskId/comments | any member | 200 | 404 |   
| POST | /workspaces/:workspaceId/tasks/:taskId/comments | any member | 201 | 400, 404|   
| PATCH | /workspaces/:workspaceId/tasks/:taskId/comments/:commentId  | author only | 200 | 400, 403, 404 |   
| DELETE | /workspaces/:workspaceId/tasks/:taskId/comments/:commentId  | Owner, Admin, author | 204 | 404, 403 |
| GET | /workspaces/:workspaceId/audit | Owner, Admin | 200 | 400, 403, 404 |
| GET | /workspaces/:workspaceId/tasks/:taskId/history | any member | 200 | 400, 404 |    