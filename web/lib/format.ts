// один екземпляр на модуль: створювати Intl.DateTimeFormat на кожен рядок дорого
const dueFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });   // undefined = мова браузера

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
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });   // 'auto': «yesterday», а не «1 day ago»
  const diff = (new Date(iso).getTime() - now) / 1000;                 // у минулому — від'ємне
  for (const [unit, seconds] of UNITS) {
    if (Math.abs(diff) >= seconds) return rtf.format(Math.trunc(diff / seconds), unit);   // 90 хв → «1 hour ago», не «2»
  }
  return rtf.format(0, 'second');
}

