import { addDays, lastSevenDays, weekdayName } from '../week';

describe('addDays', () => {
  test('moves across month and year ends', () => {
    expect(addDays('2026-11-28', 3)).toBe('2026-12-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
  });

  test('handles leap years', () => {
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01');
  });

  test('zero is the same day', () => {
    expect(addDays('2026-11-28', 0)).toBe('2026-11-28');
  });
});

describe('weekdayName', () => {
  test('names the calendar day', () => {
    expect(weekdayName('2026-11-28')).toBe('Saturday');
    expect(weekdayName('2026-11-29')).toBe('Sunday');
    expect(weekdayName('2026-11-30')).toBe('Monday');
  });
});

describe('lastSevenDays', () => {
  test('ends today, runs oldest first and covers seven different days', () => {
    const days = lastSevenDays('2026-11-28');
    expect(days).toHaveLength(7);
    expect(days[0]).toEqual({ date: '2026-11-22', name: 'Sunday' });
    expect(days[6]).toEqual({ date: '2026-11-28', name: 'Saturday' });
    expect(new Set(days.map((day) => day.date)).size).toBe(7);
  });
});
