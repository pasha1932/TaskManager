const dueFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function formatDue(iso: string) {
  return dueFormat.format(new Date(iso));
}

export function isOverdue(task: { dueDate: string | null; status: string }) {
  return task.dueDate !== null && new Date(task.dueDate) < new Date() && task.status !== 'DONE';
}

export function initials(name: string) {
  return name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();
}

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['day', 86_400],
  ['hour', 3600],
  ['minute', 60],
];

export function timeAgo(iso: string, now = Date.now(), locale?: string) {
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  const diff = (new Date(iso).getTime() - now) / 1000;
  for (const [unit, seconds] of UNITS) {
    if (Math.abs(diff) >= seconds) return rtf.format(Math.trunc(diff / seconds), unit);
  }
  return rtf.format(0, 'second');
}

