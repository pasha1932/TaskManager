import { randomUUID } from 'node:crypto';
import { expect, test } from './fixtures';

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

test('register → workspace → project → task → done', async ({ page }) => {
  await page.goto('/register');
  await page.getByLabel('Name').fill('E2E Owner');
  await page.getByLabel('Email').fill(`e2e-${randomUUID()}@test.local`);
  await page.getByLabel('Password').fill('Passw0rd!long');
  await page.getByRole('button', { name: 'Sign up' }).click();
  await expect(page).toHaveURL(/\/workspaces$/);

  await page.getByLabel('Workspace name').fill('E2E WS');
  await page.getByRole('button', { name: 'Create' }).click();
  await expect(page).toHaveURL(/\/w\/[^/]+\/projects$/);

  await page.getByRole('button', { name: 'New project' }).click();
  await page.getByRole('dialog').getByLabel('Name').fill('Launch');
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await page.getByRole('link', { name: 'Launch' }).click();
  await expect(page).toHaveURL(/\/projects\/[^/]+$/);

  await page.getByRole('button', { name: 'New task' }).click();
  await page.getByRole('dialog').getByLabel('Title').fill('Write tests');
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();

  const row = page.getByRole('listitem').filter({ hasText: 'Write tests' });
  await expect(row).toBeVisible();

  const saved = page.waitForResponse(
    (r) => r.request().method() === 'PATCH' && r.url().includes('/tasks/') && r.ok(),
  );
  await row.getByLabel('Status').selectOption('DONE');
  await saved;

  await page.reload();
  await expect(page.getByRole('listitem').filter({ hasText: 'Write tests' }).getByLabel('Status')).toHaveValue('DONE');
});

test('guest is redirected to login and back', async ({ page }) => {
  await page.goto('/w/some-id/tasks');

  await expect(page).toHaveURL(/\/login\?next=%2Fw%2Fsome-id%2Ftasks$/);
});

test('member cannot see archive button', async ({ browser, page, user }) => {
  const ownerContext = await browser.newContext();
  const owner = ownerContext.request;

  const reg = await owner.post('/api/auth/register', {
    data: { email: `e2e-owner-${randomUUID()}@test.local`, password: 'Passw0rd!long', name: 'Owner' },
  });
  const { accessToken: ownerToken } = (await reg.json()) as { accessToken: string };

  const ws = await owner.post('/api/workspaces', { headers: bearer(ownerToken), data: { name: 'Shared WS' } });
  const { data: workspace } = (await ws.json()) as { data: { id: string } };

  const pr = await owner.post(`/api/workspaces/${workspace.id}/projects`, {
    headers: bearer(ownerToken),
    data: { name: 'Launch' },
  });
  expect(pr.status()).toBe(201);

  const inv = await owner.post(`/api/workspaces/${workspace.id}/invitations`, {
    headers: bearer(ownerToken),
    data: { email: user.email, role: 'MEMBER' },
  });
  const { data: invitation } = (await inv.json()) as { data: { inviteUrl: string } };
  const token = invitation.inviteUrl.split('/invite/')[1];

  const accepted = await page.request.post(`/api/invitations/${token}/accept`, {
    headers: bearer(user.accessToken),
  });
  expect(accepted.status()).toBe(200);

  const ownerPage = await ownerContext.newPage();
  await ownerPage.goto(`/w/${workspace.id}/projects`);
  await expect(ownerPage.getByRole('link', { name: 'Launch' })).toBeVisible();
  await expect(ownerPage.getByRole('button', { name: 'Archive', exact: true })).toBeVisible();
  await ownerContext.close();

  await page.goto(`/w/${workspace.id}/projects`);
  await expect(page.getByRole('link', { name: 'Launch' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Archive', exact: true })).toHaveCount(0);
});
