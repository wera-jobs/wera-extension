// A start date is about the future: one that has gone by is never put
// on a form (it reads as "I start in 2025") and never kept as a detail.

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** A day that exists, or null ("2026-13-40"). */
function realDay(y: number, m: number, d: number): Date | null {
  const day = new Date(y, m - 1, d);
  return m >= 1 && m <= 12 && day.getMonth() === m - 1 && day.getDate() === d ? day : null;
}

const monthNamed = (word: string) => (word.length >= 3 ? MONTHS.indexOf(word.slice(0, 3).toLowerCase()) + 1 : 0);

/** A date or month in the value, and whether it names the day: "2026-11-01", "11/01/2026", "25/12/2026", "November 1st, 2026", "1 Nov 2026"; "2026-11", "11/2026", "November 2026". */
function readDate(value: string): { date: Date; day: boolean } | null {
  const t = value.trim();
  const full = (y: string, m: number, d: string) => {
    const date = realDay(Number(y), m, Number(d));
    return date && { date, day: true };
  };
  const month = (y: string, m: number) => {
    const date = realDay(Number(y), m, 1);
    return date && { date, day: false };
  };
  let m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?!\d)/.exec(t);
  if (m) return full(m[1]!, Number(m[2]), m[3]!);
  m = /^(\d{4})[-/](\d{1,2})$/.exec(t);
  if (m) return month(m[1]!, Number(m[2]));
  // The month first, as in the US, unless only the other order is a date ("25/12/2026").
  m = /^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/.exec(t);
  if (m) return Number(m[1]) > 12 ? full(m[3]!, Number(m[2]), m[1]!) : full(m[3]!, Number(m[1]), m[2]!);
  m = /^(\d{1,2})\/(\d{4})$/.exec(t);
  if (m) return month(m[2]!, Number(m[1]));
  m = /^([a-z]+)\.? (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})$/i.exec(t);
  if (m) return full(m[3]!, monthNamed(m[1]!), m[2]!);
  m = /^(\d{1,2})(?:st|nd|rd|th)?\.? (?:of )?([a-z]+)\.?,? (\d{4})$/i.exec(t);
  if (m) return full(m[3]!, monthNamed(m[2]!), m[1]!);
  m = /^([a-z]+)\.?,? (\d{4})$/i.exec(t);
  if (m) return month(m[2]!, monthNamed(m[1]!));
  return null;
}

/** The date in the value (a month's first day when it names only the month), or null. */
export const parseDate = (value: string): Date | null => readDate(value)?.date ?? null;

/** Whether v names a date (or month, or year) that is wholly before today; words like "Two weeks" never are. */
export function startHasPassed(v: string, today = new Date()): boolean {
  const s = v.trim();
  if (/^\d{4}$/.test(s)) return Number(s) < today.getFullYear();
  const at = readDate(s);
  if (!at) return false;
  const day = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return at.day ? at.date < day : new Date(at.date.getFullYear(), at.date.getMonth() + 1, 1) <= day; // the whole month has gone by
}
