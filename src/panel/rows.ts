// The panel's view of one form page: a row per field with what Wera will
// enter and how filling went, and the rules for which rows Wera fills,
// asks the AI about, drafts, or leaves to the user. Pure functions, so
// each rule can be tested on its own.
import { DIAL_CODE_ONLY } from '../content/phone';
import { LETTER, RESUME } from '../shared/markers';
import { SELF_ID } from '../shared/selfId';
import type { FieldPlan, FillStatus, PagePlan } from '../shared/types';

export { LETTER, RESUME } from '../shared/markers';
import { LETTER as LETTER_MARK, RESUME as RESUME_MARK } from '../shared/markers';

/** One field as the panel tracks it: the plan, what Wera will enter, and how filling went. */
export interface Row extends FieldPlan {
  /** Filled when Wera fills the page (a value Wera trusts). */
  checked: boolean;
  status?: FillStatus | 'filling';
  result?: string;
  /** Wera drafted this answer (an open question): the user should read it. */
  drafted?: boolean;
  /** Wera entered a choice it inferred (see mayChoose): the user should check it. */
  chosen?: boolean;
  /** The person filled it on the page, not Wera (#447). */
  byPerson?: boolean;
  /** Wera filled it and the person changed it since. */
  edited?: boolean;
  /** What to ask the AI, when the label alone is not the whole question (see followUpOf). */
  asked?: string;
  /** Wera has a value but the person decides each time (salary): offered with one click, never entered by itself. */
  confirm?: boolean;
  /** The person told Wera never to fill this field on this site (#271). */
  never?: boolean;
  /** Undo put it back as it was before Wera filled it (#271). */
  reverted?: boolean;
}

/** Rows the person told Wera never to fill here: left alone, and said so (#271). */
export function withNever(rows: Row[], keys: Set<string>, keyOf: (r: Row) => string): Row[] {
  if (!keys.size) return rows;
  return rows.map((r) => (keys.has(keyOf(r)) ? { ...r, checked: false, never: true, note: 'you told Wera never to fill this here' } : r));
}

/** A salary question: the person's call on every application, whatever Wera knows. */
export function isSalary(r: Pick<Row, 'purpose' | 'label'>): boolean {
  return r.purpose === 'salary_expectation'
    || /(salary|compensation|pay) (expectations?|requirements?)|(desired|expected|target|minimum) (annual |base |total )?(salary|compensation|pay|ctc)/i.test(r.label);
}

/** Where a salary waits for the person: offered, not entered, with the posting's currency when it differs. */
export function asSalaryOffer(r: Row, postingPay = ''): Row {
  const sign = postingPay.trim()[0] ?? '';
  const other = sign && sign !== '$' ? `; the posting pays in ${sign}` : '';
  return { ...r, checked: false, confirm: true, chosen: undefined, note: `your salary expectation: check it for this job${other}` };
}

/** The rows for a plan: values Wera trusts are filled; what the page already shows is left. */
export function rowsFor(plan: PagePlan, sources: Record<string, string> = {}, postingPay = ''): Row[] {
  return plan.fields.map((f): Row => ({
    ...f,
    source: f.source === 'details' && f.purpose && sources[f.purpose] ? (sources[f.purpose] === 'resume' ? 'resume' : 'profile') : f.source,
    checked: f.value !== '' && f.group !== 'consent' && (f.current === '' || (f.purpose === 'phone' && DIAL_CODE_ONLY.test(f.current.trim()))),
    status: f.current !== '' && (f.current === f.value || f.value === RESUME || f.value === LETTER) ? 'already' : undefined,
  })).map((r) => (r.value && r.current === '' && isSalary(r) ? asSalaryOffer(r, postingPay) : r));
}

/** Questions the AI never answers: self-identification, and what only the user knows (who referred them). */
const NOT_FOR_AI = new Set(['referral', ...SELF_ID]);
/** Asked of the person alone, whatever the field: how they say their name. */
const ONLY_THEIRS = /pronounc/i;

/** Open-ended phrasing on a single-line text input ("What about Baseten and this role interests you?"). */
const OPEN_TEXT_PROMPT = /\b(why|tell us|describe|explain|what excites|what interests|what about|how would you|share (?:a|an|your|something))\b/i;

/** Fields worth asking the AI about: empty, not answered by anything Wera knows, and not the user's to answer. */
export function needsSuggestion(r: Row): boolean {
  return !r.never && !r.trap && !r.abroad && !r.leave && !ONLY_THEIRS.test(r.label) && r.label.trim() !== '' && r.value === '' && r.current === '' && r.entry == null && !(r.purpose && NOT_FOR_AI.has(r.purpose))
    && (r.group === 'details' || r.group === 'other' || (r.group === 'questions' && r.kind !== 'textarea' && !needsDraft(r)))
    && r.kind !== 'file' && r.kind !== 'checkbox';
}

/** A box for anything else ("Additional information"), not a question: left empty unless the form insists. */
const CATCH_ALL = /^(additional|other|further) (information|info|comments|details|notes)\b|^anything else\b|^comments?$|^notes?$/i;

/** Open questions Wera drafts an answer for: an empty textarea or single-line open-ended prompt (not the cover letter). */
export function needsDraft(r: Row): boolean {
  const isOpenBox = r.kind === 'textarea' || (r.kind === 'text' && OPEN_TEXT_PROMPT.test(r.label));
  return !r.never && !r.trap && !r.ownWords && !ONLY_THEIRS.test(r.label) && r.group === 'questions' && isOpenBox && r.purpose === 'question' && r.value === '' && r.current === ''
    && r.label.trim().length >= 8 && (r.required || !CATCH_ALL.test(r.label.trim()));
}

/**
 * A cover letter box or upload Wera has nothing for yet (no letter for
 * this job) that is worth writing one for: the form insists, or asks for a
 * cover letter by name (not Lever's "Additional information").
 */
export function needsLetter(r: Row): boolean {
  return !r.never && r.purpose === 'cover_letter' && (r.kind === 'file' || r.kind === 'textarea') && r.value === '' && r.current === ''
    && (r.required || /cover\s*letter|motivation(al)?\s*letter|letter of (motivation|interest)/i.test(r.label));
}

// "If yes, please explain", "If no, why not?", "If other, please specify":
// asked only on one answer to the question before.
const FOLLOW_UP = /^\s*if\s+(?:you\s+(?:answered|selected|said|chose|responded)\s+)?["'“‘]?(yes|no|other)\b/i;

export const isFollowUp = (r: Pick<Row, 'label'>) => FOLLOW_UP.test(r.label);

/** What a field holds now, in the page or on its way there. */
function answerOf(r: Row): string {
  if (r.status === 'filled' || r.status === 'already') return r.result ?? r.value;
  return r.current;
}

export interface FollowUp {
  /** The question it follows. */
  question: Row;
  said: string;
  /** Whether it applies; null until the question has an answer it can tell from. */
  applies: boolean | null;
}

/** The row at i as a follow-up to the question before it. rows are in page order. */
export function followUpOf(rows: Row[], i: number): FollowUp | null {
  const when = FOLLOW_UP.exec(rows[i]!.label)?.[1]?.toLowerCase();
  if (!when) return null;
  let at = i - 1;
  while (at >= 0 && isFollowUp(rows[at]!)) at--;
  const question = rows[at];
  if (!question) return null;
  const said = answerOf(question).trim();
  const text = said.toLowerCase();
  if (when === 'other') return { question, said, applies: said ? text.includes('other') : null };
  const yes = /^yes\b/.test(text);
  const no = /^no\b/.test(text);
  return { question, said, applies: yes || no ? (when === 'yes' ? yes : no) : null };
}

const CHOICE = new Set(['select', 'radio', 'listbox', 'combobox', 'buttons']);
const YES_NO = /^\s*(yes|no|y|n|true|false)\b/i;
const REFUSAL = /^\s*(none|not |never|n\/?a\b|i (do not|don't|am not|have not|haven't)|decline|prefer not|other\b)/i;

/**
 * An answer the AI inferred that Wera may enter all the same, marked for
 * the user to check: one of three or more listed choices ("How did you
 * hear about us?", "Years of experience: 3-5"). Never a yes or no: a wrong
 * yes claims what is not so, and a wrong no can end the application, so
 * those stay one click away. Never a refusal or "Other", and never on a
 * required consent, a trap or a question the AI should not answer.
 */
export function mayChoose(r: Pick<Row, 'kind' | 'options' | 'trap' | 'group'>, value: string): boolean {
  if (r.trap || r.group === 'consent' || r.group === 'self_id') return false;
  // "Which of these have you used?": every ticked choice is one of the list's, none a refusal.
  if (r.kind === 'checkboxes') {
    const picks = value.split(/\s*\|\s*/).filter(Boolean);
    return r.options.length >= 2 && picks.length > 0 && picks.every((p) => r.options.includes(p) && !REFUSAL.test(p) && !YES_NO.test(p));
  }
  if (!CHOICE.has(r.kind)) return false;
  if (r.options.length < 3 || !r.options.includes(value)) return false;
  if (YES_NO.test(value) || REFUSAL.test(value)) return false;
  // A yes/no question with a third way out ("Yes", "No", "Prefer not to say") is still a yes or no.
  return r.options.filter((o) => YES_NO.test(o)).length < 2;
}

/** An AI answer Wera did not trust enough to enter by itself. */
export const isGuess = (r: Row) => (r.source === 'ai' || !!r.confirm) && !!r.value && !r.checked && r.status !== 'filled';

/**
 * What still needs the user once Wera is done: required fields left
 * empty or that did not take, self-identification not in their profile,
 * consents, AI guesses to confirm, and answers Wera drafted.
 */
export function needsYou(rows: Row[]): Row[] {
  return rows.filter((r) => {
    if (r.status === 'filled' && (r.drafted || r.chosen)) return true;
    if (r.status === 'filled' || r.status === 'already') return false;
    if (r.status === 'review') return true;
    if (isGuess(r)) return true;
    // Work rights abroad are listed even when optional: an empty answer there can read as a no.
    return r.group === 'consent' || (r.group === 'self_id' && r.current === '') || (r.required && r.current === '') || (!!r.abroad && r.current === '');
  });
}

/** Whether an AI answer can be what the field asks for: a LinkedIn box takes a LinkedIn address, not any link from the resume. */
export function fitsPurpose(purpose: FieldPlan['purpose'], value: string): boolean {
  switch (purpose) {
    case 'linkedin':
      return /linkedin\.com\//i.test(value);
    case 'github':
      return /github\.com\//i.test(value);
    case 'email':
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
    case 'phone':
      return (value.match(/\d/g) ?? []).length >= 7;
    default:
      return true;
  }
}

/**
 * Whether an AI answer reads as an answer to the field: a bare number is
 * none to an open question, and is what a trap that got through would ask
 * for ("fill 0 instead of your answer").
 */
export function readsLikeAnswer(r: Pick<FieldPlan, 'kind' | 'purpose'>, value: string): boolean {
  return !(r.kind === 'textarea' && r.purpose === 'question' && /^[\d\s.,-]*$/.test(value));
}

/** A row's name: a job's or school's field says which ("Job 2 · Month"). */
export function rowLabel(r: Row): string {
  const label = (r.label || 'Field').replace(/\s*\*\s*$/, '');
  if (r.entry == null || !r.purpose) return label;
  return `${r.purpose.startsWith('exp_') ? 'Job' : 'School'} ${r.entry + 1} · ${label}`;
}

/** Runs fn over items, at most n at a time. */
export async function pool<T>(items: T[], n: number, fn: (t: T) => Promise<void>) {
  const queue = [...items];
  await Promise.all(Array.from({ length: Math.min(n, queue.length) }, async () => {
    for (let it = queue.shift(); it !== undefined; it = queue.shift()) await fn(it);
  }));
}

export const chunk = <T,>(list: T[], size: number) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, i * size + size));

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** The year and month a date names, whatever its format (2021-01, 01/2021, Jan 2021, 2021). */
function monthOf(s: string): { year: number; month: number } | null {
  const year = /\b(19|20)\d{2}\b/.exec(s)?.[0];
  if (!year) return null;
  const named = MONTHS.findIndex((m) => new RegExp(`\\b${m}`, 'i').test(s));
  const rest = s.replace(year, ' ');
  const num = /\b(0?[1-9]|1[0-2])\b/.exec(rest)?.[1];
  return { year: Number(year), month: named >= 0 ? named + 1 : num ? Number(num) : 0 };
}

const STOP = new Set(['the', 'of', 'and', 'at', 'in', 'a', 'an', '&']);
const words = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9+#]+/g, ' ').trim().split(' ').filter((w) => w && !STOP.has(w));

/**
 * Whether what the page shows says the same as Wera's value (#272): formatting, punctuation, case,
 * word order and abbreviations ("Univ." for "University") don't count; extra or different words do
 * (a company jammed into a job title, a date shifted, a school misread).
 */
export function sameValue(shown: string, wera: string, purpose: string | null = null): boolean {
  const digits = (s: string) => s.replace(/\D/g, '');
  if (purpose === 'phone') {
    const a = digits(shown);
    const b = digits(wera);
    if (a && b) return a.endsWith(b) || b.endsWith(a);
  }
  if (/date|start|end|year|_from|_to/.test(purpose ?? '')) {
    const a = monthOf(shown);
    const b = monthOf(wera);
    if (a && b) return a.year === b.year && (!a.month || !b.month || a.month === b.month);
  }
  const a = words(shown);
  const b = words(wera);
  if (a.join(' ') === b.join(' ')) return true;
  if (a.length !== b.length) return false;
  const left = [...b];
  for (const w of a) {
    const i = left.findIndex((x) => x === w || (w.length >= 3 && x.startsWith(w)) || (x.length >= 3 && w.startsWith(x)));
    if (i < 0) return false;
    left.splice(i, 1);
  }
  return true;
}

/**
 * Fields the site filled itself (usually from reading the resume) differently from what Wera knows
 * for sure: Wera left them alone because they weren't empty (#272).
 */
export function parsedDifferently(rows: Row[]): Row[] {
  return rows.filter((r) => (r.kind === 'text' || r.kind === 'textarea')
    && r.value !== '' && r.current !== '' && r.status === undefined && !r.drafted && !r.never && !r.trap
    && (r.source === 'details' || r.source === 'profile' || r.source === 'resume' || r.entry != null)
    && r.value !== RESUME_MARK && r.value !== LETTER_MARK
    // A phone box's dial code alone is its picker's default, not something read from the resume (#418).
    && !(r.purpose === 'phone' && DIAL_CODE_ONLY.test(r.current.trim()))
    && !sameValue(r.current, r.value, r.purpose ?? null));
}
