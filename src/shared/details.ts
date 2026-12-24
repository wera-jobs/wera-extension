// Details Wera learns from a form the user moved on from: what the form
// asked that the user's application details lacked, as the user entered
// it. Yes/no questions are kept as "yes" or "no". Nothing already in the
// details is replaced, and self-identification is never learned (#303).
import { countriesIn, jobCountry, sameCountry } from '../content/places';
import { SELF_ID, selfIdValue } from './selfId';
import type { Applicant, ApplicantKey, FieldPurpose } from './types';

/** Yes/no details: kept as "yes" or "no", whatever words the form used. */
const YES_NO = new Set<FieldPurpose>(['authorized_to_work', 'needs_sponsorship', 'willing_to_relocate', 'willing_to_travel', 'over_18']);

/**
 * Purposes that are not one detail each (a full name, a location), that
 * belong to one application (a start date, today's date), or that are
 * not details at all.
 */
const NOT_DETAILS = new Set<FieldPurpose>(['start_date', 'today', 'full_name', 'authorized_no_sponsorship', 'location', 'resume', 'cover_letter',
  'question', 'consent', 'phone_type', 'phone_code', 'skills']);

/** Whether a purpose can be an application detail (open answers, files and consents never are). */
export const detailPurpose = (purpose: FieldPurpose | null): purpose is FieldPurpose => !!purpose && !NOT_DETAILS.has(purpose);

/** Whether a field's purpose is one application detail Wera keeps. */
function isDetail(purpose: FieldPurpose | null, applicant: Applicant): purpose is ApplicantKey {
  return detailPurpose(purpose) && purpose in applicant;
}

const URL_PURPOSES = new Set<FieldPurpose>(['linkedin', 'github', 'twitter', 'portfolio', 'other_link']);

/**
 * Canonicalizes profile URLs so strict ATS regexes accept them and wrong-domain
 * URLs are never filled into LinkedIn/GitHub fields:
 * - linkedin -> https://www.linkedin.com/in/<slug>
 * - github   -> https://github.com/<user>
 * - twitter  -> https://x.com/<handle>
 * - portfolio / other URL -> prepends https:// when missing
 */
export function normalizeUrl(raw: string, purpose: FieldPurpose | null): string {
  const t = raw.trim();
  if (!t) return '';
  if (purpose === 'linkedin') {
    if (/^https?:\/\//i.test(t) && !/^https?:\/\/([a-z0-9-]+\.)?linkedin\.com\b/i.test(t)) return '';
    const m = /(?:(?:https?:\/\/)?(?:[a-z0-9-]+\.)?linkedin\.com\/)?(?:in|pub)\/([^/?#\s]+)/i.exec(t);
    if (m?.[1]) return `https://www.linkedin.com/in/${m[1].replace(/\/+$/, '')}`;
    if (/^[a-z0-9][a-z0-9-]{1,98}$/i.test(t) && !t.includes('.')) return `https://www.linkedin.com/in/${t}`;
    if (/^https?:\/\/([a-z0-9-]+\.)?linkedin\.com\//i.test(t)) {
      return t.replace(/^http:\/\//i, 'https://').replace(/^https:\/\/linkedin\.com\b/i, 'https://www.linkedin.com').split(/[?#]/)[0]!.replace(/\/+$/, '');
    }
    return '';
  }
  if (purpose === 'github') {
    if (/^https?:\/\//i.test(t) && !/^https?:\/\/(www\.)?github\.com\b/i.test(t)) return '';
    const m = /(?:(?:https?:\/\/)?(?:www\.)?github\.com\/)([^/?#\s]+)/i.exec(t);
    if (m?.[1]) return `https://github.com/${m[1]}`;
    if (/^[a-z0-9][a-z0-9-]{0,38}$/i.test(t) && !t.includes('.')) return `https://github.com/${t}`;
    return '';
  }
  if (purpose === 'twitter') {
    if (/^https?:\/\//i.test(t) && !/^https?:\/\/(www\.)?(twitter\.com|x\.com)\b/i.test(t)) return '';
    const m = /(?:(?:https?:\/\/)?(?:www\.)?(?:twitter\.com|x\.com)\/|@)([a-z0-9_]{1,30})/i.exec(t);
    if (m?.[1]) return `https://x.com/${m[1]}`;
    if (/^[a-z0-9_]{1,30}$/i.test(t)) return `https://x.com/${t}`;
    return '';
  }
  if (/^https?:\/\//i.test(t)) return t;
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/.*)?$/i.test(t)) return `https://${t}`;
  return t;
}

/** Normalizes a form value for one application detail; null when the purpose is not a stored detail or the value doesn't fit. */
export function normalizeDetailValue(purpose: FieldPurpose | null, applicant: Applicant, value: string): { key: ApplicantKey; value: string } | null {
  if (!isDetail(purpose, applicant)) return null;
  let v = value.trim();
  if (SELF_ID.has(purpose)) v = selfIdValue(purpose, v);
  else if (YES_NO.has(purpose)) v = /^yes\b/i.test(v) ? 'yes' : /^no\b/i.test(v) ? 'no' : '';
  else if (URL_PURPOSES.has(purpose)) v = normalizeUrl(v, purpose);
  if (!v || v.length > 300) return null;
  return { key: purpose, value: v };
}

/** Details that hold for one country: the person's own. */
export const WORK_RIGHTS = new Set<FieldPurpose>(['authorized_to_work', 'needs_sponsorship']);

/**
 * Whether an answer about work rights is about the person's own country,
 * so it can be kept as their detail: "authorized to work in Canada?" says
 * nothing about the US (#442). Without a saved country, only the US counts.
 */
export function ownWorkRights(question: string, country: string, jobLocation = ''): boolean {
  if (/\b(EU|EEA|European (Union|Economic Area)|Europe|Schengen)\b/i.test(question)) return false;
  const named = countriesIn(question);
  if (named.length > 1) return false;
  // "The country this job is in" is the job's: known only from its place.
  const there = named[0] || jobCountry(jobLocation);
  if (!there) return !/\bcountr(y|ies)\b/i.test(question);
  return sameCountry(there, country.trim() || 'United States');
}

/** A correction the person made to a detail Wera filled, when it differs from their saved details. */
export function detailCorrection(applicant: Applicant, purpose: FieldPurpose | null, value: string, question = '', jobLocation = ''): { key: ApplicantKey; from: string; to: string } | null {
  const norm = normalizeDetailValue(purpose, applicant, value);
  if (!norm) return null;
  if (WORK_RIGHTS.has(norm.key) && !ownWorkRights(question, applicant.country ?? '', jobLocation)) return null;
  const from = (applicant[norm.key] ?? '').trim();
  if (from.toLowerCase() === norm.value.toLowerCase()) return null;
  return { key: norm.key, from, to: norm.value };
}

/** The details worth saving from what a form held: only blanks, each as Wera stores it. */
export function learnedDetails(applicant: Applicant, entries: { purpose: FieldPurpose | null; value: string; question?: string }[], jobLocation = ''): Partial<Applicant> {
  const out: Partial<Record<ApplicantKey, string>> = {};
  for (const { purpose, value, question } of entries.slice(0, 120)) {
    // Self-identification is the person's to set, and some answer it
    // differently per employer: it is never copied from a form (#303).
    if (purpose && SELF_ID.has(purpose)) continue;
    if (purpose && WORK_RIGHTS.has(purpose) && !ownWorkRights(question ?? '', applicant.country ?? '', jobLocation)) continue;
    const norm = normalizeDetailValue(purpose, applicant, value);
    if (!norm || (applicant[norm.key] ?? '').trim() || out[norm.key]) continue;
    out[norm.key] = norm.value;
  }
  return out;
}
