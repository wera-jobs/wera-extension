import type { Applicant, Profile } from './types';

/** The fewest years a question asks for ("a minimum of 7 years", "5+ years", "at least three years"), or null. */
export function yearsAsked(q: string): number | null {
  const words: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fifteen: 15 };
  const t = q.toLowerCase();
  const m = /(?:minimum of|at least|more than|over|min\.?)\s+(\d{1,2}|[a-z]+)\s*\+?\s*(?:\(\d+\)\s*)?(?:years?|yrs?)\b|\b(\d{1,2})\s*\+\s*(?:years?|yrs?)\b|\b(\d{1,2})\s*(?:or more|and above|plus)\s*(?:years?|yrs?)\b|\b(\d{1,2})\s*(?:years?|yrs?)\s*(?:or more|minimum|\+)/.exec(t);
  if (!m) return null;
  const raw = m[1] ?? m[2] ?? m[3] ?? m[4] ?? '';
  const n = /^\d+$/.test(raw) ? Number(raw) : words[raw] ?? NaN;
  return Number.isFinite(n) && n > 0 && n <= 40 ? n : null;
}

/** Years worked, from the details, else the resume's dated jobs (overlaps counted once). */
export function yearsWorked(a: Applicant | Profile, today = new Date()): number | null {
  const stated = Number.parseFloat(a.years_experience ?? '');
  if (Number.isFinite(stated) && stated >= 0) return stated;
  const jobs = (a as Profile).experience ?? [];
  const spans: [number, number][] = [];
  const month = (ym?: string) => (ym && /^\d{4}(-\d{2})?(-\d{2})?$/.test(ym) ? Number(ym.slice(0, 4)) * 12 + (ym.length >= 7 ? Number(ym.slice(5, 7)) - 1 : 0) : null);
  const now = today.getFullYear() * 12 + today.getMonth();
  for (const j of jobs) {
    const s = month(j.start);
    const e = j.current ? now : month(j.end);
    if (s != null && e != null && e >= s) spans.push([s, e]);
  }
  if (!spans.length) return null;
  spans.sort((x, y) => x[0] - y[0]);
  let total = 0;
  let [cs, ce] = spans[0]!;
  for (const [s, e] of spans.slice(1)) {
    if (s <= ce) ce = Math.max(ce, e);
    else {
      total += ce - cs;
      [cs, ce] = [s, e];
    }
  }
  total += ce - cs;
  return Math.round((total / 12) * 10) / 10;
}
