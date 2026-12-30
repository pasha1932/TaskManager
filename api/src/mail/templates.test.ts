import { describe, expect, it } from 'vitest';
import { config } from '../shared/config.js';
import { escapeHtml, invitationEmail, reminderEmail } from './templates.js';

describe('escapeHtml', () => {
  it('escapes all five special characters', () => {
    expect(escapeHtml(`<a href="x">Tom & Jerry's</a>`)).toBe(
      '&lt;a href=&quot;x&quot;&gt;Tom &amp; Jerry&#39;s&lt;/a&gt;',
    );
  });
});

describe('invitationEmail', () => {
  const mail = invitationEmail({ workspaceName: 'Acme', inviterName: 'Olia', token: 'abc123token' });

  it('contains the accept link with the token in text and html', () => {
    const url = `${config.WEB_URL}/invite/abc123token`;
    expect(mail.text).toContain(url);
    expect(mail.html).toContain(`href="${url}"`);
  });

  it('names the inviter and the workspace in the subject', () => {
    expect(mail.subject).toBe('Olia invited you to Acme');
  });

  it('escapes the workspace and inviter names in html', () => {
    const evil = invitationEmail({
      workspaceName: '<b>x</b>',
      inviterName: '<script>alert(1)</script>',
      token: 't',
    });
    expect(evil.html).toContain('&lt;b&gt;x&lt;/b&gt;');
    expect(evil.html).not.toContain('<b>x</b>');
    expect(evil.html).not.toContain('<script>');
  });
});

describe('reminderEmail', () => {
  it('links to the task and escapes the title', () => {
    const mail = reminderEmail({
      taskTitle: '<i>Fix</i> login',
      taskUrl: 'http://localhost:3001/w/1/tasks/2',
      dueDate: '30 Dec 2026, 18:00 UTC',
    });
    expect(mail.subject).toBe('Due soon: <i>Fix</i> login');
    expect(mail.html).toContain('&lt;i&gt;Fix&lt;/i&gt; login');
    expect(mail.html).not.toContain('<i>');
    expect(mail.html).toContain('href="http://localhost:3001/w/1/tasks/2"');
    expect(mail.text).toContain('30 Dec 2026, 18:00 UTC');
  });
});
