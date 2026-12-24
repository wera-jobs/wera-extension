// Filling a form's fields the way a person does, in the page's own
// widgets: typing (so React, Vue and Angular see it), opening dropdowns
// and picking the choice that means the value, ticking boxes, attaching
// files, and checking each value took. What to enter comes from
// values.ts; which choice means it, from match.ts.
import type { FieldPurpose, FillResult } from '../shared/types';
import { ariaChecked, deepQueryAll, type Field, hostOf, isHidden, isPressed, isRichText, isWorkdayPrompt, listboxValue, type Option, parentOf, promptChoice, scopeOf, slottedText } from './fields';
import { isPlaceholderOption, isProperName, matchOption, schoolFullName, searchText } from './match';
import { norm } from './places';
import { alternatives, choicesOf, firstChoice, formatFor, takesDate } from './values';
import { DIAL_CODE_ONLY } from './phone';

/** Types a search into a dropdown's box: input only, no change or blur (which would close and clear the list). */
function typeSearch(el: HTMLInputElement, value: string) {
  // The native setter, called on el (see setNativeValue).
  // eslint-disable-next-line @typescript-eslint/unbound-method
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  if (setter) setter.call(el, value);
  else el.value = value;
  el.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, inputType: 'insertText', data: value }));
  // Some boxes search on a typed character's key events, not on input (Lever's location).
  const key = value.slice(-1);
  if (key) for (const type of ['keydown', 'keypress', 'keyup']) el.dispatchEvent(new KeyboardEvent(type, { key, code: `Key${key.toUpperCase()}`, bubbles: true, composed: true }));
}

/** Sets a value the way typing would, so React/Vue/Angular forms see it. */
export function setNativeValue(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string, blur = true) {
  const proto = Object.getPrototypeOf(el) as object;
  // The prototype's native setter, called on el: it bypasses the
  // framework's own value tracking so the events below register.
  // eslint-disable-next-line @typescript-eslint/unbound-method
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  el.focus?.();
  if (setter) setter.call(el, value);
  else el.value = value;
  const inputEv = el instanceof HTMLSelectElement
    ? new Event('input', { bubbles: true, composed: true })
    : new InputEvent('input', { bubbles: true, composed: true, inputType: 'insertText', data: value });
  el.dispatchEvent(inputEv);
  if (blur) {
    el.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
    el.dispatchEvent(new Event('blur', { bubbles: true, composed: true }));
  }
}

function check(input: HTMLInputElement) {
  if (input.checked) return;
  input.click(); // fires the events frameworks listen for
  if (!input.checked) {
    input.checked = true;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }
}

/** A click as a pointer makes it: React-Select v5, Radix, and Workday listen for pointer and mouse events with button 0. */
export function press(el: HTMLElement) {
  const r = el.getBoundingClientRect();
  const at = { bubbles: true, cancelable: true, composed: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, button: 0 };
  const Pointer = typeof PointerEvent === 'function' ? PointerEvent : MouseEvent;
  el.dispatchEvent(new Pointer('pointerdown', { ...at, pointerType: 'mouse', isPrimary: true }));
  el.dispatchEvent(new MouseEvent('mousedown', at));
  el.dispatchEvent(new Pointer('pointerup', { ...at, pointerType: 'mouse', isPrimary: true }));
  el.dispatchEvent(new MouseEvent('mouseup', at));
  el.click();
}

function escape(el: HTMLElement) {
  el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }));
}

/** A popup the form itself sits in: bunq's whole application is one, and Escape closes it, answers and all. */
const POPUP = '[role="dialog"], [role="alertdialog"], [aria-modal="true"], dialog[open]';

/** Closes a dropdown Wera opened, without closing the popup its form is in. */
function closeList(el: HTMLElement) {
  if (!el.closest(POPUP) && !hostOf(el)?.closest(POPUP)) {
    escape(el);
    return;
  }
  // Pressing it again shuts one that says it is open; leaving the box shuts the rest.
  if (el.getAttribute('aria-expanded') === 'true' && !(el instanceof HTMLInputElement)) press(el);
  el.blur?.();
}

const STYLE_ID = 'wera-fill-style';
export function mark(el: HTMLElement, kind: 'filled' | 'review') {
  // A shadow root needs its own copy of the outline style.
  const scope = scopeOf(el);
  if (!scope.getElementById(STYLE_ID)) {
    const style = el.ownerDocument.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `[data-wera-filled]{outline:2px solid rgba(34,197,94,.55)!important;outline-offset:2px}
[data-wera-review]{outline:2px solid rgba(245,158,11,.7)!important;outline-offset:2px}`;
    (scope instanceof ShadowRoot ? scope : scope.head)?.appendChild(style);
  }
  el.removeAttribute('data-wera-filled');
  el.removeAttribute('data-wera-review');
  el.setAttribute(kind === 'filled' ? 'data-wera-filled' : 'data-wera-review', '');
}

export function wait(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

const OPTION_SEL = '[role="option"], [data-automation-id="promptOption"], [class*="select__option"], [id*="-option-"], [data-radix-collection-item], spl-select-option, spl-autocomplete-option, spl-option, oj-option, .oj-listbox-result';

/** The visible options of an open dropdown: its own list when it names one, else any listbox or react-select portal on the page (including shadow DOM). */
function openOptions(el: HTMLElement): (Option & { node: HTMLElement })[] {
  const scope = scopeOf(el);
  const doc = el.ownerDocument;
  const host = hostOf(el);
  const ref = el.getAttribute('aria-controls') || el.getAttribute('aria-owns') || host?.getAttribute('aria-controls') || host?.getAttribute('aria-owns');
  const lists: ParentNode[] = [];
  const own = ref ? scope.getElementById(ref) ?? doc.getElementById(ref) : null;
  if (own) lists.push(own);
  else {
    // The list beside the field (a Workday prompt's results or web-component host like <spl-select>),
    // then the newest popup (Workday/React-Select/Radix/SmartRecruiters portals), then any listbox.
    if (host) lists.push(host);
    const field = el.closest('[data-uxi-widget-type], [data-automation-id^="formField"]');
    if (field) lists.push(field);
    lists.push(
      ...[...doc.querySelectorAll('[data-automation-widget="wd-popup"], [class*="select__menu"], [class*="menu-portal"], [data-radix-popper-content-wrapper], spl-popover, spl-dropdown')].reverse(),
      ...deepQueryAll(doc, '[role="listbox"]').reverse(),
      scope,
    );
  }
  for (const list of lists) {
    const nodes = deepQueryAll<HTMLElement>(list, OPTION_SEL).filter((o) => o.getAttribute('aria-disabled') !== 'true' && !isHidden(o));
    if (nodes.length) {
      return nodes.map((node) => {
        const root = node.getRootNode();
        const host = root instanceof ShadowRoot && root.host instanceof HTMLElement ? root.host : null;
        return {
          label: slottedText(node),
          value: node.getAttribute('value') ?? host?.getAttribute('value') ?? '',
          node,
        };
      });
    }
  }
  return [];
}

/** Whether an open list says it has nothing for the search (react-select's "No options", "No results found"). */
function saysNoOptions(el: HTMLElement): boolean {
  const ref = el.getAttribute('aria-controls') || el.getAttribute('aria-owns');
  const scopes: ParentNode[] = [];
  const own = ref ? scopeOf(el).getElementById(ref) ?? el.ownerDocument.getElementById(ref) : null;
  if (own) scopes.push(own);
  let n: HTMLElement | null = el.parentElement;
  for (let i = 0; n && i < 5; i++, n = n.parentElement) scopes.push(n);
  return scopes.some((sc) => [...sc.querySelectorAll<HTMLElement>('[class*="no-options"], [class*="noOptions"], [class*="no-results"], [class*="menu-notice"]')]
    .some((m) => !isHidden(m) && /^no (options|results|matches)|nothing found/i.test((m.textContent ?? '').trim())));
}

/**
 * Waits for an option that means value to show (up to ~2s; lists that search a server as you
 * type, such as schools, get longer), then picks it.
 */
async function pickOpen(el: HTMLElement, value: string, purpose: FieldPurpose | null, patience = 2000, seen: { any?: boolean } = {}): Promise<(Option & { node: HTMLElement }) | null> {
  const start = Date.now();
  let shownSince = 0;
  let anything = false;
  for (let first = true; Date.now() - start < patience; first = false) {
    if (!first) await wait(30);
    const options = openOptions(el);
    // No list, not even "Loading...", a second after asking: none is coming.
    if (options.length) anything = seen.any = true;
    else if (!anything && Date.now() - start > 1000) return null;
    // The page shut the list again before it showed anything (Rippling, as it re-renders): asking again is quicker than waiting.
    else if (!anything && Date.now() - start > 250 && el.getAttribute('aria-expanded') === 'false') return null;
    const hit = matchOption(options, value, purpose) as (Option & { node: HTMLElement }) | null;
    if (hit) {
      press(hit.node);
      return hit;
    }
    // A long list draws only the rows in view (virtualized): scroll it on before deciding.
    const real = options.filter((o) => !/^(loading|searching)\b/i.test(o.label));
    if (real.length && scrollOn(real[real.length - 1]!.node)) {
      shownSince = Date.now();
      continue;
    }
    // A list that has shown its choices for a while without this one does not have it
    // ("Loading..." and "Searching..." rows are not choices yet).
    // The list says it has nothing for this search ("No options"): no point waiting.
    if (!real.length && saysNoOptions(el)) return null;
    if (!real.length) shownSince = 0;
    else if (!shownSince) shownSince = Date.now();
    else if (Date.now() - shownSince > 500) return null;
  }
  return null;
}

/** Scrolls the list an option sits in by a page, when it can scroll further; whether it moved. */
function scrollOn(option: HTMLElement): boolean {
  let n: HTMLElement | null = option.parentElement;
  for (let i = 0; n && i < 4; i++, n = n.parentElement) {
    if (n.scrollHeight > n.clientHeight + 4 && /auto|scroll/.test(n.ownerDocument.defaultView?.getComputedStyle(n).overflowY ?? '')) {
      if (n.scrollTop + n.clientHeight >= n.scrollHeight - 2) return false;
      n.scrollTop += Math.max(n.clientHeight - 20, 40);
      n.dispatchEvent(new Event('scroll'));
      return true;
    }
  }
  return false;
}

// What custom selects show as chosen, beside an input that stays empty: react-select, MUI,
// Ant Design, Select2, Choices.js.
const SHOWN_CHOICE = '[class*="singleValue"], [class*="single-value"], [class*="SingleValue"], .ant-select-selection-item, .select2-selection__rendered, .choices__list--single .choices__item, [class*="MuiSelect-select"]';

/** react-select and friends show the choice beside the input, which stays empty. */
export function comboboxChoice(el: HTMLInputElement): string {
  if (isWorkdayPrompt(el)) return promptChoice(el);
  if (el.value.trim()) return el.value.trim();
  let n: Element | null = parentOf(el);
  for (let i = 0; n && i < 4; i++, n = parentOf(n)) {
    if (n.querySelectorAll('input, select, textarea').length > 1) break; // reached a neighbour's field
    const shown = n.querySelector(SHOWN_CHOICE);
    if (shown?.textContent?.trim()) return shown.textContent.trim();
    // A multi-select shows each choice as a chip (Greenhouse's demographic questions).
    const chips = [...n.querySelectorAll('[class*="multi-value__label"], [class*="multiValueLabel"], [class*="MultiValueLabel"], [class*="Chip-label"]')]
      .map((c) => c.textContent?.trim() ?? '').filter(Boolean);
    if (chips.length) return chips.join(', ');
  }
  return '';
}

/**
 * Focus as the page sees it. The user is clicking in Wera's side panel,
 * so the page itself has no focus and focus() alone fires no events;
 * dropdowns that open only once focused (react-select) need them.
 */
export function focusField(el: HTMLElement) {
  el.focus?.();
  if (!el.ownerDocument.hasFocus()) {
    el.dispatchEvent(new FocusEvent('focus', { composed: true }));
    el.dispatchEvent(new FocusEvent('focusin', { bubbles: true, composed: true }));
  }
}

/** The arrow key a person presses to open a list: down and up, since some open on keyup (Greenhouse). */
function arrowDown(el: HTMLElement) {
  for (const type of ['keydown', 'keyup']) {
    el.dispatchEvent(new KeyboardEvent(type, { key: 'ArrowDown', code: 'ArrowDown', keyCode: 40, which: 40, bubbles: true, composed: true, cancelable: true }));
  }
}

/** Searchable dropdowns: type, then pick the option that appears and verify it kept the choice; else list everything and look. */
async function fillCombobox(el: HTMLInputElement, value: string, purpose: FieldPurpose | null): Promise<string | null> {
  // A long answer ("No, I do not have a disability") is rarely worded the same in the list:
  // look through the whole list first, then search. Each alternative is searched in turn.
  const school = purpose === 'edu_school' || purpose === 'school';
  const major = purpose === 'edu_major' || purpose === 'major';
  const degree = purpose === 'edu_degree' || purpose === 'degree';
  // A school, major, or degree is often worded slightly differently: try smart fallback searches.
  const searches = [...new Set(alternatives(value).flatMap((alt) => {
    if (school) return schoolSearches(alt).slice(0, 5);
    if (major) {
      const s = searchText(alt, purpose);
      const words = s.split(/\s+/).filter((w) => w.length >= 4 && !/^(and|the|with|for|of)$/i.test(w));
      return [...new Set([s, words[0] ?? ''].filter((x) => x.length >= 3))];
    }
    if (degree) {
      const s = searchText(alt, purpose);
      const lvl = /\b(master|bachelor|doctor|associate|ph\.?d|mba)\b/i.exec(s)?.[1] ?? '';
      return [...new Set([s, lvl].filter((x) => x.length >= 3))];
    }
    return [searchText(alt, purpose)];
  }))];
  const prompt = isWorkdayPrompt(el);
  const typedFirst = searches.length === 1 && searches[0]!.length <= 24;
  const control = !prompt ? el.closest<HTMLElement>('[class*="select__control"], [class*="control"]') : null;
  for (const typed of [...new Set(typedFirst ? [searches[0]!, ''] : ['', ...searches])]) {
    focusField(el);
    // Embedded React-Select v5 (Stripe/Greenhouse) often only opens its menu on pointerdown on the control wrapper.
    if (control && !openOptions(el).length) press(control);
    typeSearch(el, typed);
    // A Workday prompt searches when Enter is pressed; elsewhere Enter would pick the first choice.
    if (prompt) for (const type of ['keydown', 'keyup']) el.dispatchEvent(new KeyboardEvent(type, { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true, cancelable: true }));
    else arrowDown(el);
    const before = wrapperText(el);
    const hit = await pickOpen(el, value, purpose, school && typed ? 3500 : 2000);
    if (!hit) continue;
    const took = () => !!comboboxChoice(el) || (wrapperText(el) !== before && wrapperText(el).includes(hit.label.slice(0, 40)));
    // A busy page shows the choice a moment later: picking again, or searching on, would undo it.
    const settled = async (ms: number) => {
      for (let t = 0; !took() && t < ms; t += 40) await wait(40);
    };
    await settled(hit.node.isConnected ? 120 : 600);
    if (!took() && hit.node.isConnected && openOptions(el).some((o) => o.node === hit.node)) {
      press(hit.node);
      await settled(400);
    }
    if (took()) return hit.label;
  }
  // A school the list does not have: its "Other" choice, when it offers one (the form then asks
  // for the name). The note tells the user.
  if (school) {
    focusField(el);
    typeSearch(el, 'Other');
    arrowDown(el);
    const other = await pickOpen(el, 'Other', null, 2000);
    if (other && /^other\b/i.test(other.label)) {
      await wait(60);
      if (comboboxChoice(el)) return other.label;
    }
  }
  // An address box that suggests places but also takes what is typed (Paylocity's): the street stays when it suggested nothing.
  if (purpose === 'address' && !openOptions(el).length) {
    // "Address Line 1" has the city and the rest in boxes of their own.
    const line = /line.?1|address.?1|street/i.test(`${el.id} ${el.name} ${[...(el.labels ?? [])].map((l) => l.textContent).join(' ')}`);
    const street = line ? firstChoice(value).split(',')[0]!.trim() : firstChoice(value);
    setNativeValue(el, street);
    await wait(250);
    if (el.isConnected && el.value.trim() === street) return street;
  }
  // Leave no half-typed search behind.
  typeSearch(el, '');
  closeList(el);
  return null;
}

const GENERIC_SCHOOL_WORDS = /^(the|of|at|in|and|for|university|college|institute|school|technology|state|science|polytechnic|international|american|national)$/i;

/**
 * What to type to find a school: full name, dash/comma normalized variant
 * ("University of Texas at Arlington" -> "University of Texas - Arlington"),
 * distinctive campus/last token ("Arlington"), core prefix ("University of Texas"),
 * and stripped core words.
 */
export function schoolSearches(name: string): string[] {
  const full = schoolFullName(name.trim());
  // "University of California, Berkeley": the campus after the comma is part of the name.
  const plain = full.replace(/^the\s+/i, '').replace(/,\s*(?=[A-Z][a-z]+(\s[A-Z][a-z]+)?$)/, ' at ').replace(/,.*$/, '').trim();
  const dash = /\s+at\s+/i.test(plain) ? plain.replace(/\s+at\s+/i, ' - ') : '';
  const comma = /\s+at\s+/i.test(plain) ? plain.replace(/\s+at\s+/i, ', ') : '';
  const prefix = /\s+(?:at|-|–)\s+/i.test(plain) ? plain.split(/\s+(?:at|-|–)\s+/i)[0]!.trim() : '';
  const campus = /\s+(?:at|-|–|,)\s+/i.test(plain) ? plain.split(/\s+(?:at|-|–|,)\s+/i).slice(-1)[0]!.trim() : '';
  const core = plain.replace(/\b(university|college|institute|school)\s+(of|at)\s+/i, '').replace(/\s+(university|college)$/i, '').trim();
  const words = core.split(/\s+/).filter((w) => !/^(of|at|the|and|&|-|–)$/i.test(w)).slice(0, 2).join(' ');
  const distinctive = plain.split(/[\s,–-]+/).filter((w) => w.length >= 4 && !GENERIC_SCHOOL_WORDS.test(w)).slice(-1)[0] ?? '';
  return [...new Set([dash, full, plain, comma, campus, distinctive, prefix, core, words].filter((s) => s.length >= 3))];
}

/** The text a field's own block shows, without its open list: it changes when a choice is made. */
function wrapperText(el: HTMLElement): string {
  let n: Element | null = parentOf(el);
  for (let i = 0; n && i < 3; i++, n = parentOf(n)) {
    if (n.querySelectorAll('input, select, textarea').length > 1) break;
    const p = parentOf(n);
    if (p && p.querySelectorAll('input, select, textarea').length > 1) {
      const copy = n.cloneNode(true) as HTMLElement;
      copy.querySelectorAll('[role="listbox"], [class*="menu"]').forEach((m) => m.remove());
      return (copy.textContent ?? '').replace(/\s+/g, ' ').trim();
    }
  }
  return '';
}

/** Dropdowns that are buttons (Workday) or ARIA comboboxes: open, then pick. */
async function fillListbox(el: HTMLElement, value: string, purpose: FieldPurpose | null): Promise<string | null> {
  focusField(el);
  // A list that never opened, or that the page shut at once, is asked for again: up to three times.
  for (let tries = 0; tries < 3; tries++) {
    if (tries) await wait(120);
    const seen: { any?: boolean } = {};
    if (el.getAttribute('aria-expanded') !== 'true' || !openOptions(el).length) press(el);
    const hit = await pickOpen(el, value, purpose, 2000, seen);
    if (hit) return hit.label;
    // It showed its choices, and this is not one of them.
    if (seen.any || el.getAttribute('aria-expanded') !== 'false') break;
  }
  closeList(el);
  return null;
}

/**
 * The choices custom dropdowns offer, read by opening each and closing it
 * again (nothing is picked), so the AI can answer from the real list.
 * Workday's prompts search instead of listing, and are left out.
 */
export async function peekOptions(fields: Field[], wait_ = 900): Promise<Record<string, string[]>> {
  const out: Record<string, string[]> = {};
  for (const f of fields) {
    if ((f.kind !== 'listbox' && f.kind !== 'combobox') || isWorkdayPrompt(f.el)) continue;
    focusField(f.el);
    if (f.kind === 'combobox') {
      typeSearch(f.el as HTMLInputElement, '');
      arrowDown(f.el);
    } else press(f.el);
    let labels: string[] = [];
    for (let t = 0; t < wait_ && !labels.length; t += 60) {
      await wait(60);
      labels = openOptions(f.el).map((o) => o.label).filter((l) => l && !/^(loading|searching)\b/i.test(l) && !isPlaceholderOption(l));
    }
    closeList(f.el);
    f.el.blur?.();
    if (labels.length) out[f.id] = [...new Set(labels)].slice(0, 120);
    await wait(60);
  }
  return out;
}

export function base64ToFile(b64: string, name: string): File {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new File([bytes], name, { type: 'application/pdf' });
}

export function attachFile(input: HTMLInputElement, file: File) {
  const dt = new DataTransfer();
  dt.items.add(file);
  input.files = dt.files;
  input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
  input.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
}

const UPLOAD_ERR = /upload|file|format|size|invalid|failed|unsupported|rejected|error|could not|unable/i;

const UPLOAD_BOX = '[data-automation-id^="formField-"], [data-automation-id="file-upload-drop-zone"], [data-automation-id="resumeSection"], fieldset, .field, .application-field, [class*="upload" i], [class*="dropzone" i], [class*="attachment" i]';
const UPLOAD_ITEM = '[data-automation-id="file-upload-item-name"], [data-automation-id="file-upload-item"], [class*="file-name" i], [class*="filename" i], [class*="attachment-name" i], [data-testid*="file-name" i], .chosen, #resume_filename';
const FILE_EXT_RE = /\b([a-z0-9][a-z0-9_. -]{1,80}\.(?:pdf|docx?|rtf))\b/i;

/**
 * Returns the filename of an already-attached file for this file input,
 * inspecting both `input.files` and ATS DOM attachment pills (Workday,
 * Greenhouse, iCIMS, Ashby, Lever) so carried-over resumes are not uploaded twice.
 */
function uploadBoxOf(input: HTMLInputElement): HTMLElement | null {
  let n: Element | null = input;
  for (let i = 0; n && i < 6; i++, n = parentOf(n)) {
    if (n instanceof HTMLElement && n.matches(UPLOAD_BOX)) return n;
  }
  const p = parentOf(input);
  return p instanceof HTMLElement ? p : input.parentElement;
}

export function uploadedFileName(input: HTMLInputElement): string {
  const direct = input.files?.[0]?.name?.trim();
  if (direct) return direct;
  const box = uploadBoxOf(input);
  if (!box) return '';
  for (const item of deepQueryAll<HTMLElement>(box, UPLOAD_ITEM)) {
    if (isHidden(item)) continue;
    const t = (item.textContent ?? '').replace(/\s+/g, ' ').trim();
    const m = FILE_EXT_RE.exec(t);
    if (m?.[1]) return m[1];
    if (item.matches('[data-automation-id="file-upload-item"], [data-automation-id="file-upload-item-name"]') && t) return t.slice(0, 120);
  }
  // Fallback: a visible remove/delete/replace control alongside a rendered filename in the upload container.
  const hasRemove = deepQueryAll<HTMLElement>(box, 'button[aria-label*="remove" i], button[aria-label*="delete" i], [data-automation-id*="delete" i], [class*="remove" i], [class*="delete" i]').length > 0;
  if (hasRemove) {
    const m = FILE_EXT_RE.exec(box.textContent ?? '');
    if (m?.[1]) return m[1];
  }
  return '';
}

/**
 * Verifies that an ATS accepted an attached file: no inline upload error
 * appeared, and either input.files still holds the file or the widget shows
 * an uploaded attachment pill/filename.
 */
export async function verifyFileUpload(input: HTMLInputElement, fileName: string, maxWait = 4000): Promise<{ ok: boolean; note?: string }> {
  // Dropzones (React Dropzone, Greenhouse, Ashby, Workday) often clear the input at once and
  // show the file's name, or an error, only when their upload ends: watch for either a while.
  const box = uploadBoxOf(input);
  const rejected = () => {
    if (!box) return false;
    for (const err of deepQueryAll<HTMLElement>(box, '[role="alert"], [data-automation-id*="error" i], [class*="error" i]')) {
      if (isHidden(err)) continue;
      const t = (err.textContent ?? '').trim();
      if (t && UPLOAD_ERR.test(t)) return true;
    }
    return false;
  };
  const shown = () => {
    if (uploadedFileName(input)) return true;
    if (!box) return false;
    return !!fileName && (box.textContent ?? '').toLowerCase().includes(fileName.toLowerCase());
  };
  const uploading = () => !!box?.querySelector('[role="progressbar"], [aria-busy="true"], [class*="uploading" i], [class*="spinner" i], [class*="progress" i], [class*="loading" i]');
  const start = Date.now();
  for (let first = true; ; first = false) {
    await wait(first ? 80 : 120);
    if (rejected()) return { ok: false, note: 'the site rejected the file: attach it yourself' };
    if (shown() && !uploading()) return { ok: true };
    // A plain file box keeps the file and shows no upload of its own: done.
    if (input.files && input.files.length > 0 && !uploading() && Date.now() - start >= 150) return { ok: true };
    if (Date.now() - start >= maxWait) break;
  }
  if (shown() || (input.files && input.files.length > 0)) return { ok: true };
  // A slow connection: the site took the file and is still sending it.
  if (uploading()) return { ok: false, note: 'still uploading: check that the file shows before you submit' };
  return { ok: false, note: 'the site did not accept the file: attach it yourself' };
}

// Text boxes that suggest places as you type (Lever's location, SmartRecruiters <spl-autocomplete>, Google Places): a suggestion must be picked.
const SUGGESTING = new Set<FieldPurpose>(['location', 'city', 'exp_location', 'address']);
const SUGGESTIONS = '[role="option"], spl-autocomplete-option, spl-select-option, spl-option, .dropdown-location, [class*="suggestion"] li, [class*="suggestion-item"], [class*="autocomplete"] li, [class*="results"]:not([class*="no-results"]):not([class*="loading"]) > div, .pac-item';
// "Loading...", "No results": what a list shows instead of suggestions.
const NOT_A_SUGGESTION = /loading|no-results|empty|spinner/i;

/** Suggestions showing beside a text box (across shadow roots, in its field, or Google's/portal list at the end of the page). */
function suggestionsNear(el: HTMLElement): (Option & { node: HTMLElement })[] {
  const scopes: ParentNode[] = [];
  let n: Element | null = parentOf(el);
  for (let i = 0; n && i < 5; i++, n = parentOf(n)) scopes.push(n);
  scopes.push(...el.ownerDocument.querySelectorAll('.pac-container, spl-popover, spl-dropdown'));
  for (const scope of scopes) {
    const nodes = deepQueryAll<HTMLElement>(scope, SUGGESTIONS).filter((o) => {
      if (o === el || o.contains(el) || isHidden(o)) return false;
      const lbl = slottedText(o);
      return !!lbl
        && !NOT_A_SUGGESTION.test(`${typeof o.className === 'string' ? o.className : ''} ${typeof o.parentElement?.className === 'string' ? o.parentElement.className : ''}`)
        && !/^(loading|searching)\b/i.test(lbl);
    });
    if (nodes.length) return nodes.map((node) => ({ label: slottedText(node), value: node.getAttribute('value') ?? '', node }));
  }
  return [];
}

/**
 * Whether a text box suggests as you type (so a suggestion must be
 * picked): it says so (aria), or its name, shadow host (`<spl-autocomplete>`), or the list beside it does.
 * Plain boxes are filled at once instead of waiting for a list.
 */
export function looksSuggesting(el: HTMLInputElement): boolean {
  if (el.getAttribute('aria-autocomplete') || el.getAttribute('role') === 'combobox' || el.getAttribute('aria-haspopup')) return true;
  const host = hostOf(el);
  const hostInfo = host ? `${host.localName} ${host.className} ${host.id} ${host.getAttribute('data-test') ?? ''} ${host.getAttribute('aria-autocomplete') ?? ''}` : '';
  if (/location|autocomplete|typeahead|places|suggest|geo/i.test(`${el.className} ${el.id} ${el.name} ${el.getAttribute('data-qa') ?? ''} ${hostInfo}`)) return true;
  // A list in the box's own wrapper (one holding no other field), as Lever or SmartRecruiters has.
  let n: Element | null = parentOf(el);
  for (let i = 0; n && i < 4 && n.querySelectorAll('input, select, textarea').length <= 1; i++, n = parentOf(n)) {
    if (n.querySelector('[class*="dropdown"], [class*="autocomplete"], [class*="suggest"], [class*="results"], [role="listbox"], spl-autocomplete-option, spl-popover')) return true;
  }
  return !!el.ownerDocument.querySelector('.pac-container');
}

/** Types into a suggesting box and picks the suggestion that means value; null when none shows. */
async function pickSuggestion(el: HTMLInputElement, value: string, purpose: FieldPurpose | null): Promise<string | null> {
  focusField(el);
  // Search with "City, State" when available (falling back to "City" if empty) so we don't pick Arlington, VA for Arlington, TX.
  const parts = value.split(',').map((p) => p.trim()).filter(Boolean);
  const fullQuery = parts.length >= 2 && purpose !== 'address' ? `${parts[0]}, ${parts[1]}` : value;
  const shortQuery = parts[0] ?? value;
  let search = fullQuery;
  const hasRegion = parts.length >= 2 && purpose !== 'address';
  typeSearch(el, search);
  arrowDown(el);
  for (let i = 0; i < 40; i++) {
    await wait(i === 0 ? 50 : 100);
    const found = suggestionsNear(el);
    // If "City, State" returned nothing after ~1s, retry with just "City".
    if (!found.length && i === 10 && search !== shortQuery) {
      search = shortQuery;
      typeSearch(el, search);
    } else if (!found.length && i === 20) {
      typeSearch(el, search);
    }
    if (!found.length) continue;
    // Never let loose pick a conflicting state/province when value specified one.
    const loose = isProperName(purpose) || hasRegion ? undefined : found.find((o) => norm(o.label).startsWith(norm(shortQuery)));
    const hit = (matchOption(found, value, purpose) ?? loose) as (Option & { node: HTMLElement }) | null;
    // The list may still be filling in: keep looking until time runs out.
    if (!hit) continue;
    press(hit.node);
    await wait(60);
    return el.value.trim() || hit.label;
  }
  return null;
}

/**
 * Enters one value into a field of any kind and records the outcome in
 * res. A field that already holds something is left alone unless
 * overwrite (the user approved this value for it). Checkboxes take
 * several choices separated by " | ".
 */
export async function enterValue(f: Field, purpose: FieldPurpose | null, value: string, res: FillResult, overwrite = false) {
  switch (f.kind) {
    case 'text':
    case 'textarea': {
      if (isRichText(f.el)) {
        value = firstChoice(value);
        const had = (f.el.textContent ?? '').trim();
        if (had && (!overwrite || had === value)) {
          res.status = 'already';
          res.value = had;
          return;
        }
        if (setRichText(f.el, value)) {
          res.status = 'filled';
          res.value = value;
        } else {
          res.status = 'review';
          res.note = 'this editor did not take the text: paste it yourself';
        }
        return;
      }
      const el = f.el as HTMLInputElement;
      // A typed answer never starts or ends with a space (Workable's ' 2 weeks', #423).
      value = firstChoice(value).trim();
      if (el.value.trim() && (!overwrite || el.value === value) && !(purpose === 'phone' && DIAL_CODE_ONLY.test(el.value.trim()))) {
        res.status = 'already';
        res.value = el.value;
        return;
      }
      if (purpose && SUGGESTING.has(purpose) && f.kind === 'text' && looksSuggesting(el)) {
        const picked = await pickSuggestion(el, value, purpose);
        if (picked) {
          res.status = 'filled';
          res.value = picked;
          return;
        }
      }
      const shaped = formatFor(el, value, purpose);
      if (shaped == null) {
        res.status = 'review';
        res.note = `enter it yourself ("${value}" doesn't fit this field)`;
        return;
      }
      const dateBox = takesDate(el);
      setNativeValue(el, shaped);
      // Controlled React inputs (e.g. Duolingo) can clear the box when blur fires synchronously before
      // React flushes the input state update: retry with a brief settle before change/blur.
      if (!el.value.trim()) {
        setNativeValue(el, shaped, false);
        await wait(40);
        el.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
        el.dispatchEvent(new Event('blur', { bubbles: true, composed: true }));
      }
      // A date box with a calendar behind it (Workable's) drops what is typed until it has been opened.
      if (dateBox) {
        await wait(60);
        if (!el.value.trim()) {
          press(el);
          await wait(300);
          // Opened, it can turn into a native date box (Paylocity's), which takes only ISO dates.
          setNativeValue(el, (el.type === 'date' && formatFor(el, value, purpose)) || shaped, false);
          await wait(80);
          el.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
          el.dispatchEvent(new Event('blur', { bubbles: true, composed: true }));
          await wait(60);
        }
      }
      // Date part boxes (Workday's month and year) also listen for the digits being typed.
      if (el.getAttribute('role') === 'spinbutton') {
        for (const key of shaped) for (const type of ['keydown', 'keypress', 'keyup']) el.dispatchEvent(new KeyboardEvent(type, { key, code: /\d/.test(key) ? `Digit${key}` : key, bubbles: true }));
      }
      // The page may refuse a value (a date box, a mask): check it took.
      if (!el.value.trim()) {
        res.status = 'review';
        res.note = `the form didn't accept "${shaped}"`;
        return;
      }
      // Check if the site's own validation rejected the value (e.g. SmartRecruiters X/Twitter handle vs URL, #326).
      const fieldError = (input: HTMLInputElement): string => {
        const invalid = input.getAttribute('aria-invalid') === 'true' || (input.getRootNode() instanceof ShadowRoot && ((input.getRootNode() as ShadowRoot).host as HTMLElement | null)?.getAttribute('aria-invalid') === 'true');
        if (!invalid) return '';
        const errId = input.getAttribute('aria-errormessage') || input.getAttribute('aria-describedby') || '';
        for (const id of errId.split(/\s+/).filter(Boolean)) {
          const msg = (scopeOf(input).getElementById(id) ?? input.ownerDocument.getElementById(id))?.textContent?.trim();
          if (msg) return msg;
        }
        const host = input.getRootNode() instanceof ShadowRoot ? (input.getRootNode() as ShadowRoot).host : input;
        const box = host.closest('.field, .form-field, [class*="field" i], [class*="input" i]') ?? host.parentElement;
        const alert = box?.querySelector<HTMLElement>('[role="alert"], [class*="error" i], [class*="invalid" i]');
        return (alert && !isHidden(alert) ? alert.textContent?.trim() : '') || 'the form rejected this value';
      };
      if (purpose === 'twitter' || el.getAttribute('aria-invalid') === 'true') await wait(30);
      let errMsg = fieldError(el);
      if (errMsg && purpose === 'twitter') {
        const alt = /^https?:\/\//i.test(shaped)
          ? shaped.replace(/^https?:\/\/(?:www\.)?(?:x\.com|twitter\.com)\//i, '').replace(/\/.*$/, '')
          : `https://x.com/${shaped.replace(/^@/, '')}`;
        if (alt && alt !== shaped) {
          setNativeValue(el, alt);
          await wait(40);
          errMsg = fieldError(el);
        }
      }
      if (errMsg) {
        res.status = 'review';
        res.note = errMsg.slice(0, 140);
        res.value = el.value;
        return;
      }
      res.status = 'filled';
      res.value = el.value;
      return;
    }
    case 'combobox': {
      const el = f.el as HTMLInputElement;
      const shown = comboboxChoice(el);
      if (shown && (!overwrite || alternatives(value).some((alt) => norm(shown) === norm(alt)))) {
        res.status = 'already';
        res.value = shown;
        return;
      }
      const got = await fillCombobox(el, value, purpose);
      res.status = got ? 'filled' : 'review';
      res.value = got ?? value;
      if (!got) res.note = 'pick the matching option';
      else if ((purpose === 'edu_school' || purpose === 'school') && /^other\b/i.test(got) && !/^other\b/i.test(value)) {
        res.status = 'review';
        res.note = `"${firstChoice(value)}" is not in the list, so Wera chose Other: type the school in the box that appears`;
      }
      return;
    }
    case 'listbox': {
      const shown = listboxValue(f.el);
      if (shown && (!overwrite || norm(shown) === norm(value))) {
        res.status = 'already';
        res.value = shown;
        return;
      }
      const got = await fillListbox(f.el, value, purpose);
      res.status = got ? 'filled' : 'review';
      res.value = got ?? value;
      if (!got) res.note = 'pick the matching option';
      return;
    }
    case 'select': {
      const sel = f.el as HTMLSelectElement;
      const hit = matchOption(f.options, value, purpose);
      if (sel.value && sel.selectedIndex > 0 && (!overwrite || hit?.value === sel.value)) {
        res.status = 'already';
        res.value = sel.options[sel.selectedIndex]?.textContent?.trim() ?? sel.value;
        return;
      }
      if (!hit) {
        res.status = 'review';
        res.note = `no option matches "${value}"`;
        return;
      }
      setNativeValue(sel, hit.value);
      res.status = 'filled';
      res.value = hit.label;
      return;
    }
    case 'radio':
    case 'checkboxes':
    case 'buttons': {
      const chosen = (o: Option) => (f.kind === 'buttons' ? isPressed(o.el!) : o.el instanceof HTMLInputElement ? o.el.checked : ariaChecked(o.el!));
      const wanted = f.kind === 'checkboxes' ? choicesOf(value, purpose) : [value];
      const hits = wanted.map((w) => matchOption(f.options, w, purpose)).filter((o): o is Option => o != null);
      if (f.options.some(chosen) && (!overwrite || (hits.length > 0 && hits.every(chosen)))) {
        res.status = 'already';
        res.value = f.options.filter(chosen).map((o) => o.label).join(' | ');
        return;
      }
      if (!hits.length) {
        res.status = 'review';
        res.note = `no choice matches "${value}"`;
        return;
      }
      for (const hit of hits) {
        if (chosen(hit)) continue;
        if (f.kind === 'buttons' || !(hit.el instanceof HTMLInputElement)) {
          const target = hit.el!.shadowRoot?.querySelector<HTMLElement>('button, [role="button"]') ?? hit.el!;
          press(target);
        } else check(hit.el);
      }
      res.status = 'filled';
      res.value = hits.map((o) => o.label).join(' | ');
      return;
    }
    case 'checkbox': {
      // A lone box ("I am willing to relocate"): ticked for yes, left alone for no.
      const box = f.el;
      const on = () => (box instanceof HTMLInputElement ? box.checked : ariaChecked(box));
      if (on()) {
        res.status = 'already';
        res.value = 'yes';
        return;
      }
      if (norm(firstChoice(value)) !== 'yes') return;
      if (box instanceof HTMLInputElement) check(box);
      else press(box);
      if (!on()) {
        res.status = 'review';
        res.note = 'tick it yourself';
        return;
      }
      res.status = 'filled';
      res.value = 'yes';
      return;
    }
    default:
      return;
  }
}

/**
 * Text into a rich-text editor the way typing does (editors such as Quill, ProseMirror and
 * Draft.js keep their own model and ignore a changed DOM): select what is there, insert, and check.
 */
export function setRichText(el: HTMLElement, text: string): boolean {
  const doc = el.ownerDocument;
  el.focus?.();
  const sel = doc.getSelection?.();
  if (sel) {
    const range = doc.createRange();
    range.selectNodeContents(el);
    sel.removeAllRanges();
    sel.addRange(range);
  }
  let done: boolean;
  try {
    done = typeof doc.execCommand === 'function' && doc.execCommand('insertText', false, text);
  } catch {
    done = false;
  }
  const head = text.trim().slice(0, 30);
  if (!done || !(el.textContent ?? '').includes(head)) {
    el.textContent = text;
    el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
  }
  el.dispatchEvent(new Event('change', { bubbles: true }));
  el.dispatchEvent(new Event('blur', { bubbles: true }));
  return (el.textContent ?? '').includes(head);
}

/** Puts text into one field (an AI-drafted answer or a cover letter). */
export function insertText(el: HTMLElement | null, text: string): boolean {
  if (el && isRichText(el)) {
    const ok = setRichText(el, text);
    if (ok) mark(el, 'filled');
    return ok;
  }
  if (!el || !(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) return false;
  setNativeValue(el, text);
  mark(el, 'filled');
  return true;
}
