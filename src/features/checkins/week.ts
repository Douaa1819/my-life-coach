const DAY_MS = 86_400_000;

const weekdayNames = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

function parse(isoDate: string) {
  return Date.UTC(
    Number(isoDate.slice(0, 4)),
    Number(isoDate.slice(5, 7)) - 1,
    Number(isoDate.slice(8, 10)),
  );
}

/** Calendar arithmetic on a YYYY-MM-DD date. No time zones are involved, so it never drifts. */
export function addDays(isoDate: string, days: number): string {
  return new Date(parse(isoDate) + days * DAY_MS).toISOString().slice(0, 10);
}

export function weekdayName(isoDate: string): (typeof weekdayNames)[number] {
  return weekdayNames[new Date(parse(isoDate)).getUTCDay()] as (typeof weekdayNames)[number];
}

/** The last seven calendar days ending on `today`, oldest first. */
export function lastSevenDays(today: string): { date: string; name: string }[] {
  return Array.from({ length: 7 }, (_, index) => {
    const date = addDays(today, index - 6);
    return { date, name: weekdayName(date) };
  });
}
