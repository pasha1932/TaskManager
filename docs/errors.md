# Error codes

Every error response from the API has the same shape:

```json
{
  "error": {
    "code": "TASK_NOT_FOUND",
    "message": "Task not found",
    "requestId": "7b1c0c2e-5a4f-4f7e-9d43-2f1d6a8f0c11"
  }
}
```

- **`code`** is stable and machine-readable. The frontend picks the text it shows by `code`, never by `message`.
- **`message`** is a short English hint for developers. It may change at any time.
- **`details`** is present only for `VALIDATION_ERROR`: a list of `{ path, message }`, where `path` starts with `body`, `query` or `params` (for example `body.title`), so the form knows which field to highlight.
- The HTTP status is only in the status line of the response, not duplicated in the body.
- **`requestId`** is also sent in the `x-request-id` response header. Include it in a bug report: it finds the request in the server logs.

The list of codes lives in `api/src/shared/error-codes.ts`. A code that is not in that list does not compile.

## General

| code | HTTP | When it happens |
|---|---|---|
| `VALIDATION_ERROR` | 400 | The body, query or params do not match the schema: missing or unknown field, wrong type, value out of range. |
| `INVALID_JSON` | 400 | The body is sent as `application/json` but is not valid JSON. |
| `PAYLOAD_TOO_LARGE` | 413 | The request body is larger than the limit set in `express.json`. |
| `ROUTE_NOT_FOUND` | 404 | No route matches this method and path. |
| `UNAUTHORIZED` | 401 | The access token is invalid or expired, or its user no longer exists. Refresh the token and retry. |
| `FORBIDDEN` | 403 | The user is a member of the workspace, but their role does not allow this action (for example, a Member deletes someone else's task). |
| `NOT_FOUND` | 404 | Fallback: a record disappeared between the check and the update (Prisma P2025). |
| `CONFLICT` | 409 | Fallback: a unique or foreign-key constraint failed and the service did not handle it (Prisma P2002 / P2003). |
| `TOO_MANY_REQUESTS` | 429 | Too many attempts to register or log in (5 per minute). |
| `INTERNAL_ERROR` | 500 | An unexpected error. The response never includes the stack or the original message; find the details in the logs by `requestId`. |

## Auth

| code | HTTP | When it happens |
|---|---|---|
| `TOKEN_MISSING` | 401 | No `Authorization: Bearer <token>` header. |
| `EMAIL_TAKEN` | 409 | Registration with an email that is already registered. |
| `INVALID_CREDENTIALS` | 401 | Login with a wrong email or password. The same code for both cases, so the API does not reveal which emails exist. |
| `REFRESH_MISSING` | 401 | `POST /auth/refresh` without the `refresh_token` cookie. |
| `REFRESH_INVALID` | 401 | The refresh token is unknown, expired or revoked by logout. Also returned when an already rotated token is reused after the grace period: the whole session (token family) is revoked. |
| `REFRESH_TOKEN_ROTATED` | 401 | The refresh token was rotated less than 10 seconds ago (another tab refreshed first). The client retries once. |

## Workspaces and members

| code | HTTP | When it happens |
|---|---|---|
| `WORKSPACE_NOT_FOUND` | 404 | The workspace does not exist, its id is not a uuid, **or the user is not a member**. Outsiders get the same answer, so they cannot tell whether a workspace exists. |
| `MEMBER_NOT_FOUND` | 404 | The user in the URL is not a member of this workspace. |
| `CANNOT_CHANGE_OWN_ROLE` | 409 | The Owner tries to change their own role. Use transfer of ownership instead. |
| `USE_LEAVE_TO_REMOVE_YOURSELF` | 409 | A user tries to remove themselves via `DELETE /members/:memberId`. Use `POST /members/leave`. |
| `OWNER_MUST_TRANSFER_OWNERSHIP` | 409 | The Owner tries to leave the workspace. Transfer ownership first. |
| `ALREADY_OWNER` | 422 | Transfer of ownership to the current Owner. |
| `TARGET_NOT_A_MEMBER` | 422 | Transfer of ownership to a user who is not a member of the workspace. |

## Invitations

| code | HTTP | When it happens |
|---|---|---|
| `ALREADY_MEMBER` | 409 | Inviting an email that already belongs to a member, or accepting an invitation when already a member. |
| `INVITATION_NOT_FOUND` | 404 | The invitation token is unknown, was replaced by a newer invitation, or was already accepted. |
| `INVITATION_EXPIRED` | 410 | The invitation is older than 7 days. Ask for a new one. |
| `INVITATION_EMAIL_MISMATCH` | 403 | The logged-in user's email differs from the email the invitation was sent to. |

## Projects, tasks and comments

| code | HTTP | When it happens |
|---|---|---|
| `PROJECT_NOT_FOUND` | 404 | The project does not exist in this workspace (including a project of another workspace). |
| `PROJECT_ARCHIVED` | 409 | Changing a project, or creating, changing or deleting its tasks or comments, while the project is archived. Unarchive it first. |
| `PROJECT_HAS_TASKS` | 409 | Deleting a project that still has tasks. Archive it instead. |
| `TASK_NOT_FOUND` | 404 | The task does not exist in this workspace, or its id is not a uuid. |
| `ASSIGNEE_NOT_A_MEMBER` | 422 | The assignee is not a member of this workspace. |
| `COMMENT_NOT_FOUND` | 404 | The comment does not exist on this task (including a comment of another task). |

## Reserved

These codes are defined for the generic error classes but no endpoint uses them yet.

| code | HTTP | Meaning |
|---|---|---|
| `UNPROCESSABLE` | 422 | The request is valid JSON that matches the schema but cannot be processed. |
| `GONE` | 410 | The resource existed but is no longer available. |

## Input rules

How the API treats unusual input. Each rule was checked against the running API.

| Input | Result | Why |
|---|---|---|
| Unknown field in the **body** | 400 `VALIDATION_ERROR` | Bodies use strict schemas: a typo like `titel` or a field the client must not set (`createdById`, `workspaceId`, `__proto__`) is rejected, not silently dropped. |
| Unknown parameter in the **query** | ignored | Query strings collect parameters the frontend does not control: `utm_source`, analytics, cache-busters. Rejecting them would break shared links. |
| The same query parameter twice (`?page=1&page=2`) | 400 `VALIDATION_ERROR` | It arrives as an array, which no list parameter accepts. |
| Numbers in the query in any JS notation (`?limit=1e2`) | accepted, `limit = 100` | Query values are strings converted with `Number()`. The result must still be an integer in range, so this is harmless. |
| Length limits (`title` ≤ 200, …) | counted in **Unicode characters** | 200 emoji are allowed although `'🎉'.length === 2` in JS. PostgreSQL `char_length` counts the same way. Note: the HTML `maxlength` attribute counts UTF-16 units, so in the browser the limit is reached earlier for emoji. |
| Upper-case uuids (in the URL, body or query) | accepted, normalised to lower case | Ids are stored as `text`, which compares case-sensitively, so the API lower-cases every id before using it. |
| Strings made of spaces | 400 `VALIDATION_ERROR` | Strings are trimmed before length checks, so `"   "` is empty. |
| A body that is not a JSON object (`[]`) | 400 `VALIDATION_ERROR` | |
| A body that is not valid JSON (`{"title":`, `"x"`) | 400 `INVALID_JSON` | |
| A JSON body sent as `text/plain` | 400 `VALIDATION_ERROR` | The body is not parsed, so required fields are missing. Never a 500. |
| A body over 100 KB | 413 `PAYLOAD_TOO_LARGE` | |
| `Authorization: Bearer` with no token | 401 `TOKEN_MISSING` | |
| A token signed with another secret, or expired | 401 `UNAUTHORIZED` | |
