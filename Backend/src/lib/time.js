// Nepal is UTC+5:45 all year (no daylight saving).
export const NP_OFFSET = (5 * 60 + 45) * 60 * 1000;
export const DAY = 24 * 60 * 60 * 1000;

// "2026-12-07" -> the moment that day STARTS in Nepal (as a Date), or null if it is not a real date.
export function npDayStart(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  if (utc.toISOString().slice(0, 10) !== dateStr) return null; // e.g. 2026-02-31
  return new Date(utc.getTime() - NP_OFFSET);
}

// a Date -> its calendar date in Nepal, "2026-12-07"
export const npDateString = (date) => new Date(date.getTime() + NP_OFFSET).toISOString().slice(0, 10);

// "2026-12-07" -> 0 = Mon ... 6 = Sun (the same numbering as AvailabilitySession.day)
export const npWeekday = (dateStr) => (new Date(dateStr + "T00:00:00Z").getUTCDay() + 6) % 7;