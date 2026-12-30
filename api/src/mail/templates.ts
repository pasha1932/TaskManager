import { config } from "../shared/config.js";

export function escapeHtml(s: string) {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

type Mail = { subject: string; text: string; html: string };

export function invitationEmail(d: {
  workspaceName: string;
  inviterName: string;
  token: string;
}): Mail {
  const url = `${config.WEB_URL}/invite/${d.token}`;
  return {
    subject: `${d.inviterName} invited you to ${d.workspaceName}`,
    text: `${d.inviterName} invited you to the workspace "${d.workspaceName}" in TaskFlow.\n\nAccept the invitation: ${url}\n\nThe link is valid for 7 days.`,
    html: `<p>${escapeHtml(d.inviterName)} invited you to the workspace <b>${escapeHtml(d.workspaceName)}</b> in TaskFlow.</p>
<p><a href="${url}">Accept the invitation</a></p>
<p>The link is valid for 7 days.</p>`,
  };
}

export function reminderEmail(d: {
  taskTitle: string;
  taskUrl: string;
  dueDate: string;
}): Mail {
  return {
    subject: `Due soon: ${d.taskTitle}`,
    text: `The task "${d.taskTitle}" is due ${d.dueDate}.\n\n${d.taskUrl}`,
    html: `<p>The task <b>${escapeHtml(d.taskTitle)}</b> is due ${escapeHtml(d.dueDate)}.</p>
<p><a href="${d.taskUrl}">Open the task</a></p>`,
  };
}
