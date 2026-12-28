// Reads a form page into a plan the user reviews before anything is
// typed: every field, what it shows now, and what Wera would enter and
// why. Then fills exactly the values the user approved, one at a time,
// reporting each as it lands.
import { gateOf } from './gate';
import { startHasPassed } from '../shared/dates';
import type { Applicant, FieldGroup, FieldPlan, FieldPurpose, FieldSnapshot, FillItem, FillResult, KnownAnswer, PagePlan, Profile, ValueSource } from '../shared/types';
import { countryName, DIAL_CODE_ONLY, hasCodePicker, parsePhone, pickedCode } from './phone';
import { derivedAnswer } from './derived';
import { datePart, ENTRY_PURPOSES, entryValue, findAdder, placeEntries, type Placed, type Section } from './entries';
import { bestAnswer } from '../shared/answers';
import { log } from '../shared/log';
import { asksOwnWords, trapMeaning, uniqueTraps, type Trap } from '../shared/traps';
import { LETTER, RESUME } from '../shared/markers';
import { SELF_ID } from '../shared/selfId';
import { asksFullAddress, classify } from './classify';
import { forgetBefore, rememberAfter, rememberBefore } from './undo';
import { ariaChecked, byId, collectFields, isPressed, isRichText, isWorkdayPrompt, listboxValue, type Field } from './fields';
import { attachFile, base64ToFile, comboboxChoice, enterValue, mark, setNativeValue, uploadedFileName, verifyFileUpload, wait } from './fill';
import { isPlaceholderOption, matchOption } from './match';
import { countryAnswer, countryIn, jobCountry, norm, sameCountry, stateName } from './places';
import { choicesOf, firstChoice, OR, parseDate, valueFor } from './values';
import { findNext, invalidCount } from './next';
import { siteFor } from './sites';
import { siteFiller } from './sites/fill';

export { LETTER, RESUME };

/** Kinds whose answer is one of their options. */
const CHOICE = new Set(['select', 'radio', 'checkboxes', 'buttons']);

/** What a field shows now: its text, chosen option(s), ticked state or file. */
export function currentValue(f: Field): string {
  switch (f.kind) {
    case 'text':
    case 'textarea':
      return isRichText(f.el) ? (f.el.textContent ?? '').trim() : (f.el as HTMLInputElement).value.trim();
    case 'select': {
      const sel = f.el as HTMLSelectElement;
      // Its prompt, even when it carries a value of its own (JazzHR's "-- No answer --").
      const first = sel.selectedIndex === 0 ? (sel.options[0]?.textContent ?? '').trim() : '';
      if (first && (isPlaceholderOption(first) || /^no answer$/i.test(first))) return '';
      return sel.selectedIndex > 0 || (sel.selectedIndex === 0 && sel.value) ? (sel.options[sel.selectedIndex]?.textContent ?? '').trim() : '';
    }
    case 'radio':
    case 'checkboxes':
      return f.options.filter((o) => (o.el instanceof HTMLInputElement ? o.el.checked : ariaChecked(o.el!))).map((o) => o.label).join(' | ');
    case 'buttons':
      return f.options.filter((o) => isPressed(o.el!)).map((o) => o.label).join(' | ');
    case 'checkbox':
      return (f.el instanceof HTMLInputElement ? f.el.checked : ariaChecked(f.el)) ? 'yes' : '';
    case 'combobox':
      return comboboxChoice(f.el as HTMLInputElement);
    case 'listbox':
      return listboxValue(f.el);
    case 'file':
      return uploadedFileName(f.el as HTMLInputElement);
    default:
      return '';
  }
}

/** Which part of the form a field belongs to, by what it asks. */
export function groupOf(purpose: FieldPurpose | null): FieldGroup {
  if (purpose === null) return 'other';
  if (purpose === 'consent') return 'consent';
  if (purpose === 'resume' || purpose === 'cover_letter') return 'documents';
  if (purpose === 'question') return 'questions';
  if (SELF_ID.has(purpose)) return 'self_id';
  return 'details';
}

/**
 * A value as the field's own option label when it has options; null when
 * none fits. A box takes the value's first alternative; a dropdown whose
 * choices load later keeps them all, to try in turn when filling.
 */
function asOption(f: Field, value: string, purpose: FieldPurpose | null): string | null {
  if (f.kind === 'text' || f.kind === 'textarea') {
    // Plain text calling-code box wants "+1" (or calling code), never "United States".
    if (purpose === 'phone_code') {
      const plus = /\+\d{1,4}\b/.exec(value)?.[0];
      if (plus) return plus;
    }
    return firstChoice(value);
  }
  if (!CHOICE.has(f.kind) || f.options.length === 0) return value;
  if (f.kind === 'checkboxes') {
    const hits = choicesOf(value, purpose).map((v) => matchOption(f.options, v, purpose)).filter((o) => o != null);
    return hits.length ? [...new Set(hits.map((o) => o.label))].join(' | ') : null;
  }
  return matchOption(f.options, value, purpose)?.label ?? null;
}

/** What a shown value reads as in a note ("Dallas, TX || Texas" reads "Dallas, TX"). */
const shown = (v: string) => firstChoice(v);

/** Words that don't tell one company from another ("The", "Inc"). */
const COMPANY_FILLER = new Set(['the', 'inc', 'llc', 'ltd', 'corp', 'corporation', 'company', 'group', 'and']);

/** Whether the question, or the job, is about another country than the one the user's details are about ("authorized to work in Canada?"). */
function abroad(f: Field, a: Applicant | Profile, jobLocation = ''): boolean {
  const there = countryIn(f.label) || jobCountry(jobLocation);
  return !!there && !!a.country && !sameCountry(there, a.country);
}

/**
 * Answers worked out from the question itself: whether the user is in or
 * a citizen of the country it names, whether they worked for the company
 * it names. '' when the question doesn't say enough (the AI may answer).
 */
function derived(purpose: FieldPurpose, f: Field, a: Applicant | Profile, company: string, jobLocation = ''): string {
  switch (purpose) {
    case 'in_country':
      return countryAnswer(f.label, a.country);
    case 'citizen_of':
      return countryAnswer(f.label, a.citizenship ?? '');
    case 'authorized_to_work':
    case 'needs_sponsorship':
    case 'authorized_no_sponsorship': {
      if (!abroad(f, a, jobLocation)) return valueFor(purpose, a, { company });
      // Work in another country: a citizen of it may work there without sponsorship; otherwise only the person knows.
      const there = countryIn(f.label) || jobCountry(jobLocation);
      if (!a.citizenship || !sameCountry(there, a.citizenship)) return '';
      return purpose === 'needs_sponsorship' ? 'no' : 'yes';
    }
    case 'visa_status':
      // A visa is one country's: it says nothing of the right to work in another.
      return abroad(f, a, jobLocation) ? '' : valueFor(purpose, a, { company });
    case 'willing_to_relocate': {
      // If the question asks about relocating to a foreign country, never blindly answer "yes".
      if (abroad(f, a, jobLocation)) return '';
      const label = ` ${norm(f.label)} `;
      const myCity = norm(a.city ?? '');
      // "Based in or willing to relocate to LA or NY?" -> if already in the named city, "yes".
      if (/\b(based|located|living)\b.*\bor\b.*\brelocat/i.test(f.label) && myCity && label.includes(` ${myCity} `)) return 'yes';
      return valueFor(purpose, a, { company });
    }
    case 'graduation_year': {
      if (/\bmonth\b.*\byear\b|\byear\b.*\bmonth\b/i.test(f.label)) {
        const end = (a as Profile).education?.[0]?.end ?? '';
        const m = /^(\d{4})[-/](\d{1,2})/.exec(end.trim());
        const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
        if (m && Number(m[2]) >= 1 && Number(m[2]) <= 12) return `${months[Number(m[2]) - 1]} ${m[1]}`;
      }
      return valueFor(purpose, a, { company });
    }
    case 'previously_employed': {
      // Whether a past employer was this one's customer is not on a resume.
      if (/\b(customer|client|vendor|partner|competitor|supplier)s?\b/i.test(f.label)) return '';
      // Only about this company: "worked for a government agency" is something else.
      const label = ` ${norm(f.label)} `;
      const word = norm(company).split(' ').find((w) => w.length > 2 && !COMPANY_FILLER.has(w));
      const named = !!word && label.includes(` ${word} `);
      if (!named && !/\b(us|our company|this company|here)\b/.test(label)) return '';
      // A question may name several companies, or the one that became this one.
      const mine = (a as Profile).experience?.some((x) => norm(x.company) !== '' && label.includes(` ${norm(x.company)} `));
      return mine ? 'yes' : valueFor(purpose, a, { company });
    }
    case 'preferred_name': {
      const name = valueFor(purpose, a, { company });
      return name && a.last_name && /first (name )?and last|\bfull\b/i.test(f.label) && !name.includes(a.last_name) ? `${name} ${a.last_name}` : name;
    }
    case 'location': {
      const place = valueFor(purpose, a, { company });
      const first = firstChoice(place);
      return first && a.country && (f.kind === 'text' || f.kind === 'textarea') && /\bcountry\b/i.test(f.label) && !first.includes(a.country) ? `${first}, ${a.country}` : place;
    }
    case 'degree': {
      // The highest one completed is not the one they are still studying for.
      const schools = (a as Profile).education ?? [];
      const end = parseDate(schools[0]?.end ?? '');
      if (/\bcompleted\b/i.test(f.label) && end && end > new Date()) return schools.find((s) => { const e = parseDate(s.end ?? ''); return !!e && e <= new Date(); })?.degree ?? '';
      return valueFor(purpose, a, { company });
    }
    default:
      return valueFor(purpose, a, { company });
  }
}

export interface PlanOptions {
  answers?: KnownAnswer[];
  /** The resume file Wera can attach. */
  resumeName?: string;
  /** Whether a cover letter is written for this job. */
  coverLetter?: boolean;
  /** The company the application is for. */
  company?: string;
  /** Where the job is ("Toronto, Ontario, Canada"): work authorization is about a place. */
  jobLocation?: string;
}

/** Questions only the user can answer, never sent to the AI. */
const ONLY_YOU: Partial<Record<FieldPurpose, string>> = {
  referral: 'only you know who referred you',
};

const NOT_IN_PROFILE = 'not in your Wera profile yet: pick it on the form, and Wera saves it for next time';

/** Derived answers that, when Wera can't work them out, the AI may answer. */
const DERIVED = new Set<FieldPurpose>(['in_country', 'citizen_of', 'previously_employed']);
/** Answers about the right to work: the details hold them for where the user lives. */
const WORK_RIGHTS = new Set<FieldPurpose>(['authorized_to_work', 'needs_sponsorship', 'authorized_no_sponsorship', 'visa_status']);

/** Whether an upload takes the PDFs Wera has ("accept" may list only Word files). */
function takesPdf(f: Field): boolean {
  const accept = ((f.el as HTMLInputElement).getAttribute('accept') ?? '').toLowerCase();
  return !accept || /pdf|\*\/\*|application\/\*/.test(accept);
}

// Uploads some sites leave without a name: the panel still has to say what went in.
const UNNAMED: Record<string, string> = { resume: 'Resume', cover_letter: 'Cover letter' };
const NO_REAL_NAME = /^(file|attachment|upload)?$/i;

/** One field's plan: what it shows, what Wera proposes, from where. In a job or school block, placed says which. */
export function planField(f: Field, a: Applicant | Profile, opts: PlanOptions = {}, placed?: Placed): FieldPlan {
  const purpose = f.trap ? null : placed?.purpose ?? classify(f);
  const plan: FieldPlan = {
    id: f.id, label: (NO_REAL_NAME.test(f.label) ? UNNAMED[purpose ?? ''] ?? f.label : f.label).slice(0, 200), purpose, kind: f.kind,
    options: f.options.map((o) => o.label).filter((l) => l && !isPlaceholderOption(l)).slice(0, 120),
    required: f.required, current: currentValue(f), value: '', source: null, group: groupOf(purpose),
  };
  // Never Wera's to answer, whatever it knows.
  if (f.trap) {
    plan.trap = f.trap.kind;
    plan.note = trapMeaning(f.trap.kind);
    if (!plan.label) plan.label = 'A box aimed at AI tools';
    return plan;
  }
  if (f.said?.some((t) => t.kind === 'ai_policy') || asksOwnWords(f.label)) {
    plan.ownWords = true;
    plan.note = 'the form asks for your own words: write it yourself, or use the Wera button in the box';
  }
  // Notes on a school that nobody has to write (Breezy's "Summary") are not a question for the AI.
  if (f.section === 'education' && f.kind === 'textarea' && !f.required) plan.leave = true;
  if (siteFor(f.el.ownerDocument)?.leave?.(f)) {
    plan.purpose = null;
    plan.group = 'other';
    plan.leave = true;
    plan.note = 'about that employer: fill it yourself';
    return plan;
  }
  // A slider always shows a number: where it starts is nobody's answer.
  if (f.inputType === 'range') {
    const el = f.el as HTMLInputElement;
    if (el.value === el.defaultValue || el.value === el.min) plan.current = '';
    const [min, max, step] = [Number(el.min || 0), Number(el.max || 100), Number(el.step) || 1];
    const count = Math.floor((max - min) / step) + 1;
    if (count >= 2 && count <= 11) plan.options = Array.from({ length: count }, (_, i) => String(min + i * step));
  }
  const max = (f.el as HTMLTextAreaElement).maxLength;
  if (max > 0 && (f.kind === 'text' || f.kind === 'textarea')) plan.maxLength = max;
  const propose = (value: string, source: ValueSource, note?: string) => {
    plan.value = value;
    plan.source = source;
    if (note) plan.note = note;
  };

  if (purpose === 'consent') {
    plan.note = 'agree yourself after reading it';
    return plan;
  }
  // "Please submit your cover letter and your resume as a single PDF": neither file alone will do.
  if (f.kind === 'file' && /cover letter/i.test(f.label) && /resume|résumé|\bcv\b/i.test(f.label) && /\b(single|one|combined?|same)\b.{0,20}\b(pdf|file|document|attachment|upload)\b|\bcombine/i.test(f.label)) {
    plan.note = 'wants your cover letter and resume in one file: attach that yourself';
    return plan;
  }
  if (purpose === 'resume') {
    if (f.kind !== 'file') return plan;
    if (!takesPdf(f)) plan.note = 'this form does not take a PDF: attach a copy it accepts yourself';
    else if (opts.resumeName) propose(RESUME, 'resume', opts.resumeName);
    else plan.note = 'upload your resume in Wera to attach it';
    return plan;
  }
  if (purpose === 'cover_letter') {
    if (f.kind === 'file' && !takesPdf(f)) plan.note = 'this form does not take a PDF: attach a copy it accepts yourself';
    else if ((f.kind === 'textarea' || f.kind === 'file') && opts.coverLetter) propose(LETTER, 'letter', f.kind === 'file' ? 'your cover letter for this job, as a PDF' : 'your cover letter for this job');
    else plan.note = f.kind === 'file' || f.kind === 'textarea' ? 'no cover letter for this job yet' : 'paste your cover letter yourself';
    return plan;
  }
  if (f.kind === 'file') {
    plan.note = 'attach this file yourself';
    return plan;
  }
  if (placed) {
    plan.entry = placed.entry;
    const what = placed.purpose.startsWith('exp_') ? 'job' : 'school';
    const v = entryValue(f, placed, a);
    if (v) {
      const shown = asOption(f, v, purpose);
      if (shown != null) {
        propose(shown, 'resume', `${ordinal(placed.entry)} ${what} on your resume`);
        return plan;
      }
      plan.note = `no option matches "${v}"`;
      return plan;
    }
    const have = placed.purpose.startsWith('exp_') ? (a as Profile).experience?.length ?? 0 : (a as Profile).education?.length ?? 0;
    plan.note = placed.entry >= have ? `your resume lists ${have} ${what}${have === 1 ? '' : 's'}` : placed.purpose === 'exp_end' ? 'you still work there' : 'not on your resume';
    return plan;
  }

  // A skills picker takes one tag at a time: the user picks them.
  // A list of skills to pick from: Wera picks them on Workday (one pill each); elsewhere the user does.
  if (purpose === 'skills' && f.kind !== 'text' && f.kind !== 'textarea' && !(f.kind === 'combobox' && isWorkdayPrompt(f.el))) {
    plan.note = 'pick your skills from its list';
    return plan;
  }
  if (purpose && ONLY_YOU[purpose]) {
    plan.note = ONLY_YOU[purpose];
    return plan;
  }
  // A lone tick box that is one answer of a self-identification question ("Yes, I have a disability"): ticked when it is the user's answer.
  if (purpose && SELF_ID.has(purpose) && f.kind === 'checkbox') {
    const mine = valueFor(purpose, a);
    if (mine && matchOption([{ label: f.label, value: 'on' }], mine, purpose)) propose('yes', 'details', `your answer: ${shown(mine)}`);
    else if (!mine) plan.note = NOT_IN_PROFILE;
    return plan;
  }
  let quiet = false;
  // The user's details first (never for open questions), then answers they gave before.
  if (purpose && purpose !== 'question') {
    let raw = derived(purpose, f, a, opts.company ?? '', opts.jobLocation);
    // A saved start date that has gone by would tell the employer you start in the past.
    if (purpose === 'start_date' && startHasPassed(raw)) {
      plan.note = `your saved start date (${raw}) has passed: update it in Wera`;
      raw = '';
    }
    // A city picker lists every Dallas: search with the state first, falling back to bare city for city-only lists.
    if (purpose === 'city' && raw && a.state && (f.kind === 'combobox' || f.kind === 'listbox')) raw = `${raw}, ${a.state}${OR}${raw}`;
    // A state list may want the name ("Texas") where the details have the code.
    if (purpose === 'state' && raw && CHOICE.has(f.kind)) raw = [raw, stateName(raw)].join(' || ');
    // A single-choice language picker wants one language where the details may list several ("English, Spanish").
    if (purpose === 'languages' && raw && (CHOICE.has(f.kind) || f.kind === 'combobox' || f.kind === 'listbox') && f.kind !== 'checkboxes') {
      raw = raw.split(/\s*[|,;]\s*/).filter(Boolean).join(OR);
    }
    // A list of statuses ("I am a U.S. citizen", "I hold OPT") under a question about work rights: the person's own is tried after yes or no.
    const status = (a.visa_status ?? '').trim();
    if ((purpose === 'authorized_to_work' || purpose === 'needs_sponsorship') && /^(yes|no)$/.test(raw) && status && (CHOICE.has(f.kind) || f.kind === 'combobox' || f.kind === 'listbox') && !abroad(f, a, opts.jobLocation)) {
      raw = `${raw}${OR}${status}`;
    }
    // Typed into a box, a yes/no answer reads as a person writes it.
    const v = (f.kind === 'text' || f.kind === 'textarea') && /^(yes|no)$/.test(raw) ? raw[0]!.toUpperCase() + raw.slice(1) : raw;
    if (v) {
      const fit = asOption(f, v, purpose);
      if (fit != null) {
        propose(fit, 'details');
        return plan;
      }
      plan.note = `no option matches "${shown(v)}"`;
    }
    // Wera couldn't work it out from the question: no note, so the AI may answer it.
    if (!v && DERIVED.has(purpose)) quiet = true;
    // Work rights for another country are the person's: neither their details nor the AI know them.
    if (!v && WORK_RIGHTS.has(purpose) && abroad(f, a, opts.jobLocation)) {
      plan.abroad = true;
      plan.note = `for work in ${countryIn(f.label) || jobCountry(opts.jobLocation ?? '')}: answer it yourself`;
    }
  }
  if (!SELF_ID.has(purpose as FieldPurpose)) {
    const hit = bestAnswer(opts.answers ?? [], f.label, 0.75, opts.company ?? '');
    // An earlier form's start date is as stale as a saved one.
    if (hit && !(/\bstart|availab/i.test(f.label) && startHasPassed(hit.answer))) {
      const fit = asOption(f, hit.answer, purpose);
      if (fit != null) {
        propose(fit, 'saved', 'your earlier answer');
        return plan;
      }
    }
  }
  if (!plan.note && !quiet) {
    plan.note = purpose === 'question' ? 'draft it, or write your own'
      : purpose && SELF_ID.has(purpose) ? NOT_IN_PROFILE
      : purpose ? 'not in your application details' : '';
  }
  return plan;
}

const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth'];
const ordinal = (i: number) => (ORDINALS[i] ?? `#${i + 1}`).replace(/^./, (c) => c.toUpperCase());

/** The fields with their purposes, job and school blocks numbered. */
export function placeFields(fields: Field[]): Map<string, Placed> {
  return placeEntries(fields.map((f) => {
    const purpose = classify(f);
    return { id: f.id, purpose, part: purpose && ENTRY_PURPOSES.has(purpose) ? datePart(f) : null };
  }));
}

/** The street, city, state and code on one line ("123 Main St, Apt 4, Dallas, TX 75201"). */
export function fullAddress(a: Applicant): string {
  const cityLine = [a.city, [a.state, a.postal_code].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  return [a.address, a.address_line2, cityLine].filter(Boolean).join(', ');
}

/**
 * A form with one address box and no city, state or code boxes wants the
 * whole address in it. So does a box that searches addresses, whatever
 * else the form has: the street alone finds its namesakes in other towns.
 * Such a box gets the town as a second try, for the ones that know only towns.
 */
function wholeAddress(fields: FieldPlan[], a: Applicant) {
  const split = fields.some((f) => f.purpose === 'city' || f.purpose === 'state' || f.purpose === 'postal_code' || f.purpose === 'address_line2');
  for (const f of fields) {
    if (f.purpose !== 'address' || f.source !== 'details' || !a.address) continue;
    if (f.kind === 'combobox') f.value = [fullAddress({ ...a, address_line2: '' }), [a.city, a.state].filter(Boolean).join(', ')].filter(Boolean).join(OR);
    else if ((!split || asksFullAddress(f.label)) && (f.kind === 'text' || f.kind === 'textarea')) f.value = fullAddress(a);
  }
}

/**
 * Phone numbers for forms that split them: the number box gets the national
 * number alone (Workday refuses one that repeats the code), and a country
 * code list gets the number's own country, not the one the user lives in.
 */
function shapePhones(all: Field[], fields: FieldPlan[], a: Applicant, jobLocation = '') {
  const phone = parsePhone(a.phone ?? '', a.country ?? '');
  if (!phone) return;
  const els = new Map(all.map((f) => [f.id, f.el]));
  const split = fields.some((f) => f.purpose === 'phone_code');
  const there = jobCountry(jobLocation);
  const abroadJob = !!there && !sameCountry(there, countryName(phone.region) || (a.country ?? ''));
  for (const f of fields) {
    if (f.source !== 'details' && f.source !== 'saved') continue;
    if (f.purpose === 'phone') {
      const el = els.get(f.id);
      // A box showing only its picker's dial code ("+31", Recruitee) takes the whole number, so
      // the picker follows the code typed (#418).
      if (DIAL_CODE_ONLY.test(f.current)) f.value = phone.international;
      else if (split) f.value = phone.national;
      else if (el && hasCodePicker(el)) {
        // Set to another country (Teamtailor starts on the company's): the whole number moves it to the right one.
        const code = pickedCode(el);
        f.value = code && code !== phone.calling ? phone.international : phone.national;
      } else if (abroadJob) f.value = phone.international; // a plain box on a German form: +1 has to be in it (#414)
    }
  }
}

/**
 * Yes/no questions the user's data settles (years asked against years
 * worked, the office city against where they live): answered without the
 * AI, with the reason shown. See derived.ts.
 */
function settledAnswers(fields: FieldPlan[], a: Applicant, opts: PlanOptions) {
  for (const f of fields) {
    if (f.value || f.current || f.trap || f.abroad || f.group === 'consent' || f.group === 'self_id') continue;
    if (f.purpose && f.purpose !== 'question') continue;
    if (!['radio', 'buttons', 'select', 'combobox', 'listbox'].includes(f.kind)) continue;
    const yes = f.options.find((o) => /^yes\b/i.test(o.trim()));
    const no = f.options.find((o) => /^no\b/i.test(o.trim()));
    const lazyDropdown = (f.kind === 'listbox' || f.kind === 'combobox') && f.options.length === 0 && /^(is|are|do|does|did|have|has|will|would|can|were)\b/i.test(f.label.trim());
    if ((!yes || !no) && !lazyDropdown) continue;
    const d = derivedAnswer(f.label, a, opts);
    if (!d) continue;
    f.value = d.value === 'Yes' ? (yes ?? 'Yes') : (no ?? 'No');
    f.source = 'profile';
    f.confidence = 'high';
    f.note = `from your details: ${d.why}`;
  }
}

// How many blocks Wera adds at most: forms rarely want more than the recent ones.
const MAX_BLOCKS: Record<Section, number> = { experience: 3, education: 2 };

/** Sections that could take more of the resume's jobs or schools through their Add button. */
function adders(root: ParentNode, fields: FieldPlan[], p: Profile): NonNullable<PagePlan['adders']> {
  const doc = (root as Node).nodeType === 9 ? (root as Document) : (root as Node).ownerDocument;
  if (doc && siteFor(doc)?.noBlocks) return [];
  const out: NonNullable<PagePlan['adders']> = [];
  const bodyLower = ((root instanceof Document ? root.body?.textContent : (root as HTMLElement).textContent) ?? '').toLowerCase();
  for (const section of ['experience', 'education'] as Section[]) {
    const entries = section === 'experience' ? p.experience : p.education;
    const have = entries?.length ?? 0;
    const blocks = fields.filter((f) => f.entry != null && f.purpose?.startsWith(section === 'experience' ? 'exp_' : 'edu_'));
    const shown = blocks.length ? Math.max(...blocks.map((f) => f.entry!)) + 1 : 0;
    const want = Math.min(have, MAX_BLOCKS[section]);
    // If no editable blocks are open yet, check whether the ATS already pre-parsed resume entries into read-only summary cards.
    if (shown === 0 && have > 0) {
      const firstKey = (section === 'experience' ? p.experience?.[0]?.company : p.education?.[0]?.school)?.trim().toLowerCase() ?? '';
      if (firstKey.length >= 3 && bodyLower.includes(firstKey) && !!findAdder(root, section)) {
        const editControls = (root instanceof Document ? root : (root as HTMLElement)).querySelectorAll('button[aria-label*="edit" i], button[aria-label*="delete" i], [data-test*="edit" i], [data-testid*="edit" i]');
        if (editControls.length > 0) continue;
      }
    }
    if (want > shown && findAdder(root, section)) out.push({ section, missing: want - shown });
  }
  return out;
}

/** Presses a section's Add button count times, waiting for each new block's fields to render. */
export async function addEntries(root: ParentNode, section: Section, count: number, delay = 600): Promise<number> {
  const countIn = () => collectFields(root, undefined, true).filter((f) => f.section === section).length;
  const maxWait = delay >= 100 ? Math.max(delay, 2500) : Math.max(delay, 50);
  const settle = Math.min(delay, 120);
  let added = 0;
  for (let i = 0; i < Math.min(count, 4); i++) {
    const b = findAdder(root, section);
    if (!b) break;
    const before = countIn();
    b.click();
    added++;
    const end = Date.now() + maxWait;
    let grew = countIn() > before;
    while (!grew && Date.now() < end) {
      await wait(Math.min(50, maxWait));
      grew = countIn() > before;
    }
    // No block Wera can read appeared (a dialog, a layout it doesn't know): pressing again would only add empty ones.
    if (!grew) break;
    if (settle > 0) await wait(settle);
  }
  return added;
}

/**
 * Workable writes the city it guesses from the visitor's network address into its address box
 * ("Fort Worth, United States of America"): nobody's answer, so the person's own address replaces it.
 */
function sitesOwnGuess(fields: FieldPlan[], root: ParentNode) {
  const doc = (root as Node).nodeType === 9 ? (root as Document) : (root as Node).ownerDocument;
  if (!doc || siteFor(doc)?.name !== 'Workable') return;
  for (const f of fields) {
    if ((f.purpose === 'address' || f.purpose === 'location') && f.current && !/\d/.test(f.current) && f.value) f.current = '';
  }
}

/** The whole page: its fields in order, its Next button, and fields the site flags. */
export function planForm(root: ParentNode, a: Applicant | Profile, opts: PlanOptions = {}): PagePlan {
  const found: Trap[] = [];
  const all = collectFields(root, found);
  const placed = placeFields(all);
  const fields = all.map((f) => planField(f, a, opts, placed.get(f.id))).filter((p) => p.purpose !== null || p.label !== '' || p.required);
  sitesOwnGuess(fields, root);
  wholeAddress(fields, a);
  shapePhones(all, fields, a, opts.jobLocation);
  settledAnswers(fields, a, opts);
  const doc = (root as Node).nodeType === 9 ? (root as Document) : (root as Node).ownerDocument;
  const site = doc ? siteFor(doc) : null;
  const traps = uniqueTraps([...found, ...all.flatMap((f) => [...(f.said ?? []), ...(f.trap ? [f.trap] : [])])]);
  return {
    fields, next: findNext(root), errors: invalidCount(root), adders: adders(root, fields, a),
    site: site?.name, step: (doc && site?.step?.(doc)) || undefined, gate: (doc && gateOf(doc)) || undefined,
    ...(traps.length ? { traps } : {}),
  };
}

// Fills in this frame run one at a time (the AI's batches arrive together and would fight over
// focus and open dropdowns). Stop ends every fill queued before it, after the field it is on: a
// fill queued later (a new Autofill) runs, but nothing queued earlier can undo the Stop.
let stops = 0;
let applyingNow = 0;
let queue: Promise<unknown> = Promise.resolve();

/** Whether Wera is currently applying values to this frame (so watchPage ignores synthetic change events). */
export function isApplying(): boolean {
  return applyingNow > 0;
}

export function stopFilling() {
  stops++;
}

export interface ApplyOptions {
  resume?: { name: string; base64: string };
  coverLetter?: string;
  /** The cover letter as a PDF, for a file input. */
  letterFile?: { name: string; base64: string };
  /** Pause between fields (ms), so the page keeps up and the user sees each land. */
  pace?: number;
  onProgress?: (r: FillResult) => void;
}

/**
 * Fills the approved values in page order, overwriting what a field
 * shows (the user chose this value for it). It never submits. Fields
 * that are gone (the page changed) are reported for review.
 */
export function applyItems(root: ParentNode, items: FillItem[], opts: ApplyOptions = {}): Promise<FillResult[]> {
  const run = stops;
  applyingNow++;
  const next = queue.then(() => applyNow(root, items, opts, run)).finally(() => {
    applyingNow--;
  });
  queue = next.catch(() => {});
  return next;
}

/**
 * Runs other work that opens dropdowns (reading a list's choices: #268) in the same per-frame line
 * as fills, so the two never fight over focus, open portals or Escape. It counts as applying, so
 * the page watcher ignores the change events it causes.
 */
export function inFillQueue<T>(work: () => Promise<T>): Promise<T> {
  applyingNow++;
  const next = queue.then(work).finally(() => {
    applyingNow--;
  });
  queue = next.catch(() => {});
  return next;
}

/** Whether the page shows an upload in progress. */
const uploadUnderway = (root: ParentNode) => !!root.querySelector('[class*="upload" i] [role="progressbar"], [class*="upload" i][aria-busy="true"]');

/** The field an item was for, after the page rebuilt it: by its label and kind, waited for while the form is being redrawn. */
async function findAgain(root: ParentNode, item: FillItem, until: number): Promise<Field | null> {
  if (!item.label) return null;
  const end = Math.min(until, Date.now() + 3000);
  for (;;) {
    const all = collectFields(root);
    let again = all.filter((x) => x.label.slice(0, 200) === item.label && (!item.kind || x.kind === item.kind));
    // In a job or school block, the same block's box: the label alone would put one job's duties under another.
    if (item.entry != null) {
      const placed = placeFields(all);
      again = again.filter((x) => placed.get(x.id)?.entry === item.entry);
    }
    if (again.length === 1) return again[0]!;
    if (again.length > 1 || Date.now() >= end) return null;
    await wait(200);
  }
}

async function applyNow(root: ParentNode, items: FillItem[], opts: ApplyOptions, run: number): Promise<FillResult[]> {
  const fields = new Map(collectFields(root).map((f) => [f.id, f]));
  const doc = (root as Node).nodeType === 9 ? (root as Document) : (root as Node).ownerDocument;
  // Some sites need time between interactive portal widgets (Workday re-renders after dropdowns).
  const explicitPace = opts.pace ?? 0;
  const sitePace = (doc && siteFor(doc)?.pace) || 0;
  const user = doc ? watchUser(doc) : null;
  const out: FillResult[] = [];
  // A form rebuilt after reading the resume (Rippling) takes a moment to come back.
  let lostUntil = Infinity;
  try {
    for (const item of items) {
      // Stopped: what is left is reported as not filled, and nothing more is touched.
      if (stops !== run) {
        const res: FillResult = { id: item.id, label: item.label ?? '', purpose: null, status: 'skipped', required: false };
        out.push(res);
        opts.onProgress?.(res);
        continue;
      }
      // The user is typing or clicking on the page: Wera waits for a pause, and leaves their field to them.
      if (user) await user.quiet();
      // A field the page re-rendered since it was read has lost Wera's mark: find it by its label and kind.
      let f = fields.get(item.id) ?? null;
      if (!f || !f.el.isConnected) f = (await findAgain(root, item, lostUntil)) ?? f;
      // The page is not bringing its fields back: the rest are looked for once each, without waiting.
      if ((!f || !f.el.isConnected) && item.label) lostUntil = Math.min(lostUntil, Date.now());
      const purpose = f ? classify(f) : null;
      const res: FillResult = { id: item.id, label: f?.label.slice(0, 160) ?? '', purpose, status: 'review', required: f?.required ?? false };
      // Undo (#271): the field as it was before Wera's first write to it.
      const before = f?.el.isConnected && !f.trap && !user?.inside(f.el) ? currentValue(f) : null;
      const noted = f && before != null ? rememberBefore(f, before) : false;
      try {
        if (!f || !f.el.isConnected) {
          // A form with two buttons for one resume (Paylocity) drops both once either has it.
          if (item.value === RESUME && out.some((r) => r.purpose === 'resume' && (r.status === 'filled' || r.status === 'already'))) {
            res.status = 'already';
            res.value = opts.resume?.name ?? 'resume';
          }
          // Its upload took the box off the page (Greenhouse shows a progress bar in its place).
          else res.note = (item.value === RESUME || item.value === LETTER) && uploadUnderway(root)
            ? 'still uploading: check that the file shows before you submit' : 'this field is no longer on the page';
        } else if (user?.inside(f.el)) {
          res.note = 'you were filling this one';
        } else if (f.trap) {
          // Nothing fills these, whatever was asked.
          res.note = trapMeaning(f.trap.kind);
        } else if (purpose === 'consent') {
          res.note = 'agree yourself after reading it';
        } else if (item.value === RESUME) {
          if (opts.resume && f.kind === 'file') {
            const input = f.el as HTMLInputElement;
            const existing = uploadedFileName(input);
            if (existing && existing.toLowerCase() === opts.resume.name.toLowerCase()) {
              res.status = 'already';
              res.value = existing;
            } else {
              attachFile(input, base64ToFile(opts.resume.base64, opts.resume.name));
              const check = await verifyFileUpload(input, opts.resume.name);
              if (check.ok) {
                res.status = 'filled';
                res.value = opts.resume.name;
                // Some systems read the resume and fill the form from it: let that finish first.
                const reads = doc ? siteFor(doc)?.readsResume : 0;
                if (reads) await wait(reads);
              } else {
                res.status = 'review';
                res.note = check.note;
              }
            }
          } else {
            res.note = 'no resume to attach';
          }
        } else if (item.value === LETTER) {
          if (opts.coverLetter && (f.kind === 'textarea' || f.kind === 'text')) {
            setNativeValue(f.el as HTMLTextAreaElement, opts.coverLetter);
            res.status = 'filled';
            res.value = 'cover letter';
          } else if (opts.letterFile && f.kind === 'file') {
            const input = f.el as HTMLInputElement;
            const existing = uploadedFileName(input);
            if (existing && existing.toLowerCase() === opts.letterFile.name.toLowerCase()) {
              res.status = 'already';
              res.value = existing;
            } else {
              attachFile(input, base64ToFile(opts.letterFile.base64, opts.letterFile.name));
              const check = await verifyFileUpload(input, opts.letterFile.name);
              if (check.ok) {
                res.status = 'filled';
                res.value = opts.letterFile.name;
              } else {
                res.status = 'review';
                res.note = check.note;
              }
            }
          } else {
            res.note = 'write your cover letter first';
          }
        } else if (item.value.trim()) {
          // The site's own widgets (Workday's dropdowns and prompts) are filled its way.
          user?.setFilling(true);
          try {
            const own = siteFiller(f.el.ownerDocument);
            const got = own ? await own(f, purpose, item.value.trim()) : undefined;
            if (got === undefined) await enterValue(f, purpose, item.value.trim(), res, true);
            else if (got) {
              res.status = 'filled';
              res.value = got;
            } else {
              res.note = `pick "${item.value.trim()}" yourself: the page did not take it`;
            }
          } finally {
            user?.setFilling(false);
          }
        } else {
          res.status = 'skipped';
        }
      } catch (e) {
        log.error('fill', `"${res.label}" failed`, e);
        res.status = 'review';
        res.note = `Wera hit a problem filling this one (${e instanceof Error ? e.message : String(e)}): fill it yourself`;
      }
      if (f && before != null) {
        // A field Wera did not fill keeps nothing to undo, unless the try left something in it.
        const now = currentValue(f);
        if (res.status === 'filled' || now !== before) rememberAfter(f.id, now);
        else if (noted) forgetBefore(f.id);
      }
      if (f && res.status === 'filled') mark(f.el, item.check ? 'review' : 'filled');
      else if (f && res.status === 'review') mark(f.el, 'review');
      out.push(res);
      opts.onProgress?.(res);
      // Filling moved the focus: back to the field the user was in.
      user?.giveBack();
      // Only apply site-level pace after interactive portal widgets (combobox, listbox); respect explicit caller pace.
      const stepPace = f && (f.kind === 'combobox' || f.kind === 'listbox') ? Math.max(explicitPace, sitePace) : explicitPace;
      if (stepPace) await wait(stepPace);
    }
  } finally {
    user?.stop();
  }
  // Filling moves the focus from box to box: none is left in the last one, where Wera's button would show.
  // The field the user is in keeps it.
  if (doc?.activeElement instanceof HTMLElement && out.length && !user?.inside(doc.activeElement)) doc.activeElement.blur();
  return out;
}

/** How long after the user's last key or click Wera waits before filling on. */
const USER_PAUSE = 1200;
/** Wera waits this long at most for the user to pause. */
const USER_WAIT_MAX = 15_000;

/**
 * The user's own keys and clicks during a fill (trusted events: Wera's
 * own are not): Wera waits for them to pause, skips the field they are
 * in, and gives the focus back to it after each field it fills.
 */
export function watchUser(doc: Document) {
  let at = 0;
  let mine: Element | null = null;
  let filling = false;
  const EDITABLE = 'input, textarea, select, [contenteditable=""], [contenteditable="true"], [role="combobox"], [role="textbox"]';
  const onAct = (e: Event) => {
    if (!e.isTrusted) return;
    at = Date.now();
    const t = e.target;
    if (t instanceof Element && t.matches(EDITABLE)) mine = t;
    else if (e.type === 'pointerdown' && mine && (!(t instanceof Node) || !mine.contains(t))) mine = null;
  };
  const onBlur = (e: FocusEvent) => {
    if (filling || !mine) return;
    const t = e.target;
    if (t instanceof Node && (t === mine || mine.contains(t))) {
      const next = e.relatedTarget;
      if (!next || !(next instanceof Node) || !mine.contains(next)) mine = null;
    }
  };
  for (const type of ['keydown', 'pointerdown', 'input']) doc.addEventListener(type, onAct, true);
  doc.addEventListener('focusout', onBlur, true);
  return {
    async quiet() {
      const until = Date.now() + USER_WAIT_MAX;
      while (Date.now() - at < USER_PAUSE && Date.now() < until) await wait(200);
    },
    setFilling(v: boolean) {
      filling = v;
    },
    inside: (el: Element) => !!mine && mine.isConnected && (mine === el || el.contains(mine) || mine.contains(el)),
    giveBack() {
      if (mine instanceof HTMLElement && mine.isConnected && doc.activeElement !== mine) {
        filling = true;
        try {
          mine.focus({ preventScroll: true });
        } finally {
          filling = false;
        }
      }
    },
    stop() {
      for (const type of ['keydown', 'pointerdown', 'input']) doc.removeEventListener(type, onAct, true);
      doc.removeEventListener('focusout', onBlur, true);
    },
  };
}

/** Every field's value as the user left it, to learn answers from (a one-time code or a check is never an answer to keep). */
export function snapshot(root: ParentNode): FieldSnapshot[] {
  return collectFields(root)
    .filter((f) => f.kind !== 'file' && !f.trap)
    .map((f) => ({ id: f.id, label: f.label.slice(0, 300), purpose: classify(f), kind: f.kind, value: currentValue(f) }))
    .filter((s) => s.value !== '');
}

/** Scrolls a field into view and flashes it, so the user finds it on the page. */
export function highlight(root: ParentNode, id: string): boolean {
  const el = byId(root, id);
  if (!el) return false;
  el.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  el.focus?.({ preventScroll: true });
  el.animate?.([{ boxShadow: '0 0 0 4px rgba(255,122,89,.7)' }, { boxShadow: '0 0 0 0 rgba(255,122,89,0)' }], { duration: 1200 });
  return true;
}
