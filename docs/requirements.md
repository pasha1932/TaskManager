# TaskFlow — Requirements (v0.1)

## 1. Roles and permission matrix
Workspace roles (a role belongs to a membership, not to a user):
- Owner — One owner per workspace, can invite admin/member
- Admin — Manages members
- Member — Works with tasks and comments

| Action | Owner | Admin | Member |
|---|---|---|---|
| Edit workspace | + | + | - |
| Delete workspace | + | - | - |
| Invite a member | + | +(only member) | - |
| Change a role | +(not him) | - | - |
| Remove a member | +(not him) | +(only member) | - |
| Leave the workspace | +(after giving his role to other) | + | + |
| Create / edit a project | + | + | - |
| Archive / delete a project | + | +(not delete) | - |
| Create a task, change status | + | + | + |
| Delete a task | + | + | +(created by him) |
| Edit  someone else's comment | - | - | - |
| Delete someone else's comment | + | + | - |
| Check audit log | + | + | - |

A non-member requests a resource of the workspace → 404 (the same answer as for a workspace that does not exist, so outsiders cannot tell whether it exists). A member without the right role → 403.

## 2. User stories (Must only)
- AUTH-01 — As a Guest, I want to register with email and password, so that I can start using TaskFlow.
- AUTH-02 - As a Guest, I want to login with email and password, so that I can see my workspace
- WS-01 — As an Owner, I want to create workspace, so that I can add projects
- MEM-01 — As an Owner, I want to invite member, so that he can work in workspace
- PRJ-01 — As an Admin, I want to create project, so that I can add tasks
- TASK-01 — As a Member, I want to create a task, so that that the team knows what needs to be done
- CMT-01 — As a Member, I want to write a comment, so that everyone see it

MEM-02 Scenario: the last Owner cannot leave
  Given Pasha is the only Owner of workspace "Acme"
  When  Pasha tries to leave "Acme"
  Then  the API returns 409
  And   Pasha is still the Owner of "Acme"
TASK-02 Scenario: Assignee is not from this workspace
  Given Pasha belongs to another workspace
  When  Pasha is assigned to the task
  Then  the API returns 422
PRJ-02 Scenario: Admin tries to delete project
  Given Pasha is Admin of the workspace
  When  Pasha tries to delete the project
  Then  the API returns 403
## 3. Edge cases and MVP scope
| What if… | Decision (status code / what happens to data) |
|---|---|
| The last Owner wants to leave | 409 Firstly change owner to someone else |
| A removed member is assigned to tasks | His tasks become unassigned, comments leave with "former participant"|
| The assignee is not in this workspace | 422 Assignee should be in the same workspace. The same with tasks/projects |
| Invite to an email that is already a member | 409 Error |
| A project with tasks is deleted | 409 Error. Project can be only archived |
| Deadline in the past while creating | Allowed. UI highlights expired items |

- **Must (MVP):** auth (registration, login, logout, refresh), workspaces, roles and check permissions, transfer of ownership, inviting (url, without email), projects, tasks(status, priorities, assignee), comments, filters + pagination, deploy.
- **Should :** audit log, email-reminder about deadlines(queue), cache (Redis), text search.
- **Won't (out of scope):** real-time, file attachments, paying/tarifs, OAuth, subtasks, in-app notifications, removing account, mobile app, cursor pagination.