import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { server, testUser } from '@/test/msw';
import { renderWithProviders } from '@/test/render';
import { TaskFormDialog } from './task-form-dialog';

const WS = 'ws-1';
const project = {
  id: 'p-1',
  name: 'Web',
  description: null,
  archivedAt: null,
  taskCount: 0,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};
const member = {
  userId: 'u-2',
  name: 'Taras',
  email: 'taras@test.local',
  role: 'MEMBER',
  joinedAt: '2026-12-01T00:00:00.000Z',
};

beforeEach(() => {
  server.use(
    http.get(`/api/workspaces/${WS}/projects`, () =>
      HttpResponse.json({ data: [project], meta: { page: 1, limit: 20, total: 1, totalPages: 1 } }),
    ),
    http.get(`/api/workspaces/${WS}/members`, () =>
      HttpResponse.json({
        data: [
          { userId: testUser.id, name: testUser.name, email: testUser.email, role: 'OWNER', joinedAt: member.joinedAt },
          member,
        ],
      }),
    ),
  );
});

async function fillRequired(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Title'), 'Fix login');
  await screen.findByRole('option', { name: 'Web' });
  await user.selectOptions(screen.getByLabelText('Project'), 'p-1');
}

describe('TaskFormDialog', () => {
  it('sends the due date as UTC ISO with Z', async () => {
    let body: Record<string, unknown> | undefined;
    server.use(
      http.post(`/api/workspaces/${WS}/tasks`, async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json({ data: { id: 't-1', ...body } }, { status: 201 });
      }),
    );
    const onClose = vi.fn();
    const user = userEvent.setup();
    renderWithProviders(<TaskFormDialog wsId={WS} onClose={onClose} />);

    await fillRequired(user);
    fireEvent.change(screen.getByLabelText('Due date'), { target: { value: '2026-12-31T18:00' } });
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await vi.waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(body).toMatchObject({ projectId: 'p-1', title: 'Fix login' });
    expect(body?.dueDate).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    expect(body?.dueDate).toBe(new Date('2026-12-31T18:00').toISOString());
  });

  it('shows ASSIGNEE_NOT_A_MEMBER next to the Assignee field', async () => {
    server.use(
      http.post(`/api/workspaces/${WS}/tasks`, () =>
        HttpResponse.json(
          { error: { code: 'ASSIGNEE_NOT_A_MEMBER', message: 'Assignee is not a member', requestId: 'r-2' } },
          { status: 422 },
        ),
      ),
    );
    const onClose = vi.fn();
    const user = userEvent.setup();
    renderWithProviders(<TaskFormDialog wsId={WS} onClose={onClose} />);

    await fillRequired(user);
    await screen.findByRole('option', { name: 'Taras' });
    await user.selectOptions(screen.getByLabelText('Assignee'), 'u-2');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    const message = await screen.findByText('This person is not a member of the workspace.');
    expect(screen.getByLabelText('Assignee').nextElementSibling).toBe(message);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });
});
