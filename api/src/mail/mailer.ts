import nodemailer from 'nodemailer';
import { config } from '../shared/config.js';

const smtp = nodemailer.createTransport({
  host: config.SMTP_HOST,
  port: config.SMTP_PORT,
  secure: false,
});

export type Mail = { to: string; subject: string; text: string; html: string };

async function sendViaResend(m: Mail) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from: config.MAIL_FROM, to: [m.to], subject: m.subject, html: m.html, text: m.text }),
  });
  if (!res.ok) {
    throw new Error(`Resend responded ${res.status}: ${await res.text()}`);
  }
}

export async function sendMail(m: Mail) {
  if (config.MAIL_TRANSPORT === 'resend') return sendViaResend(m);
  await smtp.sendMail({ from: config.MAIL_FROM, ...m });
}
