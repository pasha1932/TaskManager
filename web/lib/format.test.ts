import { describe, expect, it } from 'vitest';
import { timeAgo } from './format';

const now = Date.parse('2026-12-29T12:00:00Z');
const ago = (ms: number) => new Date(now - ms).toISOString();

describe('timeAgo', () => {
  it('less than a minute → now', () => {
    expect(timeAgo(ago(30_000), now, 'en')).toBe('now');
  });
  it('minutes', () => {
    expect(timeAgo(ago(5 * 60_000), now, 'en')).toBe('5 minutes ago');
  });
  it('90 minutes → 1 hour (truncated)', () => {
    expect(timeAgo(ago(90 * 60_000), now, 'en')).toBe('1 hour ago');
  });
  it('one day → yesterday', () => {
    expect(timeAgo(ago(86_400_000), now, 'en')).toBe('yesterday');
  });
});
