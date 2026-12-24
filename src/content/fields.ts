// Finds the fillable fields of an application form and the human label of
// each, the way a person reading the page would.

// listbox: a dropdown that is not a <select> (Workday's buttons, MUI); buttons: a Yes/No button pair (Ashby).
export type FieldKind = 'text' | 'textarea' | 'select' | 'radio' | 'checkbox' | 'checkboxes' | 'file' | 'combobox' | 'listbox' | 'buttons';

export interface Option {
  label: string;
  value: string;
  el?: HTMLElement;
}

export interface Field {
  id: string;
  kind: FieldKind;
  /** What a person reads as its label: nothing hidden, and nothing aimed at AI tools. */
  label: string;
  /** name, id and autocomplete hints, lowercased. */
  hints: string;
  autocomplete: string;
  inputType: string;
  required: boolean;
  el: HTMLElement;
  options: Option[];
  /** The repeating section it sits in (a job or school block), if any. */
  section?: Block | null;
  /** The field is itself a trap: Wera leaves it to the user. */
  trap?: Trap;
  /** What its label said to AI tools, taken out of the label above. */
  said?: Trap[];
}

import { labelTrap, decoyName, scrub, type Trap } from '../shared/traps';
import { sectionOf, type Block } from './entries';
import { boxConcealed, boxOutOfReach, outOfSight, textConcealed } from './hidden';

const ID_ATTR = 'data-wera-id';
let seq = 0;

function idFor(el: Element, readonly = false): string {
  let id = el.getAttribute(ID_ATTR);
  if (!id) {
    if (readonly) return '';
    id = `w${++seq}`;
    el.setAttribute(ID_ATTR, id);
  }
  return id;
}

/** The root and every open shadow root inside it (web-component forms such as SmartRecruiters'). */
/**
 * A closed shadow root (Oracle Redwood, enterprise web components), which the extension may open:
 * chrome.dom.openOrClosedShadowRoot in Chrome, the element's own openOrClosedShadowRoot in Firefox.
 * Only custom elements and the few built-ins that can host one; Chrome throws for the rest (an SVG icon).
 */
function closedRoot(el: Element): ShadowRoot | null {
  if (!(el instanceof HTMLElement) || !(el.localName.includes('-') || SHADOW_HOSTS.has(el.localName))) return null;
  try {
    return (globalThis as { chrome?: { dom?: { openOrClosedShadowRoot?: (e: HTMLElement) => ShadowRoot | null } } }).chrome?.dom?.openOrClosedShadowRoot?.(el)
      ?? (el as HTMLElement & { openOrClosedShadowRoot?: ShadowRoot | null }).openOrClosedShadowRoot ?? null;
  } catch {
    return null;
  }
}
const SHADOW_HOSTS = new Set(['article', 'aside', 'blockquote', 'body', 'div', 'footer', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'main', 'nav', 'p', 'section', 'span']);

export function allRoots(root: ParentNode): ParentNode[] {
  const out: ParentNode[] = [root];
  for (let i = 0; i < out.length; i++) {
    for (const el of out[i]!.querySelectorAll('*')) {
      // Wera's own panel and button are no part of the page (their roots are open in test builds).
      if (el.localName.startsWith('wera-')) continue;
      const sr = el.shadowRoot ?? closedRoot(el);
      if (sr) out.push(sr);
    }
  }
  return out;
}

/** querySelectorAll across the root and its open shadow roots, in order. */
export function deepQueryAll<T extends Element = Element>(root: ParentNode, selector: string): T[] {
  return allRoots(root).flatMap((r) => [...r.querySelectorAll<T>(selector)]);
}

/** The document or shadow root an element lives in: where its label and ids are. */
export function scopeOf(el: Element): Document | ShadowRoot {
  const r = el.getRootNode();
  return r instanceof ShadowRoot ? r : el.ownerDocument;
}

export function byId(root: ParentNode, id: string): HTMLElement | null {
  return deepQueryAll<HTMLElement>(root, `[${ID_ATTR}="${CSS.escape(id)}"]`)[0] ?? null;
}

/** Whitespace collapsed. */
function clean(s: string | null | undefined): string {
  return (s ?? '').replace(/\s+/g, ' ').trim();
}

/** A required marker at the end of a label: "*", "✱", "(required)". */
const MARKER = /(\s*(\*|✱|\(required\)))+\s*$/i;

/** Text that is nothing but a required marker. */
const REQUIRED_ONLY = /^\s*(\*|✱|\(required\))\s*$/i;

/** A label without its required marker. */
export function stripMarker(label: string): string {
  return label.replace(MARKER, '').trim();
}

// Never part of a label: the controls themselves, scripts, and what screen readers skip.
const NOT_LABEL = new Set(['INPUT', 'SELECT', 'TEXTAREA', 'OPTION', 'SCRIPT', 'STYLE', 'BUTTON', 'SVG', 'TEMPLATE', 'NOSCRIPT']);

/**
 * The text a person reads in el: hidden parts (a "Loading..." or "No
 * results" message, an upload's status) and controls left out. For a
 * radio group (groupName), the options' own labels are left out too.
 */
function textOf(el: Element | null, groupName?: string): string {
  if (!el) return '';
  const view = el.ownerDocument.defaultView;
  const scope = scopeOf(el);
  const optionLabels = new Set<Element>();
  if (groupName) {
    for (const i of scope.querySelectorAll<HTMLInputElement>(`input[name="${CSS.escape(groupName)}"]`)) {
      const l = i.closest('label') ?? (i.id ? scope.querySelector(`label[for="${CSS.escape(i.id)}"]`) : null);
      if (l) optionLabels.add(l);
    }
  }
  const out: string[] = [];
  const walk = (n: Node) => {
    if (n.nodeType === Node.TEXT_NODE) {
      // Read at the text itself: a parent's "font-size: 0" is a layout trick its children undo.
      const p = n.parentElement;
      if (!p || !view || !textConcealed(p, view.getComputedStyle(p))) out.push(n.textContent ?? '');
      return;
    }
    if (n.nodeType !== Node.ELEMENT_NODE) return;
    const e = n as HTMLElement;
    // A required marker drawn for the eye ("*" hidden from screen readers) or said only to them
    // ("(required)" off-screen) still marks the field required (Personio, #423).
    const marker = () => {
      const t = e.textContent ?? '';
      if (REQUIRED_ONLY.test(t)) out.push(` ${t.trim()}`);
    };
    if (NOT_LABEL.has(e.tagName.toUpperCase()) || optionLabels.has(e)) return;
    if (e.hidden || e.getAttribute('aria-hidden') === 'true') return marker();
    if (e.matches(`[role="radio"], [role="option"], [role="listbox"], [role="button"], spl-button, ${LISTBOX}`)) return;
    const style = view?.getComputedStyle(e);
    if (style && boxConcealed(style)) return marker();
    for (const c of e.childNodes) walk(c);
    // Blocks read as separate words ("Phone" + "Required" is not "PhoneRequired").
    if (style && style.display !== 'inline' && style.display !== '') out.push(' ');
  };
  walk(el);
  return clean(out.join(''));
}

/** Hidden by the page (not just off-screen). File inputs are often hidden behind a drop zone, so callers skip this check for them. */
export function isHidden(el: Element): boolean {
  for (let n: Element | null = el; n; n = n.parentElement ?? (n.parentNode instanceof ShadowRoot ? n.parentNode.host : null)) {
    if ((n as HTMLElement).hidden || n.getAttribute('aria-hidden') === 'true' || (n.tagName === 'DIALOG' && !n.hasAttribute('open'))) return true;
    const style = n.ownerDocument.defaultView?.getComputedStyle(n);
    if (style && (style.display === 'none' || style.visibility === 'hidden')) return true;
  }
  return false;
}

const CONTROLS = 'input, select, textarea';
// Dropdowns built from other elements; ones wrapping a real input are left to it.
const LISTBOX = 'button[aria-haspopup="listbox"], [role="combobox"]:not(input):not(select), [role="button"][aria-haspopup="listbox"]';
const FIELDS = `${CONTROLS}, ${LISTBOX}`;

/** The nearest ancestor (up to 5 levels, crossing shadow roots) holding only this control (or its radio group), so its text is this field's label. */
function wrapper(el: Element, groupName?: string): Element | null {
  const groupSize = groupName ? scopeOf(el).querySelectorAll(`input[name="${CSS.escape(groupName)}"]`).length : 1;
  let best: Element | null = null;
  let n = parentOf(el);
  for (let i = 0; n && i < 6; i++, n = parentOf(n)) {
    const controls = [...n.querySelectorAll(FIELDS)].filter((c) => (c as HTMLInputElement).type !== 'hidden' && !isWrappingListbox(c));
    const members = groupName ? controls.filter((c) => (c as HTMLInputElement).name === groupName).length : 1;
    const others = controls.filter((c) => (groupName ? (c as HTMLInputElement).name !== groupName : c !== el));
    if (others.length > 0) break;
    best = n;
    // Stop at a field container, once it holds the whole radio group.
    if ((n.tagName === 'FIELDSET' || n.tagName === 'LI') && members >= groupSize) break;
  }
  return best;
}

/** The text of the elements an aria-labelledby names (they may be hidden themselves: ARIA allows it). */
function labelledBy(scope: Document | ShadowRoot, ids: string | null): string {
  if (!ids) return '';
  return clean(ids.split(/\s+/).map((i) => {
    const el = scope.getElementById(i);
    return textOf(el) || clean(el?.textContent);
  }).join(' '));
}

/** A question's title over a group of choices: its legend, a label of the group itself (Ashby), or its ARIA name. */
function groupTitle(group: Element): string {
  const scope = scopeOf(group);
  const legend = group.querySelector(':scope > legend') ?? (group.tagName === 'FIELDSET' ? group.querySelector('legend') : null);
  if (legend && textOf(legend)) return textOf(legend);
  // Not any option's label: one with no control in it that points at none inside the group.
  const title = [...group.querySelectorAll<HTMLLabelElement>(':scope > label')]
    .find((l) => !l.querySelector(CONTROLS) && !(l.htmlFor && group.querySelector(`#${CSS.escape(l.htmlFor)}`)));
  if (title && textOf(title)) return textOf(title);
  return labelledBy(scope, group.getAttribute('aria-labelledby')) || clean(group.getAttribute('aria-label'));
}

/** The block of choices a nameless radio belongs to on a page that marks no group (Gem): the nearest with another radio and nothing else. */
function radioBlock(el: HTMLElement): Element | null {
  for (let n = parentOf(el), i = 0; n && i < 5; i++, n = parentOf(n)) {
    const controls = [...n.querySelectorAll<HTMLInputElement>(FIELDS)].filter((c) => c.type !== 'hidden');
    if (controls.some((c) => c.type !== 'radio' || c.name)) return null;
    if (controls.length > 1) return n;
  }
  return null;
}

/** What is written before a block of choices, in the part of the page that holds only them. */
function textBefore(block: Element): string {
  const own = block.querySelectorAll(FIELDS).length;
  for (let n: Element | null = block, i = 0; n && i < 5; i++, n = parentOf(n)) {
    if (n.querySelectorAll(FIELDS).length > own) return '';
    const before: string[] = [];
    for (let s = n.previousElementSibling; s && !s.querySelector(FIELDS) && !s.matches(FIELDS); s = s.previousElementSibling) before.unshift(textOf(s));
    const said = clean(before.join(' '));
    if (said) return said;
  }
  return '';
}

// What an upload's button says, not what it takes.
const UPLOAD_WORDS = /^(attach|upload|browse|(upload|choose|select|add)( a)? files?( or drop it here)?|drop .*|drag .*|click to upload.*)$/i;
// What an upload's own text adds about the files it takes: "10MB size limit"
// (SmartRecruiters), "(max 5 MB)", "PDF, DOCX".
const UPLOAD_HINT = /\s*\(?\s*((max(imum)?\.?|up to|limit:?)\s*)?(file\s+)?(size:?\s*)?\d+(\.\d+)?\s*[kmg]b\b.*$|\s*\(?\s*\.?(pdf|docx?|rtf|odt|txt)\b.*$/i;
/** Only what any upload's button says (a size or format hint aside): the field's name is elsewhere. */
const bareUpload = (s: string) => UPLOAD_WORDS.test(s.trim().replace(UPLOAD_HINT, '').trim());

// What a lone tick box says that means nothing without the question over it...
const BARE_ANSWER = /^(yes|no|ok|okay|true)\.?$/i;
// ...and what it says that is only its answer to the statement over it.
const BARE_ASSENT = /^(i agree|agree|i understand|understood|i confirm|confirm|acknowledged?|i acknowledge)\.?$/i;

/** The text over a control in the block that holds only it, without its own label. */
function textOver(el: HTMLElement, own: string): string {
  for (let n: Element | null = parentOf(el), i = 0; n && i < 7; i++, n = parentOf(n)) {
    if (n.querySelectorAll(FIELDS).length > 1) break;
    const t = textOf(n);
    if (own && t.endsWith(own) && t.length > own.length + 8) return t.slice(0, -own.length).trim();
    if (t.length > 3 && t !== own && (!own || !t.endsWith(own))) return t;
  }
  return '';
}

/** The element around one, across a web component's edge. */
export const parentOf = (el: Element): Element | null => el.parentElement ?? (el.getRootNode() instanceof ShadowRoot ? (el.getRootNode() as ShadowRoot).host : null);

/** The shadow host wrapping a control inside a web component (e.g. SmartRecruiters `<spl-input>`), if any. */
export function hostOf(el: Element): HTMLElement | null {
  const r = el.getRootNode();
  return r instanceof ShadowRoot && r.host instanceof HTMLElement ? r.host : null;
}

/** Attribute hints from a shadow host (`formcontrolname`, `data-test`, `name`, `id`, tag name). */
export function hostHints(el: Element): string {
  const host = hostOf(el);
  if (!host) return '';
  return clean([
    host.localName,
    host.getAttribute('name'),
    host.id,
    host.getAttribute('formcontrolname'),
    host.getAttribute('data-test'),
    host.getAttribute('data-testid'),
    host.getAttribute('data-qa'),
    host.getAttribute('data-automation-id'),
  ].filter(Boolean).join(' ')).toLowerCase();
}

/** A field's label as the page shows it, required marker ("*") included. */
function rawLabel(el: HTMLElement, groupName?: string): string {
  const raw = labelText(el, groupName);
  const type = (el as HTMLInputElement).type;
  if (groupName) return raw;
  if (type === 'file') {
    const bare = !raw.trim() || bareUpload(raw);
    const group = bare ? el.closest('[role="group"], fieldset') : null;
    const shown = bare ? (group && groupTitle(group)) || textOver(el, raw) || raw : raw;
    const name = shown.replace(UPLOAD_NOISE, '').trim();
    // "Please attach your cover letter" is all the name it has.
    return name && !/^(please|kindly)$/i.test(name) ? name : shown;
  }
  // Nothing near it says: the text over the block it sits in.
  if (!raw.trim()) return textOver(el, '').slice(0, 300);
  if (type === 'checkbox' && BARE_ANSWER.test(raw.trim())) return textOver(el, raw) || raw;
  if (type === 'checkbox' && BARE_ASSENT.test(raw.trim())) {
    const over = textOver(el, raw);
    return over ? `${over} ${raw}` : raw;
  }
  return raw;
}

// What an upload's label adds to its name: "Resume/CV* Accepted file types: pdf, doc", "Resume/CV ✱ ATTACH RESUME/CV".
const UPLOAD_NOISE = /\s*(accepted file types?\b.*|attach\s+(your\s+)?(resume|cv|cover).*|(upload|attach|browse)( a)?( file)?\s*|(max|maximum)\.? (file )?size.*|click to upload.*|drop or select.*|drag and drop.*|total \d+ files? selected.*|the r[eé]sum[eé] will be .*)$/i;
// What a screen reader is told about a widget in place of a name: the label beside it says what it asks.
const NO_NAME = /^(select|search|choose|choose one|textbox|combobox|dropdown|input|text|field)(\.{3}|…)?$/i;

function labelText(el: HTMLElement, groupName?: string): string {
  const scope = scopeOf(el);
  const by = labelledBy(scope, el.getAttribute('aria-labelledby'));
  if (by) return by;
  if (groupName) {
    // The nearest group with a title (a fieldset's legend may sit outside an untitled inner group).
    const GROUP = 'fieldset, [role="radiogroup"], [role="group"]';
    for (let g = el.closest(GROUP), i = 0; g && i < 3; g = g.parentElement?.closest(GROUP) ?? null, i++) {
      const title = groupTitle(g);
      if (title) return title;
    }
  } else {
    if (el.id) {
      const l = scope.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (l && textOf(l)) return textOf(l);
    }
    // A label tied to its box only by its own id ("crc-label-rec-form_123" for "rec-form_123", Zoho Recruit).
    const name = (el as HTMLInputElement).name;
    if (name && name.length >= 6) {
      const l = scope.querySelector(`label[id$="${CSS.escape(name)}"]:not([for])`);
      if (l && textOf(l)) return textOf(l);
    }
    const parentLabel = el.closest('label');
    if (parentLabel && textOf(parentLabel)) return textOf(parentLabel);
    // A date box never shows its placeholder: the text right before it says which date (Breezy's say "Company").
    const before = /^(date|month)$/.test((el as HTMLInputElement).type) ? el.previousElementSibling : null;
    if (before && !before.matches(FIELDS) && !before.querySelector(FIELDS) && clean(before.textContent) && clean(before.textContent).length <= 60) return clean(before.textContent);
    const aria = clean(el.getAttribute('aria-label'));
    if (aria && !NO_NAME.test(aria) && !(bareUpload(aria) && (el as HTMLInputElement).type === 'file')) return aria;
    const host = hostOf(el);
    if (host) {
      const hostBy = labelledBy(scopeOf(host), host.getAttribute('aria-labelledby'));
      if (hostBy) return hostBy;
      const hostLbl = clean(host.getAttribute('label') || host.getAttribute('aria-label'));
      if (hostLbl && !NO_NAME.test(hostLbl)) return hostLbl;
    }
  }
  // A country code picker named only "Search", beside its phone box (Rippling).
  if (!groupName && el.getAttribute('role') === 'combobox' && el.closest('[data-testid*="phone" i][data-testid$="code" i]')) return 'Country code';
  const w = wrapper(el, groupName);
  const wt = textOf(w, groupName);
  if (wt) return wt.slice(0, 300);
  return clean(el.getAttribute('placeholder')) || clean((el as HTMLInputElement).name).replace(/[_\-[\]]+/g, ' ');
}

/** A field's label, the way a person reads it (without the required marker). */
export function labelFor(el: HTMLElement, groupName?: string): string {
  return stripMarker(rawLabel(el, groupName));
}

function optionLabel(input: HTMLInputElement): string {
  if (input.id) {
    const l = scopeOf(input).querySelector(`label[for="${CSS.escape(input.id)}"]`);
    if (l) return textOf(l);
  }
  const parent = input.closest('label');
  if (parent) return textOf(parent);
  const next = input.nextElementSibling;
  return clean(next?.textContent) || clean(input.value);
}

// A label's class that draws its marker in CSS ("_required_f7cvd_91" on Ashby): the text has no "*".
const REQUIRED_CLASS = /(^|[\s_-])required([\s_-]|$)/i;
const OPTIONAL_CLASS = /(^|[\s_-])(not|non|un)-?_?required|optional/i;
const markedByClass = (l: Element) => {
  const c = l.getAttribute('class') ?? '';
  return REQUIRED_CLASS.test(c) && !OPTIONAL_CLASS.test(c);
};

/** Whether the title of the question a control answers is styled as required, up to the block that holds other questions too. */
function titleMarked(el: HTMLElement): boolean {
  const own = el.id ? scopeOf(el).querySelector(`label[for="${CSS.escape(el.id)}"]`) : null;
  if (own && markedByClass(own)) return true;
  const name = (el as HTMLInputElement).name;
  let n: Element | null = el;
  for (let i = 0; n && i < 6; i++, n = parentOf(n)) {
    const others = [...n.querySelectorAll<HTMLInputElement>(FIELDS)].some((c) => c !== el && !el.contains(c) && c.type !== 'hidden' && !(name && c.name === name));
    if (others) return false;
    if ([...n.querySelectorAll(':scope > label, :scope > legend')].some(markedByClass)) return true;
  }
  return false;
}

/** Required by the page, or marked so in its label as shown ("Email *", "Phone ✱", "(required)", a label styled as required). */
function isRequired(el: HTMLElement, raw: string): boolean {
  return (el as HTMLInputElement).required || el.getAttribute('aria-required') === 'true' || MARKER.test(raw) || /\(required\)/i.test(raw) || titleMarked(el);
}

/** A combobox element around a real input (ARIA 1.1 style): the input is the field. */
function isWrappingListbox(el: Element): boolean {
  return el.tagName !== 'INPUT' && el.tagName !== 'SELECT' && el.tagName !== 'TEXTAREA' && !!el.querySelector(CONTROLS);
}

const PLACEHOLDER = /^(select|choose|please (select|choose)|--|pick)|^-\s*none\s*-$/i;

/**
 * Text of a widget or option, including text projected through `<slot>`
 * elements or sitting on the shadow host (e.g. SmartRecruiters `<spl-select-option>`).
 */
export function slottedText(node: HTMLElement): string {
  const direct = clean(node.textContent);
  if (direct) return direct;
  const slots = node.querySelectorAll('slot');
  if (slots.length) {
    const parts: string[] = [];
    for (const s of slots) {
      for (const n of s.assignedNodes({ flatten: true })) {
        const t = clean(n.textContent);
        if (t) parts.push(t);
      }
    }
    if (parts.length) return clean(parts.join(' '));
  }
  const root = node.getRootNode();
  if (root instanceof ShadowRoot && root.host instanceof HTMLElement) {
    const host = root.host;
    return clean(host.textContent) || clean(host.getAttribute('label')) || clean(host.getAttribute('aria-label')) || clean(host.getAttribute('value'));
  }
  return clean(node.getAttribute('label')) || clean(node.getAttribute('aria-label'));
}

/** The value a custom dropdown shows, or '' while it shows its placeholder. */
export function listboxValue(el: HTMLElement): string {
  const t = el instanceof HTMLInputElement ? clean(el.value) : slottedText(el);
  return t && !PLACEHOLDER.test(t) ? t : '';
}

const PRESSED = /(^|[\s_-])(active|selected|checked|pressed)/i;

/** Whether a choice button looks chosen (including custom web-component buttons). */
export function isPressed(b: HTMLElement): boolean {
  const checkOne = (el: HTMLElement) =>
    ['aria-pressed', 'aria-checked', 'aria-selected'].some((a) => el.getAttribute(a) === 'true')
    || ['on', 'active', 'checked', 'selected'].includes((el.getAttribute('data-state') ?? '').toLowerCase())
    || el.getAttribute('data-selected') === 'true'
    || el.getAttribute('data-active') === 'true'
    || el.hasAttribute('selected')
    || PRESSED.test(typeof el.className === 'string' ? el.className : '');
  if (checkOne(b)) return true;
  const inner = b.shadowRoot?.querySelector<HTMLElement>('button, [role="button"]');
  return inner ? checkOne(inner) : false;
}

/** Whether an element is a rich-text editor (a contenteditable box or an ARIA textbox that is no input). */
export function isRichText(el: Element): boolean {
  return el instanceof HTMLElement && !(el instanceof HTMLInputElement) && !(el instanceof HTMLTextAreaElement)
    && (el.isContentEditable || el.getAttribute('contenteditable') === 'true' || el.getAttribute('contenteditable') === '' || el.getAttribute('role') === 'textbox');
}

/** Whether an ARIA checkbox or switch (Radix, MUI, Headless UI) is on. */
export function ariaChecked(el: Element): boolean {
  return el.getAttribute('aria-checked') === 'true' || el.getAttribute('data-state') === 'checked';
}

/** A segmented or pill choice group's look ("Remote / Hybrid / On-site"): not a toolbar of actions. */
const CHOICE_GROUP = /segment|toggle|choice|option|pill|radio|yesno|button-?group|btn-?group|answer/i;
const ACTION_BUTTON = /^(submit|cancel|next|back|previous|continue|save|apply|add|remove|delete|edit|upload|close|done|skip|reset|clear|search|sign in|log in|register|create account|preview|download|share)$/i;
const YES_NO_SET = /^(yes|no|n\/a|not applicable|not sure|unsure|prefer not to say|decline|true|false)$/i;
const KNOWN_CHOICE_SET = /^(remote|hybrid|on-?site|in-?office|full-?time|part-?time|contract|internship|male|female|non-?binary|man|woman|other|prefer not to say|decline to self-?identify)$/i;

function isChoiceButtonEl(el: Element): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (el.tagName === 'BUTTON') return true;
  if (el.getAttribute('role') === 'button' && el.getAttribute('aria-haspopup') !== 'listbox') return true;
  if (el.localName.includes('-') && /button/i.test(el.localName)) return true;
  return false;
}

/**
 * Choice buttons in a row (Ashby's Yes/No, custom role="button" / web-component
 * pill groups, "Remote / Hybrid / On-site", "Yes / No / Prefer not to say"),
 * starting at the row's first button.
 */
function yesNoButtons(button: HTMLElement, readonly = false): Field | null {
  // Skip inner shadow <button> of a custom button host: the host itself is the choice cell.
  const host = hostOf(button);
  if (host && /button/i.test(host.localName)) return null;
  const parent = button.parentElement;
  if (!parent) return null;
  // A button wrapped one level (each in its own span or div) still counts as the row's.
  const unwrap = (c: Element): HTMLElement | null => (isChoiceButtonEl(c) ? c as HTMLElement : c.children.length === 1 && c.firstElementChild && isChoiceButtonEl(c.firstElementChild) ? c.firstElementChild as HTMLElement : null);
  // A hidden input kept beside the buttons carries the answer for the form (Ashby): it is no cell of the row.
  const row = (p: HTMLElement) => [...p.children].filter((c) => !(c instanceof HTMLInputElement && (c.type === 'hidden' || isHidden(c) || c.tabIndex === -1))).map(unwrap);
  let box: HTMLElement = parent;
  let cells = row(box);
  if (cells.some((c) => !c) && parent.parentElement && parent.children.length === 1) {
    box = parent.parentElement;
    cells = row(box);
  }
  if (cells.some((c) => !c)) return null;
  const buttons = cells as HTMLElement[];
  if (buttons[0] !== button || buttons.length < 2 || buttons.length > 12) return null;
  // Checkboxes, switches and radios drawn as buttons are read as what they are.
  if (buttons.some((b) => /^(checkbox|switch|radio|menuitem|tab)$/.test(b.getAttribute('role') ?? ''))) return null;
  const words = buttons.map((b) => slottedText(b) || clean(b.textContent));
  if (words.some((w) => !w || w.length > 50 || ACTION_BUTTON.test(w))) return null;
  const yesNo = buttons.length >= 2 && buttons.length <= 4 && words.some((w) => /^yes$/i.test(w)) && words.some((w) => /^no$/i.test(w)) && words.every((w) => YES_NO_SET.test(w));
  const knownSet = buttons.length >= 2 && buttons.length <= 6 && words.every((w) => KNOWN_CHOICE_SET.test(w));
  const role = box.getAttribute('role') ?? '';
  const looksLikeChoices = role === 'group' || role === 'radiogroup' || CHOICE_GROUP.test(`${typeof box.className === 'string' ? box.className : ''} ${box.getAttribute('data-testid') ?? ''} ${box.getAttribute('data-test') ?? ''}`)
    || buttons.some((b) => b.hasAttribute('aria-pressed') || b.hasAttribute('aria-checked') || b.hasAttribute('aria-selected') || b.hasAttribute('data-state') || b.hasAttribute('data-selected'));
  if (!yesNo && !knownSet && !looksLikeChoices) return null;
  // A cookie or consent banner's buttons are no question of the application.
  if (box.closest('[id*="cookie" i], [class*="cookie" i], [id*="consent" i], [class*="consent" i], [id*="onetrust" i], [class*="onetrust" i], [aria-label*="cookie" i], [id*="gdpr" i], [class*="gdpr" i]')
    || /\bcookies?\b/i.test(textOf(box.parentElement ?? box).slice(0, 300))) return null;
  const parent2 = box;
  let raw = box.getAttribute('aria-label') ?? groupTitle(box);
  for (let n: Element | null = parentOf(parent2), i = 0; n && i < 5 && !raw; n = parentOf(n), i++) raw = textOf(n).slice(0, 300);
  if (!raw) return null;
  return {
    id: idFor(parent2, readonly), kind: 'buttons', ...named(parent2, raw), hints: '', autocomplete: '', inputType: 'buttons', el: parent2,
    options: buttons.map((b, idx) => ({ label: words[idx]!, value: words[idx]!, el: b })),
  };
}

/** Workday's "prompt": a search box that lists matches on Enter and shows the pick as a pill beside it. */
export function isWorkdayPrompt(el: Element): boolean {
  return el.getAttribute('data-automation-id') === 'searchBox' || !!el.closest('[data-uxi-widget-type="multiselect"], [data-automation-id="multiselectInputContainer"]');
}

/** The pill(s) a Workday prompt shows for what is picked ('' when none). */
export function promptChoice(el: Element): string {
  const box = el.closest('[data-uxi-widget-type="multiselect"], [data-automation-id^="formField"]') ?? el.parentElement;
  return [...(box?.querySelectorAll('[data-automation-id="selectedItem"]') ?? [])].map((p) => (p.textContent ?? '').trim()).filter(Boolean).join(' | ');
}

/**
 * Raw label -> the field's label and whether it is required, with what
 * the label said to AI tools taken out. A label that was nothing else, or
 * that asks what only the person can answer, makes the field a trap.
 */
function named(el: HTMLElement, raw: string): { label: string; required: boolean; said?: Trap[]; trap?: Trap } {
  const { clean, traps } = scrub(raw);
  const label = stripMarker(clean);
  const out = { label, required: isRequired(el, raw), ...(traps.length ? { said: traps } : {}) };
  const kind = labelTrap(label);
  if (kind) return { ...out, trap: { kind, text: label.slice(0, 220) } };
  // Only words for AI tools: there is no question here to answer.
  if (traps.length && !/[a-z]{3}/i.test(label)) return { ...out, trap: { kind: traps[0]!.kind, text: traps[0]!.text } };
  return out;
}

/** Whether a person sees the control's label: a decoy's label is hidden along with it. */
function labelInSight(el: HTMLElement): boolean {
  const scope = scopeOf(el);
  const label = (el.id ? scope.querySelector(`label[for="${CSS.escape(el.id)}"]`) : null) ?? el.closest('label') ?? wrapper(el);
  return !!label && !outOfSight(label) && !!textOf(label);
}

/**
 * Whether a control is there for programs only: named for it, or out of
 * a person's sight (widgets hide their real input too, but beside a label
 * that shows). Honeypots catch bots by being filled.
 */
function isDecoy(el: HTMLElement, hints: string): boolean {
  if (decoyName(hints)) return true;
  return (outOfSight(el) || boxOutOfReach(el)) && !labelInSight(el);
}

/** An option a person can pick; one that speaks to AI tools is no option, and is noted. */
function realOption(label: string, disabled: boolean, found?: Trap[]): boolean {
  const { traps } = scrub(label);
  if (traps.length) found?.push(...traps);
  return !traps.length && !disabled;
}

// A tick box that agrees to something is its own question, never one choice of a list.
const AGREES = /\b(i agree|agree|consent|acknowledge|certify|confirm)\b/i;

/**
 * Lone tick boxes that answer one question together: a fieldset (or ARIA
 * group) of boxes, each with its own name, under one title (Ashby's
 * "How did you hear about us? (select all that apply)").
 */
function mergeTickGroups(fields: Field[]): Field[] {
  const byGroup = new Map<Element, Field[]>();
  for (const f of fields) {
    const g = f.kind === 'checkbox' ? f.el.closest('fieldset, [role="group"]') : null;
    if (g) byGroup.set(g, [...(byGroup.get(g) ?? []), f]);
  }
  const replaced = new Map<Field, Field | null>();
  for (const [group, boxes] of byGroup) {
    if (boxes.length < 2 || boxes.some((b) => AGREES.test(b.label))) continue;
    // Only tick boxes in it: a fieldset that also holds text boxes is a section of the form, not one question.
    const others = [...group.querySelectorAll<HTMLInputElement>(FIELDS)].filter((c) => c.type !== 'hidden' && !boxes.some((b) => b.el === c));
    const raw = others.length ? '' : groupTitle(group);
    if (!raw) continue;
    const first = boxes[0]!;
    const marked = [...group.querySelectorAll(':scope > label, :scope > legend')].some(markedByClass);
    const about = named(first.el, raw);
    replaced.set(first, {
      id: first.id, kind: 'checkboxes', ...about, required: about.required || marked, hints: first.hints, autocomplete: '', inputType: 'checkbox', el: first.el,
      options: boxes.map((b) => ({ label: b.label, value: (b.el as HTMLInputElement).value, el: b.el })),
    });
    for (const b of boxes.slice(1)) replaced.set(b, null);
  }
  return replaced.size ? fields.flatMap((f) => (replaced.has(f) ? (replaced.get(f) ? [replaced.get(f)!] : []) : [f])) : fields;
}

const TYPED = 'input:not([type]), input[type="text"], input[type="email"], input[type="tel"], input[type="url"], input[type="number"], input[type="file"], textarea, select';

/**
 * The open dialog holding a form, when there is one (LinkedIn's Easy
 * Apply, a careers page's Apply popup): while it is up, the page behind
 * it is no part of the form. Toggles alone are a cookie banner.
 */
function dialogWithForm(root: ParentNode): HTMLElement | null {
  const dialogs = deepQueryAll<HTMLElement>(root, 'dialog[open], [role="dialog"], [aria-modal="true"]').filter((d) => !isHidden(d));
  return dialogs.reverse().find((d) => {
    const visible = deepQueryAll<HTMLElement>(d, TYPED).filter((c) => (c as HTMLInputElement).type === 'file' || !isHidden(c));
    if (visible.length >= 2) return true;
    // 1-input email gate modals (Oracle Cloud HCM, iCIMS): email input + submit/next button.
    return visible.length === 1 && (visible[0] as HTMLInputElement).type === 'email' && !!deepQueryAll<HTMLElement>(d, 'button, input[type="submit"]').find((b) => !isHidden(b));
  }) ?? null;
}

/**
 * All fillable fields in document order, radio and checkbox groups
 * merged. Decoys are left out (found hears of them), so nothing can fill
 * them.
 */
export function collectFields(page: ParentNode, found?: Trap[], readonly = false): Field[] {
  const root = dialogWithForm(page) ?? page;
  const fields: Field[] = [];
  const groups = new Map<string, Field>();
  const unnamedIds = new Map<Element, number>();
  let unnamedSeq = 0;
  for (const node of deepQueryAll<HTMLElement>(root, `${FIELDS}, button, [role="button"], spl-button`)) {
    if (node.matches(LISTBOX)) {
      if (isWrappingListbox(node) || node.getAttribute('aria-disabled') === 'true' || isHidden(node)) continue;
      fields.push({
        id: idFor(node, readonly), kind: 'listbox', ...named(node, rawLabel(node)), hints: clean(`${node.getAttribute('name') ?? ''} ${node.id} ${hostHints(node)}`).toLowerCase(),
        autocomplete: '', inputType: 'listbox', el: node, options: [],
      });
      continue;
    }
    if (isChoiceButtonEl(node)) {
      const pair = isHidden(node) ? null : yesNoButtons(node, readonly);
      if (pair) fields.push(pair);
      continue;
    }
    const input = node as HTMLInputElement;
    const type = (input.type || 'text').toLowerCase();
    if (['hidden', 'submit', 'button', 'reset', 'image', 'password'].includes(type)) continue;
    // A search box is a field only when it is a dropdown's search (role="combobox", aria-autocomplete="list", or aria-haspopup="listbox" + aria-controls).
    const isSearchCombobox = type === 'search' && (
      node.getAttribute('role') === 'combobox'
      || node.getAttribute('aria-autocomplete') === 'list'
      || (node.getAttribute('aria-haspopup') === 'listbox' && !!node.getAttribute('aria-controls'))
    );
    if (type === 'search' && !isSearchCombobox) continue;
    const isReadonlyCombobox = input.readOnly && (node.getAttribute('role') === 'combobox' || node.getAttribute('aria-haspopup') === 'listbox');
    if (input.disabled || (input.readOnly && !isReadonlyCombobox)) continue;
    // A radio hidden from screen readers inside a visible role="radio" or label is the real
    // control behind a drawn one (Workable's Yes/No, #417): the drawn one is what people see.
    const face = (type === 'radio' || type === 'checkbox') && node.getAttribute('aria-hidden') === 'true' ? node.closest('[role="radio"], [role="checkbox"], label') : null;
    if (type !== 'file' && (face ? isHidden(face) : isHidden(node))) continue;
    // Greenhouse search-suggestions pickers pair a visible search input with a hidden sibling carrying the real id/name/required/label[for].
    const hiddenSibling = isSearchCombobox
      ? node.closest('.field, .select-shell, .input-wrapper, [class*="select" i], [class*="field" i]')?.querySelector<HTMLInputElement>('input[type="hidden"][id], input[type="hidden"][name]')
        ?? node.parentElement?.querySelector<HTMLInputElement>('input[type="hidden"][id], input[type="hidden"][name]')
      : null;
    const siblingLabel = hiddenSibling?.id ? scopeOf(node).querySelector<HTMLLabelElement>(`label[for="${CSS.escape(hiddenSibling.id)}"]`) : null;
    const hints = clean(`${input.name} ${node.id} ${hiddenSibling?.name ?? ''} ${hiddenSibling?.id ?? ''} ${node.getAttribute('autocomplete') ?? ''} ${node.getAttribute('data-testid') ?? ''} ${node.getAttribute('data-test') ?? ''} ${node.getAttribute('data-qa') ?? ''} ${hostHints(node)}`).toLowerCase();
    if (type !== 'file' && isDecoy(node, hints)) {
      found?.push({ kind: 'decoy_field', text: labelFor(node).slice(0, 80) || input.name || 'a hidden box' });
      continue;
    }

    if (type === 'radio' || (type === 'checkbox' && input.name)) {
      const marked = !input.name ? node.closest('fieldset, [role="radiogroup"], [role="group"]') : null;
      const block = !input.name && !marked && type === 'radio' ? radioBlock(node) : null;
      const groupEl = marked ?? block;
      const localKey = (el: Element) => {
        let n = unnamedIds.get(el);
        if (n == null) unnamedIds.set(el, (n = ++unnamedSeq));
        return `u${n}`;
      };
      const groupName = input.name || (groupEl ? (idFor(groupEl, readonly) || localKey(groupEl)) : localKey(node));
      const key = `${type}:${groupName}`;
      // Ashby names each box after its choice, so "Prefer not to answer" repeats in every question: the
      // boxes of one question are the ones in its fieldset.
      const own = type === 'checkbox' && input.name ? node.closest('fieldset') : null;
      const lone = !!own && [...own.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')].some((c) => c.name !== input.name)
        && own.querySelectorAll(`input[type="checkbox"][name="${CSS.escape(input.name)}"]`).length === 1;
      const sameName = lone ? 1 : input.name ? scopeOf(node).querySelectorAll(`input[type="${type}"][name="${CSS.escape(input.name)}"]`).length : (groupEl ? groupEl.querySelectorAll('input[type="radio"]').length : 1);
      if (type === 'radio' || sameName > 1) {
        let g = groups.get(key);
        if (!g) {
          const groupRaw = !input.name && groupEl ? (groupTitle(groupEl) || (block && textBefore(block)) || (groupEl instanceof HTMLElement ? rawLabel(groupEl) : '')) : rawLabel(node, input.name || undefined);
          g = {
            id: idFor(node, readonly), kind: type === 'radio' ? 'radio' : 'checkboxes', ...named(node, groupRaw), hints, autocomplete: '',
            inputType: type, el: node, options: [],
          };
          groups.set(key, g);
          fields.push(g);
        }
        const said = optionLabel(input);
        if (realOption(said, input.disabled, found)) g.options.push({ label: said, value: input.value, el: input });
        continue;
      }
    }
    const kind: FieldKind =
      node.tagName === 'SELECT' ? 'select'
      : node.tagName === 'TEXTAREA' ? 'textarea'
      : type === 'file' ? 'file'
      : type === 'checkbox' ? 'checkbox'
      : isReadonlyCombobox ? 'listbox'
      : node.getAttribute('role') === 'combobox' || node.getAttribute('aria-autocomplete') === 'list' || isSearchCombobox || isWorkdayPrompt(node) ? 'combobox'
      : 'text';
    const raw = (siblingLabel ? clean(siblingLabel.textContent) : '') || rawLabel(node);
    const meta = named(node, raw);
    if (hiddenSibling?.required) meta.required = true;
    fields.push({
      id: idFor(node, readonly),
      kind,
      ...meta,
      hints,
      autocomplete: (node.getAttribute('autocomplete') ?? '').toLowerCase(),
      inputType: type,
      el: node,
      options:
        kind === 'select'
          ? [...(node as HTMLSelectElement).options].filter((o) => realOption(clean(o.textContent), o.disabled && !!o.value, found)).map((o) => ({ label: clean(o.textContent), value: o.value, el: o }))
          : [],
    });
  }
  // Radio groups drawn without radio inputs (Workday, design systems): role="radiogroup" of role="radio".
  for (const group of deepQueryAll<HTMLElement>(root, '[role="radiogroup"]')) {
    if (group.querySelector('input[type="radio"]') || isHidden(group)) continue;
    const radios = [...group.querySelectorAll<HTMLElement>('[role="radio"]')].filter((r) => !isHidden(r) && r.getAttribute('aria-disabled') !== 'true');
    if (radios.length < 2) continue;
    fields.push({
      id: idFor(group, readonly), kind: 'buttons', ...named(group, groupTitle(group) || rawLabel(group)), hints: clean(`${group.getAttribute('name') ?? ''} ${group.id}`).toLowerCase(), autocomplete: '', inputType: 'radiogroup',
      el: group,
      options: radios.map((r) => {
        const labelled = r.getAttribute('aria-labelledby');
        const byAria = labelled ? clean(labelled.split(/\s+/).map((id) => scopeOf(r).getElementById(id)?.textContent ?? '').join(' ')) : '';
        const byFor = r.id ? clean(scopeOf(r).querySelector(`label[for="${CSS.escape(r.id)}"]`)?.textContent) : '';
        const byWrap = clean(r.closest('label')?.textContent);
        const nextLbl = r.nextElementSibling?.tagName === 'LABEL' ? clean(r.nextElementSibling.textContent) : '';
        const lbl = clean(r.getAttribute('aria-label')) || byAria || byFor || slottedText(r) || byWrap || nextLbl;
        return { label: lbl, value: lbl, el: r };
      }),
    });
  }
  // Rich-text editors (Quill, ProseMirror, Draft.js): open questions and cover letters on newer forms.
  for (const node of deepQueryAll<HTMLElement>(root, '[contenteditable="true"], [contenteditable=""], [role="textbox"]:not(input):not(textarea)')) {
    if (!isRichText(node) || isHidden(node) || node.parentElement?.closest('[contenteditable="true"], [contenteditable=""], [role="textbox"]')) continue;
    if (node.closest('wera-panel, wera-assist')) continue;
    fields.push({
      id: idFor(node, readonly), kind: 'textarea', ...named(node, rawLabel(node)), hints: clean(`${node.getAttribute('name') ?? ''} ${node.id} ${node.getAttribute('data-testid') ?? ''}`).toLowerCase(),
      autocomplete: '', inputType: 'richtext', el: node, options: [],
    });
  }
  // ARIA checkboxes and switches (Radix, MUI, Chakra, Headless UI): several in one group are one
  // question; a lone one is a lone box.
  const ariaBoxes = deepQueryAll<HTMLElement>(root, '[role="checkbox"]:not(input), [role="switch"]:not(input)')
    .filter((b) => !isHidden(b) && b.getAttribute('aria-disabled') !== 'true' && !b.closest('[role="radiogroup"]') && !b.querySelector('input[type="checkbox"]'));
  const byGroup = new Map<HTMLElement, HTMLElement[]>();
  for (const b of ariaBoxes) {
    const g = b.closest<HTMLElement>('[role="group"], fieldset');
    if (g) byGroup.set(g, [...(byGroup.get(g) ?? []), b]);
    else {
      fields.push({
        id: idFor(b, readonly), kind: 'checkbox', ...named(b, b.getAttribute('aria-label') || rawLabel(b)), hints: clean(`${b.getAttribute('name') ?? ''} ${b.id}`).toLowerCase(),
        autocomplete: '', inputType: 'ariacheckbox', el: b, options: [],
      });
    }
  }
  for (const [g, boxes] of byGroup) {
    if (boxes.length === 1) {
      const b = boxes[0]!;
      fields.push({ id: idFor(b, readonly), kind: 'checkbox', ...named(b, b.getAttribute('aria-label') || rawLabel(b)), hints: '', autocomplete: '', inputType: 'ariacheckbox', el: b, options: [] });
      continue;
    }
    fields.push({
      id: idFor(g, readonly), kind: 'checkboxes', ...named(g, groupTitle(g) || rawLabel(g)), hints: clean(`${g.getAttribute('name') ?? ''} ${g.id}`).toLowerCase(), autocomplete: '', inputType: 'ariacheckbox',
      el: g, options: boxes.map((b) => { const t = clean(b.getAttribute('aria-label') || b.textContent || (b.id ? scopeOf(b).querySelector(`label[for="${CSS.escape(b.id)}"]`)?.textContent : '') || ''); return { label: t, value: t, el: b }; }),
    });
  }
  const out = mergeTickGroups(fields).filter((f) => {
    if (f.trap?.kind !== 'decoy_field') return true;
    found?.push(f.trap);
    return false;
  });
  for (const f of out) f.section = sectionOf(f.el);
  return out;
}
