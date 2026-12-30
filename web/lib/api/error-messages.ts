// What the user reads for each API error code (codes: docs/errors.md).
// The API's own `message` is for developers and may change, so the UI never shows it.
const MESSAGES: Partial<Record<string, string>> = {
  INVALID_CREDENTIALS: 'Invalid email or password',
  EMAIL_TAKEN: 'An account with this email already exists',
  TOO_MANY_REQUESTS: 'Too many attempts. Try again in a minute.',
  INVITATION_NOT_FOUND: 'This invitation is no longer valid. Ask for a new link.',
  INVITATION_EXPIRED: 'This invitation has expired. Ask for a new one.',
  INVITATION_EMAIL_MISMATCH:
    'This invitation was sent to a different email. Log in with that email to accept it.',
  ALREADY_MEMBER: 'You are already a member of this workspace.',
  PROJECT_ARCHIVED: 'This project is archived. Unarchive it to make changes.',
  PROJECT_HAS_TASKS: 'This project has tasks. Archive it instead.',
  ASSIGNEE_NOT_A_MEMBER: 'This person is not a member of the workspace.',
  COMMENT_NOT_FOUND: 'This comment no longer exists.',
};

// NETWORK_ERROR, INTERNAL_ERROR and any code without its own text
const FALLBACK = 'Something went wrong. Please try again.';

export function messageFor(code: string) {
  return MESSAGES[code] ?? FALLBACK;
}
