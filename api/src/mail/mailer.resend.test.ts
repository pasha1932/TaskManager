import { afterEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.MAIL_TRANSPORT = 'resend';
  process.env.RESEND_API_KEY = 're_test_key';
  process.env.MAIL_FROM = 'TaskFlow <onboarding@resend.dev>';
});

const { sendMail } = await import('./mailer.js');

const mail = { to: 'olia@test.local', subject: 'Hi', text: 'plain', html: '<p>html</p>' };

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('sendMail via Resend', () => {
  it('POSTs the message to the Resend API with the key', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{"id":"e-1"}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await sendMail(mail);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.resend.com/emails');
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({ Authorization: 'Bearer re_test_key', 'Content-Type': 'application/json' });
    expect(JSON.parse(init.body as string)).toEqual({
      from: 'TaskFlow <onboarding@resend.dev>',
      to: ['olia@test.local'],
      subject: 'Hi',
      html: '<p>html</p>',
      text: 'plain',
    });
  });

  it('throws on a non-2xx answer so BullMQ retries the job', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{"message":"rate limited"}', { status: 429 })));

    await expect(sendMail(mail)).rejects.toThrow('Resend responded 429');
  });

  it('throws when Resend is unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')));

    await expect(sendMail(mail)).rejects.toThrow('fetch failed');
  });
});
