// Repeating sections of an application: "Work Experience" and
// "Education", one block of fields per job or school (Workday, iCIMS,
// Greenhouse's education, SuccessFactors...). Works out which section a
// field is in, what it asks within its block, which block it is (the
// first job, the second...), and the value from the resume's jobs and
// schools, shaped the way the field takes it.
import type { EntryPurpose, FieldPurpose, Profile } from '../shared/types';
import { OR } from '../shared/markers';
import { deepQueryAll, parentOf, slottedText, type Field } from './fields';
import { parseDate } from './values';

export type Section = 'experience' | 'education';
/** Any block a field may sit in: a job, a school, or a reference / emergency contact (whose details are never the applicant's). */
export type Block = Section | 'reference';

const EXP_ATTR = /work.?experience|workhistory|employment|experience|jobhistory|previous.?employ/i;
const EDU_ATTR = /education|school|academic/i;
const REF_ATTR = /reference|referee|emergency.?contact/i;
const REF_HEAD = /^(professional |personal )?references?\b|^referees?\b|^emergency contact/i;
const EXP_HEAD = /^(my )?(work|professional|employment|job|relevant)? ?(experience|history|employment)s?\b|^employment|^work history|^previous employ|^employer/i;
// "Employment Questions", "Employment Eligibility": the employer's own questions, not a job the person held.
const NOT_A_SECTION = /question|eligib|authori[sz]|verification|preference|desired|disclos|\bequal\b|\bstatus\b|\btype\b|agreement|\bterms\b/i;
const EDU_HEAD = /^(my )?education|^schools?\b|^academic|^degrees?\b|^educational background/i;
const HEADINGS = 'h1, h2, h3, h4, h5, h6, legend, [role="heading"]';

function headingText(el: Element): string {
  return (el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
}

/** The section a field sits in, from its own or its blocks' ids/tags (Workday's "workExperience-3", Greenhouse's "educations[0]", SmartRecruiters' "<oc-experience>" across shadow DOM) or the nearest heading above it. */
export function sectionOf(el: HTMLElement): Block | null {
  let n: Element | null = el;
  for (let depth = 0; n && depth < 24; depth++, n = parentOf(n)) {
    const attrs = `${n.localName} ${n.id} ${n.getAttribute('data-automation-id') ?? ''} ${n.getAttribute('data-section') ?? ''} ${n.getAttribute('data-test') ?? ''} ${n.getAttribute('data-testid') ?? ''} ${n.getAttribute('data-qa') ?? ''} ${n.getAttribute('formcontrolname') ?? ''} ${n.getAttribute('name') ?? ''}`;
    if (REF_ATTR.test(attrs)) return 'reference';
    if (EDU_ATTR.test(attrs)) return 'education';
    if (EXP_ATTR.test(attrs) && !/years/i.test(attrs)) return 'experience';
    // The nearest heading decides: one that opens this block, or one just before it.
    // Field-level legends ("From", "To", "Start Date") are not section headings: keep walking up.
    const own = n.querySelector(':scope > ' + HEADINGS.split(', ').join(', :scope > '));
    const h = own ?? siblingsBefore(n)[0];
    if (h) {
      const t = headingText(h);
      if (REF_HEAD.test(t)) return 'reference';
      if (NOT_A_SECTION.test(t)) return null;
      if (EDU_HEAD.test(t)) return 'education';
      if (EXP_HEAD.test(t)) return 'experience';
      if (h.tagName !== 'LEGEND') return null;
    }
    if (n.tagName === 'FORM' || n.tagName === 'BODY') break;
  }
  return null;
}

/** Headings right before el at its level (up to three siblings back). */
function siblingsBefore(el: Element): Element[] {
  const out: Element[] = [];
  let s = el.previousElementSibling;
  for (let i = 0; s && i < 3; i++, s = s.previousElementSibling) {
    if (s.matches(HEADINGS)) out.push(s);
    else {
      const inner = s.querySelector(HEADINGS);
      if (inner && s.querySelectorAll('input, select, textarea').length === 0) out.push(inner);
      if (s.querySelector('input, select, textarea')) break; // another field block: stop
    }
  }
  return out;
}

/** Which part of a date a box takes when it takes only one ("MM", "Year"). */
export function datePart(f: Field): 'month' | 'year' | null {
  const el = f.el;
  const auto = el.getAttribute('data-automation-id') ?? '';
  if (/dateSectionMonth/i.test(auto)) return 'month';
  if (/dateSectionYear/i.test(auto)) return 'year';
  const own = `${el.getAttribute('aria-label') ?? ''} ${el.getAttribute('placeholder') ?? ''} ${auto} ${f.hints} ${f.label}`.toLowerCase();
  if (/month/.test(own) || /^\s*mm\s*$/i.test(el.getAttribute('placeholder') ?? '')) return 'month';
  if (/\byear\b|dateSectionYear/i.test(own) || /^\s*yyyy\s*$/i.test(el.getAttribute('placeholder') ?? '')) return /mm|month/.test(own) ? null : 'year';
  return null;
}

const DATE_LABEL = /\b(date|from|to|start|end|began|until|month|year|mm|yyyy|graduat|attended|completion|completed)\b/i;
const END = /\b(to|end|until|left|graduat\w*|completion|completed|finish)\b/i;
const START = /\b(from|start|began|beginning|started)\b/i;

// A question in full ("Are you authorized to work in the US for any company?") names a company or a
// title without asking for one. Those a block does ask: "What was your title?", "Do you still work here?".
const FULL_QUESTION = /^(are|is|do|does|did|have|has|had|will|would|can|could|may|should|how|why|if|please (describe|explain))\b/i;
const BLOCK_QUESTION = /\b(still|currently|presently) (work|employed|there|here)|\bwork(ing)? (here|there)\b|\bcurrent (job|role|position|employer)\b|\b(did you (do|leave|start|graduate|receive|earn|complete|study|major|attend)|you graduated?)\b|describe (your|the) (role|duties|responsibilit|work|job|position|achievement|accomplish)/i;

/** What a field in a job or school block asks; null when it is not one of a block's usual fields. */
export function entryPurpose(f: Field, section: Section): EntryPurpose | null {
  if (FULL_QUESTION.test(f.label.trim()) && f.label.trim().split(/\s+/).length >= 6 && !BLOCK_QUESTION.test(f.label)) return null;
  // "What is your highest level of completed education?" is asked once, about the person, not of each school.
  if (/\bhighest\b.{0,40}\beducation\b/i.test(f.label)) return null;
  const text = `${f.label} ${f.hints}`.toLowerCase();
  const isDate = f.inputType === 'date' || f.inputType === 'month' || DATE_LABEL.test(text) || datePart(f) != null;
  if (section === 'experience') {
    if (f.kind === 'checkbox') return /current|present|i work here|still work|currently/.test(text) ? 'exp_current' : null;
    if (/\b(job |position |role )?title\b|\bposition\b|\brole\b(?! description)/.test(text) && !/description|responsib/.test(text)) return 'exp_title';
    if (/company|employer|organi[sz]ation|business name/.test(text)) return 'exp_company';
    if (/description|responsibilit|duties|summary|accomplish|what did you do/.test(text) || f.kind === 'textarea') return 'exp_description';
    if (isDate) return END.test(text) && !START.test(text) ? 'exp_end' : 'exp_start';
    if (/location|city|where/.test(text)) return 'exp_location';
    return null;
  }
  if (/school|university|college|institution/.test(text)) return 'edu_school';
  if (/field of study|major|discipline|concentration|area of study|program|specialization/.test(text)) return 'edu_major';
  if (/\bdegree\b|qualification|level of education|diploma/.test(text)) return 'edu_degree';
  if (/\bgpa\b|grade point|overall result|grade\b/.test(text)) return 'edu_gpa';
  if (isDate) return END.test(text) && !START.test(text) ? 'edu_end' : 'edu_start';
  return null;
}

export const ENTRY_PURPOSES = new Set<FieldPurpose>(['exp_title', 'exp_company', 'exp_location', 'exp_start', 'exp_end', 'exp_current', 'exp_description', 'edu_school', 'edu_degree', 'edu_major', 'edu_start', 'edu_end', 'edu_gpa']);

export interface Placed {
  purpose: EntryPurpose;
  /** 0 for the first job (or school) block on the page. */
  entry: number;
}

/**
 * Numbers the blocks: a field that asks again what its block already
 * asked (a second "Job title") starts the next block. A start date seen
 * twice in a block without an end date between is that block's end
 * (forms that label both "Month" and "Year").
 */
export function placeEntries(fields: { id: string; purpose: FieldPurpose | null; part: 'month' | 'year' | null }[]): Map<string, Placed> {
  const out = new Map<string, Placed>();
  const state: Record<Section, { entry: number; seen: Set<string> }> = { experience: { entry: -1, seen: new Set() }, education: { entry: -1, seen: new Set() } };
  for (const f of fields) {
    if (!f.purpose || !ENTRY_PURPOSES.has(f.purpose)) continue;
    const section: Section = f.purpose.startsWith('exp_') ? 'experience' : 'education';
    const st = state[section];
    let purpose = f.purpose as EntryPurpose;
    const key = (p: string) => `${p}:${f.part ?? ''}`;
    if (st.entry < 0) st.entry = 0;
    if ((purpose === 'exp_start' || purpose === 'edu_start') && st.seen.has(key(purpose))) {
      const end = (section === 'experience' ? 'exp_end' : 'edu_end') as EntryPurpose;
      if (!st.seen.has(key(end))) purpose = end;
    }
    if (st.seen.has(key(purpose))) {
      st.entry++;
      st.seen = new Set();
    }
    st.seen.add(key(purpose));
    out.set(f.id, { purpose, entry: st.entry });
  }
  return out;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const pad = (n: number) => String(n).padStart(2, '0');

/**
 * A resume date ("2022-01" or "2022") shaped for the field: the month or
 * year alone for split boxes, ISO for date inputs, the placeholder's
 * order for typed ones ("MM/YYYY", "MM/DD/YYYY"), else "MM/YYYY".
 */
export function shapeDate(f: Field, ym: string | undefined): string {
  if (!ym) return '';
  let year: string;
  let month: number;
  if (/^\d{4}(-\d{2})?(-\d{2})?$/.test(ym)) {
    year = ym.slice(0, 4);
    month = ym.length >= 7 ? Number(ym.slice(5, 7)) : 0;
  } else {
    const parsed = parseDate(ym);
    if (!parsed) return '';
    year = String(parsed.getFullYear());
    month = parsed.getMonth() + 1;
  }
  const part = datePart(f);
  if (part === 'year') return year;
  if (part === 'month') {
    if (!month) return '';
    return f.kind === 'select' || f.kind === 'listbox' || f.kind === 'combobox' ? MONTHS[month - 1]! : pad(month);
  }
  if (f.kind === 'select' || f.kind === 'listbox' || f.kind === 'combobox') {
    // If a dropdown's non-placeholder options are all 4-digit years, return just the year.
    const realOpts = f.options.map((o) => o.label.trim()).filter((l) => l && !/^(select|choose|--)/i.test(l));
    if (realOpts.length >= 3 && realOpts.every((l) => /^\d{4}$/.test(l))) return year;
    return month ? `${MONTHS[month - 1]} ${year}` : year;
  }
  const el = f.el as HTMLInputElement;
  if (el.type === 'month') return `${year}-${pad(month || 1)}`;
  if (el.type === 'date') return `${year}-${pad(month || 1)}-01`;
  const hint = `${el.getAttribute('placeholder') ?? ''} ${f.label}`.toLowerCase();
  if (/^\s*yyyy\s*$/.test((el.getAttribute('placeholder') ?? '').toLowerCase())) return year;
  const sep = /yyyy-mm|mm-dd-yyyy|dd-mm-yyyy|mm-yyyy/.test(hint) ? '-' : /yyyy\.mm|mm\.dd\.yyyy|dd\.mm\.yyyy/.test(hint) ? '.' : '/';
  if (/yyyy[-/.]mm[-/.]dd/.test(hint)) return `${year}${sep}${pad(month || 1)}${sep}01`;
  if (/yyyy[-/.]mm/.test(hint)) return `${year}${sep === '/' ? '-' : sep}${pad(month || 1)}`;
  if (/mm[-/.]dd[-/.]yyyy/.test(hint)) return `${pad(month || 1)}${sep}01${sep}${year}`;
  if (/dd[-/.]mm[-/.]yyyy/.test(hint)) return `01${sep}${pad(month || 1)}${sep}${year}`;
  if (/month/.test(hint) || /[a-z]{3} yyyy/.test(hint)) return month ? `${MONTHS[month - 1]} ${year}` : year;
  return month ? `${pad(month)}/${year}` : year;
}

const LEVEL_WORDS: Record<string, string> = {
  high_school: 'High School', associate: "Associate's Degree", bachelor: "Bachelor's Degree", master: "Master's Degree", doctorate: 'Doctorate',
};

/** The value for one field of a job or school block, from the profile; '' when the resume does not say. */
export function entryValue(f: Field, placed: Placed, p: Profile): string {
  if (placed.purpose.startsWith('exp_')) {
    const x = p.experience?.[placed.entry];
    if (!x) return '';
    switch (placed.purpose) {
      case 'exp_title': return x.title;
      case 'exp_company': return x.company;
      case 'exp_location': return x.location ?? '';
      case 'exp_start': return shapeDate(f, x.start);
      case 'exp_end':
        if (x.current) {
          const hasPresent = (f.kind === 'select' || f.kind === 'listbox' || f.kind === 'combobox') && f.options.some((o) => /\b(present|current)\b/i.test(o.label));
          return hasPresent ? `Present${OR}Current` : '';
        }
        return shapeDate(f, x.end);
      case 'exp_current': return x.current ? 'yes' : '';
      case 'exp_description': return x.description ?? '';
      default: return '';
    }
  }
  const e = p.education?.[placed.entry];
  if (!e) return '';
  switch (placed.purpose) {
    case 'edu_school': return e.school;
    case 'edu_degree':
      // A text box takes the degree as written; a dropdown that too, else the level.
      return f.kind === 'text' || f.kind === 'textarea' ? (e.degree || LEVEL_WORDS[e.level ?? ''] || '') : [e.degree, LEVEL_WORDS[e.level ?? '']].filter(Boolean).join(OR);
    case 'edu_major': return e.major ?? '';
    case 'edu_gpa': return e.gpa ?? '';
    case 'edu_start': return shapeDate(f, e.start);
    case 'edu_end': return shapeDate(f, e.end);
    default: return '';
  }
}

const ADD_EXP = /^\+?\s*add( another| more| an?)?( work| job| employment)?( experience| history| position| employer| job)s?\b/i;
const ADD_EDU = /^\+?\s*add( another| more| an?)?( education| school| degree| institution)s?\b/i;
const ADD_BARE = /^\+?\s*add( another| more| new)?\s*$/i;

/** The button that adds another job (or school) block, when the page has one (including shadow-DOM web components like SmartRecruiters `spl-button`). */
export function findAdder(root: ParentNode, section: Section): HTMLElement | null {
  const buttons = deepQueryAll<HTMLElement>(root, 'button, [role="button"], a, spl-button').filter((b) => {
    const style = b.ownerDocument.defaultView?.getComputedStyle(b);
    return !(b as HTMLButtonElement).disabled && b.getAttribute('aria-disabled') !== 'true' && style?.display !== 'none' && style?.visibility !== 'hidden';
  });
  const clickable = (b: HTMLElement): HTMLElement => (b.shadowRoot?.querySelector<HTMLElement>('button, [role="button"]') ?? b);
  const labelOf = (b: HTMLElement): string => {
    const aria = (b.getAttribute('aria-label') ?? '').trim();
    const slot = slottedText(b);
    return aria || slot || (b.textContent ?? '').replace(/\s+/g, ' ').trim();
  };
  const re = section === 'experience' ? ADD_EXP : ADD_EDU;
  for (const b of buttons) {
    const text = labelOf(b);
    const body = slottedText(b) || (b.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (re.test(text) || re.test(body)) return clickable(b);
  }
  // A bare "Add" under the section's heading (Workday, SmartRecruiters).
  for (const b of buttons) {
    const text = slottedText(b) || (b.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (ADD_BARE.test(text) && sectionOf(b) === section) return clickable(b);
  }
  return null;
}
