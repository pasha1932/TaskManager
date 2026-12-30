import { describe, expect, it } from 'vitest';
import { toApiDate, toInputDate } from './dates';

describe('dates (TZ=Europe/Kyiv)', () => {
  it('empty input → null', () => {
    expect(toApiDate('')).toBe(null);
  });

  it('local winter time → UTC (Kyiv = UTC+2)', () => {
    expect(toApiDate('2026-12-31T18:00')).toBe('2026-12-31T16:00:00.000Z');
  });

  it('local summer time → UTC (Kyiv = UTC+3)', () => {
    expect(toApiDate('2026-07-01T18:00')).toBe('2026-07-01T15:00:00.000Z');
  });

  it('ISO → local input value', () => {
    expect(toInputDate('2026-12-31T16:00:00.000Z')).toBe('2026-12-31T18:00');
    expect(toInputDate(null)).toBe('');
  });

  it('round trip does not change the value', () => {
    const local = '2026-12-31T18:00';
    expect(toInputDate(toApiDate(local))).toBe(local);
  });
});
