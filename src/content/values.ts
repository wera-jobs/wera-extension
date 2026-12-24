// The values Wera enters, from the user's details: one detail as it is,
// or worked out (a full name, a location with fallbacks for lists,
// whether the user worked for this company before), and shaped for the
// field that takes it (dates for a date box, digits for a number box).
import type { Applicant, FieldPurpose, Profile } from '../shared/types';
import { normalizeUrl } from '../shared/details';
import { firstChoice, OR } from '../shared/markers';
import { yearsWorked } from '../shared/years';
import { ENTRY_PURPOSES } from './entries';
import { countryName, parsePhone } from './phone';
import { veteranStatus } from '../shared/selfId';
import { CA_PROVINCES, norm, stateName, US_NAMES, US_STATES } from './places';

export { alternatives, firstChoice, OR } from '../shared/markers';

/** The choices a multi-select takes from value: " | " between them, or commas for lists (languages, skills). */
export function choicesOf(value: string, purpose: FieldPurpose | null): string[] {
  const sep = purpose === 'languages' || purpose === 'skills' ? /\s*[|,;]\s*/ : /\s*\|\s*/;
  return firstChoice(value).split(sep).filter(Boolean);
}

const LGBTQ_ORIENTATION = /gay|lesbian|bisexual|asexual|pansexual|queer/i;

/** Extra context for derived answers: the company the application is for. */
export interface ValueContext {
  company?: string;
}

/** The company's telling words, to compare employers ("Acme, Inc." is "Acme"). */
const companyKey = (s: string) => norm(s).replace(/\b(inc|llc|ltd|co|corp|corporation|company|group|technologies|labs|the)\b/g, '').replace(/\s+/g, ' ').trim();

/**
 * The value Wera would enter for a purpose, from the applicant details
 * (a job or school block's fields are planned per block). Some are
 * worked out: a full name, a location with fallbacks for lists, whether
 * the user worked for this company before (from their resume).
 */
export function valueFor(p: FieldPurpose, a: Applicant | Profile, ctx: ValueContext = {}): string {
  if (ENTRY_PURPOSES.has(p)) return '';
  switch (p) {
    case 'skills':
      return ((a as Profile).skills ?? []).slice(0, 25).join(', ');
    case 'phone_type':
      return a.phone ? 'Mobile' : '';
    case 'phone_code': {
      if (!a.phone) return '';
      const parsed = parsePhone(a.phone, a.country ?? '');
      if (parsed) {
        const name = countryName(parsed.region) || a.country || 'United States';
        // Keep country name paired with calling code for non-US +1 (e.g. Canada +1) so it never falls back to US.
        return parsed.region && parsed.region !== 'US' && parsed.calling === '1'
          ? `${name} +${parsed.calling}`
          : [...new Set([name, `+${parsed.calling}`].filter(Boolean))].join(OR);
      }
      return a.country || 'United States';
    }
    case 'linkedin':
    case 'github':
    case 'twitter':
    case 'portfolio':
      return normalizeUrl(a[p] ?? '', p);
    case 'other_link':
      return normalizeUrl(a.other_link ?? '', p);
    case 'years_experience': {
      if (a.years_experience?.trim()) return a.years_experience.trim();
      const worked = yearsWorked(a);
      return worked != null ? String(Math.round(worked)) : '';
    }
    case 'full_name':
      return [a.first_name, a.last_name].filter(Boolean).join(' ');
    case 'preferred_name':
      return a.preferred_name || a.first_name;
    case 'location': {
      // A place box takes "Dallas, TX"; a list may only have the state, or the country.
      const place = [a.city, a.state, a.country && !US_NAMES.includes(norm(a.country)) ? a.country : ''].filter(Boolean).join(', ');
      const state = a.state ? stateName(a.state) : '';
      return [...new Set([place, state, a.country].filter(Boolean))].join(OR);
    }
    case 'previously_employed': {
      const here = ctx.company ? companyKey(ctx.company) : '';
      const jobs = (a as Profile).experience;
      if (!here || !jobs) return '';
      return jobs.some((x) => companyKey(x.company) === here) ? 'yes' : 'no';
    }
    case 'lgbtq': {
      const o = a.sexual_orientation ?? '';
      const t = a.transgender ?? '';
      if (o === 'decline' || t === 'decline') return 'decline';
      if (LGBTQ_ORIENTATION.test(o) || t === 'yes') return 'yes';
      return o && t !== 'yes' ? 'no' : '';
    }
    case 'race':
      // One list for race and ethnicity (Lever, Workday): "Hispanic or Latino" is the answer for a Hispanic user.
      return a.hispanic === 'yes' && a.race !== 'decline' ? ['Hispanic or Latino', a.race].filter(Boolean).join(OR) : a.race;
    case 'referral':
      return '';
    case 'veteran':
      return veteranStatus(a.veteran ?? '');
    case 'authorized_no_sponsorship':
      if (!a.authorized_to_work || !a.needs_sponsorship) return '';
      return a.authorized_to_work === 'yes' && a.needs_sponsorship === 'no' ? 'yes' : 'no';
    case 'today': {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }
    case 'resume':
    case 'cover_letter':
    case 'question':
    case 'consent':
      return '';
    default: {
      const direct = a[p as keyof Applicant] ?? '';
      if (direct) return direct;
      // Fall back to structured resume entries when flat applicant fields are blank.
      const prof = a as Profile;
      const edu = prof.education?.[0];
      const exp = prof.experience?.[0];
      if (p === 'school' && edu?.school) return edu.school;
      if (p === 'degree' && edu?.degree) return edu.degree;
      if (p === 'major' && edu?.major) return edu.major;
      if (p === 'gpa' && edu?.gpa) return edu.gpa;
      if (p === 'graduation_year' && edu?.end) return /\b(19|20)\d{2}\b/.exec(edu.end)?.[0] ?? edu.end;
      if (p === 'current_title' && exp?.title) return exp.title;
      if (p === 'current_company' && exp?.company) return exp.company;
      return '';
    }
  }
}

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

/** A date in the value ("2026-11-01", "2026-11", "11/01/2026", "11/2026", "November 1, 2026", "November 2026"), or null. */
export function parseDate(value: string): Date | null {
  const t = value.trim();
  let m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(t);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  m = /^(\d{4})[-/](\d{1,2})$/.exec(t);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, 1);
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t);
  if (m) return new Date(Number(m[3]), Number(m[1]) - 1, Number(m[2]));
  m = /^(\d{1,2})\/(\d{4})$/.exec(t);
  if (m) return new Date(Number(m[2]), Number(m[1]) - 1, 1);
  m = /^([a-z]+)\.? (\d{1,2}),? (\d{4})$/i.exec(t);
  const mon1 = m?.[1]?.toLowerCase().slice(0, 3) ?? '';
  let month = mon1 ? MONTHS.findIndex((x) => x.startsWith(mon1)) : -1;
  if (m && month >= 0) return new Date(Number(m[3]), month, Number(m[2]));
  m = /^([a-z]+)\.? (\d{4})$/i.exec(t);
  const mon2 = m?.[1]?.toLowerCase().slice(0, 3) ?? '';
  month = mon2 ? MONTHS.findIndex((x) => x.startsWith(mon2)) : -1;
  if (m && month >= 0) return new Date(Number(m[2]), month, 1);
  return null;
}

const pad = (n: number) => String(n).padStart(2, '0');

function stateAbbr(value: string): string {
  const t = value.trim();
  const up = t.toUpperCase();
  if (t.length === 2 && (US_STATES[up] || CA_PROVINCES[up])) return up;
  const n = norm(t);
  for (const [abbr, name] of [...Object.entries(US_STATES), ...Object.entries(CA_PROVINCES)]) {
    if (norm(name) === n) return abbr;
  }
  return t;
}

const DATE_SHAPE = /\b(mm|dd|yyyy|yy)([-/.])(mm|dd|yyyy|yy)(?:\2(mm|dd|yyyy|yy))?\b/i;
type DatePart = 'mm' | 'dd' | 'yyyy' | 'yy';

/** The date order a box asks for, from its placeholder, then its label: "MM/DD/YY" is mm, dd, yy with "/". */
function dateShape(el: HTMLInputElement | HTMLTextAreaElement): { parts: DatePart[]; sep: string } | null {
  const texts = [el.getAttribute('placeholder'), el.getAttribute('aria-label'), ...[...(el.labels ?? [])].map((l) => l.textContent), el.getAttribute('title')];
  for (const text of texts) {
    const m = text ? DATE_SHAPE.exec(text) : null;
    if (!m) continue;
    const parts = [m[1], m[3], m[4]].filter(Boolean).map((p) => p!.toLowerCase() as DatePart);
    if (parts.some((p) => p === 'mm') && parts.some((p) => p.startsWith('yy'))) return { parts, sep: m[2]! };
  }
  return null;
}

/** Whether a text box takes a date typed in the order it shows ("MM/DD/YYYY"). */
export const takesDate = (el: HTMLInputElement | HTMLTextAreaElement): boolean => el instanceof HTMLInputElement && el.type === 'text' && !!dateShape(el);

/**
 * The value in the shape the field takes: ISO dates for date inputs, the
 * placeholder's order for "MM/DD/YYYY" boxes, digits for number inputs
 * ("$120k" becomes 120000). Null when it cannot be entered there.
 */
export function formatFor(el: HTMLInputElement | HTMLTextAreaElement, value: string, purpose: FieldPurpose | null): string | null {
  const type = el instanceof HTMLInputElement ? el.type : 'textarea';
  const inputMode = (el.getAttribute('inputmode') ?? '').toLowerCase();
  const numericOnly = type === 'number' || type === 'range' || inputMode === 'numeric' || inputMode === 'decimal' || (el instanceof HTMLInputElement && /^\[0-9\]\*$/.test(el.getAttribute('pattern') ?? ''));
  // A job's or school's dates were shaped for this box when planned, except GPA boxes that need a plain decimal.
  const plainGpa = (purpose === 'edu_gpa' || purpose === 'gpa') && (numericOnly || (el instanceof HTMLInputElement && el.maxLength > 0 && el.maxLength <= 5));
  if (purpose && ENTRY_PURPOSES.has(purpose) && !plainGpa) return value;
  if (plainGpa && /\//.test(value)) {
    const first = value.split('/')[0]?.trim();
    if (first && /^\d+(?:\.\d+)?$/.test(first)) return first;
  }
  if (purpose === 'postal_code' && /^\d{5}-\d{4}$/.test(value.trim()) && (type === 'number' || (el instanceof HTMLInputElement && el.maxLength === 5))) {
    return value.trim().slice(0, 5);
  }
  if (type === 'date' || type === 'month') {
    const d = parseDate(value);
    if (!d) return null;
    return type === 'month' ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}` : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }
  if (purpose === 'start_date' || purpose === 'graduation_year' || purpose === 'today' || /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    // The order the box shows (placeholder "MM/DD/YYYY") or its label asks ("Today's Date (MM/DD/YY Format)", #408),
    // number-only boxes too (#444).
    const shape = dateShape(el);
    const d = shape ? parseDate(value) : null;
    if (shape && d) {
      const part = { mm: pad(d.getMonth() + 1), dd: pad(d.getDate()), yyyy: String(d.getFullYear()), yy: String(d.getFullYear()).slice(-2) };
      return shape.parts.map((p) => part[p]).join(shape.sep);
    }
  }
  if (numericOnly && purpose !== 'phone' && purpose !== 'postal_code') {
    const m = /(\d[\d,]*(?:\.\d+)?)\s*(k)?/i.exec(value);
    if (!m) return null;
    const n = Number(m[1]!.replace(/,/g, '')) * (m[2] ? 1000 : 1);
    return Number.isFinite(n) ? String(n) : null;
  }
  if (purpose === 'twitter') {
    const ph = (el.getAttribute('placeholder') ?? '').toLowerCase();
    const idName = `${el.id} ${el.getAttribute('name') ?? ''} ${el.getAttribute('aria-label') ?? ''}`.toLowerCase();
    const host = (el.ownerDocument?.location?.hostname ?? '').toLowerCase();
    const wantsHandle = /identifier|handle|username/.test(`${ph} ${idName}`) || ph.startsWith('@') || /twitter-input/.test(idName) || /(^|\.)smartrecruiters\.com$/.test(host);
    if (wantsHandle) {
      const m = /(?:(?:https?:\/\/)?(?:www\.)?(?:x\.com|twitter\.com)\/|@)([a-z0-9_]{1,30})/i.exec(value);
      return m?.[1] ?? value.replace(/^@/, '').trim();
    }
  }
  if (type === 'url') {
    const u = normalizeUrl(value, purpose);
    return u || null;
  }
  if (purpose === 'state' && el instanceof HTMLInputElement && el.maxLength === 2) {
    return stateAbbr(value);
  }
  return value;
}
