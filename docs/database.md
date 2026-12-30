# TaskFlow — Database design (v0.1)

Conventions: ids are `uuid`; every table has `createdAt`; mutable tables also have `updatedAt`.
Users are never deleted (account deletion is out of scope), so relations to `User` use `Restrict`.

## 1. Tables and columns

### Enums
- Role: `OWNER`, `ADMIN`, `MEMBER`
- TaskStatus: `TODO`, `IN_PROGRESS`, `IN_REVIEW`, `DONE`
- TaskPriority: `LOW`, `MEDIUM`, `HIGH`, `URGENT`

### User
| Column | Type | Null? | Default / note |
|---|---|---|---|
| id | uuid | no | generated, PK |
| email | text | no | unique, stored lowercase |
| passwordHash | text | no | bcrypt/argon2 hash, never the password |
| name | text | no | 1–100 chars |
| createdAt | timestamptz | no | now() |
| updatedAt | timestamptz | no | auto on update |

### RefreshToken
| Column | Type | Null? | Default / note |
|---|---|---|---|
| id | uuid | no | generated, PK |
| userId | uuid | no | FK → User |
| tokenHash | text | no | unique; SHA-256 of the token, the raw token lives only in the cookie |
| expiresAt | timestamptz | no | createdAt + 30 days |
| revokedAt | timestamptz | yes | set on logout or rotation; null = active |
| createdAt | timestamptz | no | now() |

### Workspace
| Column | Type | Null? | Default / note |
|---|---|---|---|
| id | uuid | no | generated, PK |
| name | text | no | 1–100 chars |
| createdAt | timestamptz | no | now() |
| updatedAt | timestamptz | no | auto on update |

The owner is not stored here: it is the Membership with role `OWNER` (one source of truth).

### Membership
| Column | Type | Null? | Default / note |
|---|---|---|---|
| id | uuid | no | generated, PK |
| userId | uuid | no | FK → User |
| workspaceId | uuid | no | FK → Workspace |
| role | Role | no | `MEMBER` |
| createdAt | timestamptz | no | now() (= joined at) |
| updatedAt | timestamptz | no | auto on update |

### Invitation
| Column | Type | Null? | Default / note |
|---|---|---|---|
| id | uuid | no | generated, PK |
| workspaceId | uuid | no | FK → Workspace |
| email | text | no | stored lowercase |
| role | Role | no | `MEMBER`; only `ADMIN` or `MEMBER` allowed (checked in service) |
| tokenHash | text | no | unique; SHA-256 of the token from the invite link |
| invitedById | uuid | no | FK → User |
| expiresAt | timestamptz | no | createdAt + 7 days |
| acceptedAt | timestamptz | yes | null = pending |
| createdAt | timestamptz | no | now() |

Re-inviting the same email updates the existing row (new token, new expiresAt, acceptedAt = null).

### Project
| Column | Type | Null? | Default / note |
|---|---|---|---|
| id | uuid | no | generated, PK |
| workspaceId | uuid | no | FK → Workspace |
| name | text | no | 1–100 chars |
| description | text | yes | ≤ 2000 chars |
| archivedAt | timestamptz | yes | null = active; a date also tells *when* it was archived |
| createdAt | timestamptz | no | now() |
| updatedAt | timestamptz | no | auto on update |

### Task
| Column | Type | Null? | Default / note |
|---|---|---|---|
| id | uuid | no | generated, PK |
| workspaceId | uuid | no | FK → Workspace; copied from the project (see decision below) |
| projectId | uuid | no | FK → Project |
| title | text | no | 1–200 chars |
| description | text | yes | ≤ 10 000 chars |
| status | TaskStatus | no | `TODO` |
| priority | TaskPriority | no | `MEDIUM` |
| dueDate | timestamptz | yes | past dates allowed |
| assigneeId | uuid | yes | FK → User; must be a member of the workspace (checked in service) |
| createdById | uuid | no | FK → User |
| createdAt | timestamptz | no | now() |
| updatedAt | timestamptz | no | auto on update |

**Decision — `workspaceId` on Task:** stored even though it can be derived from the project.
Listing all tasks of a workspace and checking "task X belongs to workspace A" become one-table queries
(`where id = X and workspaceId = A`) instead of a join through Project. The service sets it from the
project on create; a task never moves between workspaces, so the copy cannot go stale.

### Comment
| Column | Type | Null? | Default / note |
|---|---|---|---|
| id | uuid | no | generated, PK |
| taskId | uuid | no | FK → Task |
| authorId | uuid | no | FK → User |
| body | text | no | 1–5000 chars |
| createdAt | timestamptz | no | now() |
| updatedAt | timestamptz | no | auto on update |

### AuditEvent
| Column | Type | Null? | Default / note |
|---|---|---|---|
| id | uuid | no | generated, PK |
| workspaceId | uuid | no | FK → Workspace |
| actorId | uuid | no | FK → User |
| action | text | no | e.g. `task.status_changed`, `member.removed` |
| entityType | text | no | e.g. `task`, `membership` |
| entityId | uuid | no | id of the changed record (no FK: the record may be deleted later) |
| data | jsonb | yes | details, e.g. `{ "from": "TODO", "to": "DONE" }` |
| createdAt | timestamptz | no | now() |

No `updatedAt`: audit events are append-only and never change.

### ER diagram
```mermaid
erDiagram
  USER ||--o{ MEMBERSHIP : has
  WORKSPACE ||--o{ MEMBERSHIP : has
  USER ||--o{ REFRESH_TOKEN : owns
  WORKSPACE ||--o{ INVITATION : has
  USER ||--o{ INVITATION : sends
  WORKSPACE ||--o{ PROJECT : contains
  WORKSPACE ||--o{ TASK : contains
  PROJECT ||--o{ TASK : contains
  USER |o--o{ TASK : "assigned to"
  USER ||--o{ TASK : creates
  TASK ||--o{ COMMENT : has
  USER ||--o{ COMMENT : writes
  WORKSPACE ||--o{ AUDIT_EVENT : logs
  USER ||--o{ AUDIT_EVENT : performs
```

## 2. Constraints and deletes

### Unique constraints
- `User.email`
- `RefreshToken.tokenHash`
- `Membership (userId, workspaceId)` — a user is in a workspace at most once
- `Invitation.tokenHash`
- `Invitation (workspaceId, email)` — one invitation per email per workspace (re-invite updates it)

### What happens on delete
| Foreign key | onDelete | Why |
|---|---|---|
| RefreshToken.userId → User | Cascade | tokens mean nothing without the user |
| Membership.workspaceId → Workspace | Cascade | deleting a workspace removes everyone from it |
| Membership.userId → User | Restrict | users are never deleted |
| Project.workspaceId → Workspace | Cascade | projects live only inside a workspace |
| Task.workspaceId → Workspace | Cascade | same |
| Task.projectId → Project | Cascade | the API refuses to delete a non-empty project (409 in service); Cascade lets workspace deletion clean up without errors |
| Task.assigneeId → User | SetNull | optional relation; a task can exist without an assignee |
| Task.createdById → User | Restrict | users are never deleted |
| Comment.taskId → Task | Cascade | comments belong to the task |
| Comment.authorId → User | Restrict | users are never deleted |
| Invitation.workspaceId → Workspace | Cascade | pending invites die with the workspace |
| Invitation.invitedById → User | Restrict | users are never deleted |
| AuditEvent.workspaceId → Workspace | Cascade | the log belongs to the workspace |
| AuditEvent.actorId → User | Restrict | users are never deleted |

**Removing a member** deletes a Membership row, not a User, so no foreign key fires.
`members.service` does it in one transaction: delete the Membership, set `assigneeId = null` on tasks
`where workspaceId = :workspaceId and assigneeId = :userId`

## 3. Indexes from real queries
| Query (from the endpoint list) | Index |
|---|---|
| Login: find user by email | unique(email) — already exists |
| Check membership on every `/workspaces/:workspaceId/...` request | unique(userId, workspaceId) — already exists |
| List tasks of a workspace filtered by status, sorted by dueDate | (workspaceId, status, dueDate) |
| List tasks of one project | (projectId) |
| Unassign a removed member / "my tasks" | (assigneeId) |
| List comments of a task, oldest first | (taskId, createdAt) |
| "My workspaces" for the current user | unique(userId, workspaceId) — `userId` is the first column, so it works |
| List members of a workspace | (workspaceId) on Membership |
| Find invitation by token | unique(tokenHash) — already exists |
| Find refresh token on /auth/refresh | unique(tokenHash) — already exists |
| Audit log of a workspace, newest first | (workspaceId, createdAt DESC) |

Column order matters: an index on (userId, workspaceId) helps queries that filter by `userId` alone,
but not queries that filter by `workspaceId` alone — that is why Membership also needs (workspaceId).