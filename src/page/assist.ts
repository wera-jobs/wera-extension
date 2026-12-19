// The Wera button in an application's open questions ("Why us?", "Tell me
// about a time when..."). Focusing one shows Wera's mark at its corner;
// clicking it drafts an answer from the user's profile, resume, earlier
// answers and the job, which the user can rework (shorter, longer, their
// own steer) and insert. Nothing is typed into the page until they insert.
import { unsupportedNote } from '../shared/api';
import { classify } from '../content/classify';
import { pageKind } from '../content/detect';
import { collectFields, isRichText, type Field } from '../content/fields';
import { insertText } from '../content/fill';
import { firstChoice, valueFor } from '../content/values';
import { bestAnswer, matchAnswers, type SavedAnswer } from '../shared/answers';
import type { ApplicantView } from '../shared/api';
import { extensionAlive, sendSafe } from '../shared/alive';
import { describeError } from '../shared/errors';
import type { JobContext } from '../shared/jobs';
import { log } from '../shared/log';
import { loadProfileCache } from '../shared/profileCache';
import { remoteApi } from '../shared/rpc';
import { loadSettings } from '../shared/settings';
import { loadServer } from '../shared/storage';
import { followTheme } from '../shared/theme';
import type { Applicant, Experience, Education } from '../shared/types';
import { BASE, el, icon, logoMark, mountShadow } from './ui';

const CSS = `${BASE}
.mark { position: fixed; z-index: 2147483646; display: grid; place-items: center; width: 28px; height: 28px; padding: 0; border: 1px solid var(--border);
  border-radius: 9px; background: var(--surface); box-shadow: var(--shadow); transition: transform 120ms; }
.mark:hover { transform: scale(1.08); border-color: color-mix(in oklab, var(--accent) 50%, transparent); }
.pop { position: fixed; z-index: 2147483647; width: min(380px, calc(100vw - 24px)); max-height: calc(100vh - 16px); overflow: auto;
  display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; padding: 12px; border: 1px solid var(--border); border-radius: 14px; background: var(--surface); box-shadow: var(--shadow); animation: rise 160ms ease both; }
@keyframes rise { from { transform: translateY(4px); opacity: 0; } }
.top { display: flex; align-items: center; gap: 8px; }
.top b { font-weight: 600; font-size: 13px; }
.top .q { min-width: 0; flex: 1; color: var(--muted); font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.x { display: grid; place-items: center; width: 24px; height: 24px; border: 0; border-radius: 7px; background: none; color: var(--faint); padding: 0; }
.x:hover { color: var(--text); background: var(--surface-2); }
.draft { min-height: 96px; max-height: 240px; overflow: auto; padding: 10px; border: 1px solid var(--border); border-radius: 10px; background: var(--bg);
  white-space: pre-wrap; overflow-wrap: anywhere; min-width: 0; font-size: 13px; line-height: 1.5; }
.draft.wait { color: var(--muted); display: flex; align-items: center; gap: 8px; }
.draft.need { color: var(--warn); }
.spin { animation: spin 0.9s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
.meta { color: var(--faint); font-size: 11px; display: flex; gap: 8px; align-items: center; }
.row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.btn { display: inline-flex; flex: none; align-items: center; justify-content: center; gap: 6px; height: 30px; padding: 0 8px;
  border: 1px solid var(--border); border-radius: 8px; background: var(--surface-2); font-size: 12px; font-weight: 600; white-space: nowrap; }
.btn:hover { border-color: color-mix(in oklab, var(--accent) 40%, transparent); }
.btn svg.i { width: 14px; height: 14px; }
.btn.primary { border-color: transparent; background: var(--accent); color: var(--bg); margin-left: auto; }
.btn.primary:hover { background: color-mix(in oklab, var(--accent) 85%, transparent); }
.btn[disabled] { opacity: .5; cursor: default; }
.steer { display: flex; align-items: center; gap: 6px; }
.steer .btn { width: 30px; padding: 0; }
.steer input { flex: 1; min-width: 0; height: 30px; padding: 0 10px; border: 1px solid var(--border); border-radius: 8px; background: var(--bg); font-size: 12px; }
.steer input::placeholder { color: var(--faint); }
.saved[hidden] { display: none; }
.saved { padding: 8px 10px; border: 1px dashed var(--border); border-radius: 10px; font-size: 12px; color: var(--muted); display: grid; gap: 6px; }
.saved-item { display: grid; gap: 4px; padding-top: 6px; border-top: 1px solid var(--border); }
.saved-item:first-of-type { border-top: 0; padding-top: 0; }
.saved .btn { justify-self: start; }
.saved p { margin: 0; color: var(--text); overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.qf-list { max-height: 220px; overflow: auto; display: grid; gap: 4px; }
.qf-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; width: 100%; padding: 6px 8px; border: 1px solid var(--border); border-radius: 8px; background: var(--bg); text-align: left; font-size: 12px; }
.qf-row:hover { border-color: color-mix(in oklab, var(--accent) 50%, transparent); background: var(--surface-2); }
.qf-row.best { border-color: color-mix(in oklab, var(--accent) 55%, transparent); background: color-mix(in oklab, var(--accent) 10%, var(--bg)); }
.qf-row.active { outline: 2px solid var(--accent); outline-offset: -1px; }
.qf-k { color: var(--muted); font-size: 11px; flex-shrink: 0; }
.qf-v { color: var(--text); font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
@media (prefers-reduced-motion: reduce) { .pop { animation: none; } .spin { animation: none; } }`;

/**
 * Whether this box was looked at a moment ago. Reading the form on every
 * focus is fine for a person, but a page can focus a box hundreds of times
 * a second (two of Workable's date boxes fight over the focus), and each read
 * takes the main thread: the page would freeze.
 */
export function lookedLately(wait = 1500, now: () => number = Date.now) {
  const at = new WeakMap<Element, number>();
  return (el: Element): boolean => {
    const last = at.get(el);
    if (last != null && now() - last < wait) return true;
    at.set(el, now());
    return false;
  };
}

/** An open question a drafted answer fits: a text area, or a long text box asking a question. */
export function isOpenQuestion(f: Field): boolean {
  if ((f.kind !== 'textarea' && f.kind !== 'text') || f.trap) return false;
  const p = classify(f);
  return p === 'question' || (p === 'cover_letter' && f.kind === 'textarea');
}

/** A regular application input where Wera can offer one-click profile quick-fill. */
export function isQuickFillField(f: Field): boolean {
  if ((f.kind !== 'text' && f.kind !== 'combobox') || f.trap) return false;
  if (isOpenQuestion(f)) return false;
  const p = classify(f);
  return p !== 'consent';
}

/** Profile details offered in the inline quick-fill picker. */
function quickFillItems(a: Applicant): { label: string; value: string }[] {
  const full = [a.first_name, a.last_name].filter(Boolean).join(' ');
  const loc = [a.city, a.state].filter(Boolean).join(', ');
  const pairs: [string, string][] = [
    ['Full name', full],
    ['First name', a.first_name],
    ['Last name', a.last_name],
    ['Email', a.email],
    ['Phone', a.phone],
    ['LinkedIn', a.linkedin],
    ['GitHub', a.github],
    ['Portfolio', a.portfolio],
    ['Location', loc],
    ['Address', a.address],
    ['City', a.city],
    ['State', a.state],
    ['Postal code', a.postal_code],
    ['Country', a.country],
    ['School', a.school],
    ['Degree', a.degree],
    ['Major', a.major],
    ['Graduation year', a.graduation_year],
    ['GPA', a.gpa],
    ['Current company', a.current_company],
    ['Current title', a.current_title],
    ['Years experience', a.years_experience],
  ];
  return pairs.filter(([, v]) => typeof v === 'string' && v.trim().length > 0).map(([label, value]) => ({ label, value: value.trim() }));
}

/**
 * Everything the quick-insert picker offers (#276): the basic details, then each past job and
 * school, the skills, and saved answers.
 */
export function quickInsertItems(view: { applicant: Applicant; experience?: Experience[]; education?: Education[]; skills?: string[] }, saved: { question: string; answer: string }[] = []): { label: string; value: string }[] {
  const out = quickFillItems(view.applicant);
  const add = (label: string, value: string | undefined) => {
    const v = (value ?? '').trim();
    if (v && !out.some((o) => o.label === label && o.value === v)) out.push({ label, value: v });
  };
  for (const x of view.experience ?? []) {
    const at = `${x.title}, ${x.company}`;
    add(`Job: ${at}`, x.title);
    add(`Company: ${at}`, x.company);
    add(`Dates: ${at}`, [x.start, x.current ? 'present' : x.end].filter(Boolean).join(' to '));
    add(`Work: ${at}`, x.description);
  }
  for (const x of view.education ?? []) {
    add('School', x.school);
    add(`Degree: ${x.school}`, [x.degree, x.major].filter(Boolean).join(', '));
  }
  if (view.skills?.length) {
    add('Skills', view.skills.join(', '));
    for (const s of view.skills.slice(0, 40)) add('Skill', s);
  }
  for (const a of saved.slice(0, 60)) add(`Saved: ${a.question.slice(0, 80)}`, a.answer);
  return out;
}

/** Items matching every typed word (in the label or the value), label matches first. */
export function rankItems<T extends { label: string; value: string }>(items: T[], query: string): T[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return items;
  const scored = items.map((it, i) => {
    const label = it.label.toLowerCase();
    const hay = `${label} ${it.value.toLowerCase()}`;
    if (!words.every((w) => hay.includes(w))) return null;
    const score = words.reduce((n, w) => n + (label.startsWith(w) ? 3 : label.includes(w) ? 2 : 1), 0);
    return { it, score, i };
  }).filter((x): x is { it: T; score: number; i: number } => x != null);
  return scored.sort((a, b) => b.score - a.score || a.i - b.i).map((x) => x.it);
}

/** Puts text at the cursor (replacing a selection), as typing would. */
export function insertAtCursor(el: HTMLElement, text: string): boolean {
  if (isRichText(el)) {
    el.focus();
    const ok = el.ownerDocument.execCommand?.('insertText', false, text);
    return ok ? true : insertText(el, text);
  }
  if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) return false;
  const v = el.value;
  const start = el.selectionStart ?? v.length;
  const end = el.selectionEnd ?? start;
  insertText(el, v.slice(0, start) + text + v.slice(end));
  try {
    el.setSelectionRange(start + text.length, start + text.length);
  } catch {
    // an input type without a cursor (email): fine
  }
  return true;
}

/** How long an answer the field takes: its character limit, else a short answer for a text box. */
export function wordsFor(f: Field): number {
  const max = (f.el as HTMLInputElement | HTMLTextAreaElement).maxLength;
  if (max > 0) return Math.max(15, Math.min(400, Math.floor(max / 6.5)));
  return f.kind === 'text' ? 40 : 150;
}

interface Draft {
  text: string;
  /** What the AI needs from the user first. */
  needs: string;
  /** Why drafting failed (a draft from before stays). */
  error?: string;
  /** What the question asks about that the person's data never mentions. */
  check?: string;
}

/** Starts watching the frame's fields for open questions; returns a stop. */
export function startAssist(doc: Document): () => void {
  let ui: ReturnType<typeof mountShadow> | null = null;
  let stopTheme = () => {};
  let field: Field | null = null;
  let markMode: 'draft' | 'quick' = 'draft';
  let mark: HTMLButtonElement | null = null;
  let pop: HTMLElement | null = null;
  let hideTimer = 0;
  let context: Promise<JobContext | null> | null = null;
  let contextUrl = '';
  let bank: Promise<SavedAnswer[]> | null = null;
  let bankAt = 0;
  let profileView: Promise<ApplicantView | null> | null = null;
  let profileAt = 0;

  const getContext = () => {
    const href = doc.location?.href ?? '';
    if (!context || contextUrl !== href) {
      contextUrl = href;
      context = sendSafe<JobContext>({ type: 'wera:job-context' });
    }
    return context;
  };
  const getBank = (server: string) => {
    if (!bank || Date.now() - bankAt > 60_000) {
      bankAt = Date.now();
      bank = remoteApi(server).answers().catch((e: unknown) => {
        log.warn('assist', 'loading earlier answers failed', e);
        return [];
      });
    }
    return bank;
  };
  const getProfile = (server: string) => {
    if (!profileView || Date.now() - profileAt > 60_000) {
      profileAt = Date.now();
      profileView = loadProfileCache(server)
        .then((c) => c?.view ?? remoteApi(server).applicant())
        .catch((e: unknown) => {
          log.warn('assist', 'loading profile for quick-fill failed', e);
          return null;
        });
    }
    return profileView;
  };

  const ensureUi = () => {
    if (ui) return ui;
    ui = mountShadow(doc, 'wera-assist', CSS);
    stopTheme = followTheme((t) => {
      if (ui) ui.box.dataset.theme = t;
    });
    return ui;
  };

  /** Where the mark and popup sit: mark at the field's corner; popup positioned even when mark is absent (/wera or Alt+Shift+I). */
  const place = () => {
    if (!field || (!mark && !pop)) return;
    const r = field.el.getBoundingClientRect();
    const offscreen = !r.width || r.bottom < 0 || r.top > innerHeight;
    if (mark) {
      if (offscreen) {
        mark.style.display = 'none';
      } else {
        mark.style.display = '';
        const top = field.kind === 'textarea' ? r.bottom - 34 : r.top + (r.height - 28) / 2;
        mark.style.top = `${Math.max(4, top)}px`;
        mark.style.left = `${Math.min(innerWidth - 34, r.right - 34)}px`;
      }
    }
    if (pop) {
      const below = r.bottom + 8;
      const h = pop.offsetHeight || 320;
      const w = pop.offsetWidth || 320;
      pop.style.top = `${below + h < innerHeight ? below : Math.max(8, r.top - h - 8)}px`;
      pop.style.left = `${Math.max(12, Math.min(innerWidth - w - 12, r.right - w))}px`;
    }
  };

  const hideMark = () => {
    mark?.remove();
    mark = null;
  };
  const closePop = () => {
    pop?.remove();
    pop = null;
  };

  const showMark = (f: Field, mode: 'draft' | 'quick' = 'draft') => {
    field = f;
    markMode = mode;
    const { box } = ensureUi();
    const label = mode === 'draft' ? 'Draft this answer with Wera' : 'Fill from your Wera profile';
    if (!mark) {
      mark = el(doc, 'button', { class: 'mark', type: 'button', title: label, 'aria-label': label }, logoMark(doc, 18));
      // Keep the field's focus (and the mark) while clicking it.
      mark.addEventListener('mousedown', (e) => e.preventDefault());
      mark.addEventListener('click', () => void (markMode === 'draft' ? openPop() : openQuickFill()));
      box.append(mark);
    } else {
      mark.title = label;
      mark.setAttribute('aria-label', label);
    }
    place();
  };

  const openQuickFill = async (atCursor = false) => {
    const f = field;
    if (!f) return;
    closePop();
    const { box } = ensureUi();
    const label = f.label.replace(/\s*\*\s*$/, '') || 'Quick fill';
    const x = el(doc, 'button', { class: 'x', type: 'button', 'aria-label': 'Close' }, icon(doc, 'x'));
    x.addEventListener('click', closePop);
    const filter = el(doc, 'input', { type: 'text', placeholder: 'Search your details, jobs, skills and answers…', 'aria-label': 'Filter your details' });
    const list = el(doc, 'div', { class: 'qf-list' });
    pop = el(doc, 'section', { class: 'pop', role: 'dialog', 'aria-label': 'Fill from your Wera profile' },
      el(doc, 'div', { class: 'top' }, logoMark(doc, 18), el(doc, 'b', {}, 'Wera'), el(doc, 'span', { class: 'q', title: label }, label), x),
      el(doc, 'div', { class: 'steer' }, filter),
      list);
    pop.addEventListener('mousedown', (e) => {
      if (e.target !== filter) e.preventDefault();
    });
    box.append(pop);
    place();

    const server = await loadServer().catch(() => null);
    if (!server) {
      list.replaceChildren(el(doc, 'div', { class: 'draft need' }, 'Sign in to Wera first: click the Wera icon in the toolbar.'));
      place();
      return;
    }
    const view = await getProfile(server);
    if (!view?.applicant) {
      list.replaceChildren(el(doc, 'div', { class: 'draft need' }, "Couldn't load your Wera profile details."));
      place();
      return;
    }
    const purpose = classify(f);
    const suggested = purpose ? firstChoice(valueFor(purpose, view.applicant)) : '';
    const saved = (await loadProfileCache(server).catch(() => null))?.saved ?? (await remoteApi(server).answers().catch(() => []));
    const all = quickInsertItems(view, saved);
    const ordered = suggested
      ? [{ label: 'Best match', value: suggested, best: true }, ...all.filter((it) => it.value !== suggested).map((it) => ({ ...it, best: false }))]
      : all.map((it) => ({ ...it, best: false }));

    let shown: typeof ordered = [];
    let active = 0;
    const choose = (it: { value: string }) => {
      if (!f.el.isConnected) return;
      // Opened from the keyboard, it types at the cursor; from the mark, it fills the box.
      if (atCursor) insertAtCursor(f.el, it.value);
      else insertText(f.el, it.value);
      closePop();
      hideMark();
      f.el.focus?.();
    };
    const render = (q: string) => {
      shown = rankItems(ordered, q).slice(0, 60);
      active = 0;
      if (!shown.length) {
        list.replaceChildren(el(doc, 'div', { class: 'meta' }, 'No matching details in your profile.'));
        return;
      }
      list.replaceChildren(...shown.map((it, i) => {
        const row = el(doc, 'button', { class: `qf-row${it.best ? ' best' : ''}${i === 0 ? ' active' : ''}`, type: 'button', role: 'option', 'aria-selected': i === 0 ? 'true' : 'false' },
          el(doc, 'span', { class: 'qf-k' }, it.label),
          el(doc, 'span', { class: 'qf-v' }, it.value));
        row.addEventListener('click', () => choose(it));
        return row;
      }));
      place();
    };
    const move = (by: number) => {
      if (!shown.length) return;
      active = (active + by + shown.length) % shown.length;
      [...list.children].forEach((row, i) => {
        row.classList.toggle('active', i === active);
        row.setAttribute('aria-selected', i === active ? 'true' : 'false');
        if (i === active) (row as HTMLElement).scrollIntoView?.({ block: 'nearest' });
      });
    };
    list.setAttribute('role', 'listbox');
    filter.addEventListener('input', () => render(filter.value));
    filter.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        move(e.key === 'ArrowDown' ? 1 : -1);
      } else if (e.key === 'Enter' && shown[active]) {
        e.preventDefault();
        choose(shown[active]!);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        closePop();
        f.el.focus?.();
      }
    });
    render('');
    filter.focus();
  };

  const openPop = async () => {
    const f = field;
    if (!f) return;
    closePop();
    const { box } = ensureUi();
    const words = wordsFor(f);
    let length = words;
    let current: Draft = { text: '', needs: '' };
    const label = f.label.replace(/\s*\*\s*$/, '');

    const draftBox = el(doc, 'div', { class: 'draft wait', 'aria-live': 'polite' });
    const steer = el(doc, 'input', { type: 'text', placeholder: 'Tell Wera what to add or change…', 'aria-label': 'What to change' });
    const go = el(doc, 'button', { class: 'btn', type: 'button', title: 'Rework with this' }, icon(doc, 'send'));
    const again = el(doc, 'button', { class: 'btn', type: 'button' }, icon(doc, 'refresh'), 'Again');
    const shorter = el(doc, 'button', { class: 'btn', type: 'button' }, icon(doc, 'shorter'), 'Shorter');
    const longer = el(doc, 'button', { class: 'btn', type: 'button' }, icon(doc, 'longer'), 'Longer');
    const use = el(doc, 'button', { class: 'btn primary', type: 'button' }, icon(doc, 'check'), 'Insert');
    const meta = el(doc, 'div', { class: 'meta' });
    const x = el(doc, 'button', { class: 'x', type: 'button', 'aria-label': 'Close' }, icon(doc, 'x'));
    x.addEventListener('click', closePop);
    const savedBox = el(doc, 'div', { class: 'saved' });
    savedBox.hidden = true;
    const actions = [again, shorter, longer, use, go];

    pop = el(doc, 'section', { class: 'pop', role: 'dialog', 'aria-label': 'Draft an answer with Wera' },
      el(doc, 'div', { class: 'top' }, logoMark(doc, 18), el(doc, 'b', {}, 'Wera'), el(doc, 'span', { class: 'q', title: label }, label), x),
      savedBox, draftBox, meta,
      el(doc, 'div', { class: 'steer' }, steer, go),
      el(doc, 'div', { class: 'row' }, again, shorter, longer, use));
    pop.addEventListener('mousedown', (e) => {
      if (e.target !== steer) e.preventDefault();
    });
    box.append(pop);
    place();

    const show = (d: Draft) => {
      current = d;
      draftBox.className = d.needs || d.error || d.check ? 'draft need' : 'draft';
      draftBox.textContent = d.error ? (d.text ? `${d.error}\n\n${d.text}` : d.error)
        : d.needs && d.text ? `${d.text}\n\nAdd this yourself: ${d.needs}`
        : d.check && d.text ? `${d.text}\n\nCheck: ${d.check}.`
        : d.needs ? `Wera needs this from you first: ${d.needs}`
        : d.text || "Wera couldn't draft this one. Try again, or tell it what to say.";
      meta.textContent = d.text ? `${d.text.split(/\s+/).filter(Boolean).length} words · from your profile, resume and earlier answers` : '';
      use.disabled = !d.text;
      for (const b of [again, shorter, longer]) b.disabled = false;
      go.disabled = false;
      place();
    };

    const run = async (rework?: { draft?: string; instructions?: string }) => {
      for (const b of actions) b.disabled = true;
      draftBox.className = 'draft wait';
      draftBox.replaceChildren(icon(doc, 'loader', 'i spin'), rework ? 'Reworking…' : 'Drafting from your profile…');
      const server = await loadServer().catch(() => null);
      if (!server) return show({ text: '', needs: '', error: 'Sign in to Wera first: click the Wera icon in the toolbar.' });
      const ctx = await getContext();
      try {
        const r = await remoteApi(server).answer(label, ctx?.jobId ?? null, length, ctx?.posting ?? undefined, rework);
        show({ text: (r.answer ?? '').trim(), needs: r.needs_input ?? '', check: unsupportedNote(r.unsupported) });
      } catch (e) {
        log.warn('assist', 'drafting failed', e);
        show({ text: current.text, needs: '', error: describeError(e, rework ? "Couldn't rework the answer" : "Couldn't draft an answer") });
      }
    };

    again.addEventListener('click', () => void run());
    shorter.addEventListener('click', () => {
      length = Math.max(15, Math.round(length * 0.6));
      void run({ draft: current.text, instructions: 'Make it shorter.' });
    });
    longer.addEventListener('click', () => {
      length = Math.min(400, Math.round(length * 1.5));
      void run({ draft: current.text, instructions: 'Make it longer, with more specifics.' });
    });
    const rework = () => {
      const say = steer.value.trim();
      if (!say) return;
      steer.value = '';
      void run({ draft: current.text, instructions: say });
    };
    go.addEventListener('click', rework);
    steer.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        rework();
      }
    });
    use.addEventListener('click', () => {
      if (!current.text || !f.el.isConnected) return;
      insertText(f.el, current.text);
      closePop();
    });

    // An answer the user gave to the same question before comes first.
    const server = await loadServer().catch(() => null);
    const savedBank = server ? getBank(server) : Promise.resolve([]);
    // Not an answer that names another company ("Why Stripe?" on Ramp's form).
    const company = (await getContext().catch(() => null))?.posting?.company ?? '';
    const bank = await savedBank;
    const hit = bestAnswer(bank, label, 0.75, company);
    const strong = !!hit && hit.answer.length >= 20;
    // Up to three earlier answers, best first, each one click from the box.
    const shown = [...new Set([...(strong ? [hit] : []), ...matchAnswers(bank, label, 3, company)])].filter((a) => a.answer.length >= 20).slice(0, 3);
    if (shown.length) {
      const items = shown.map((a) => {
        const useSaved = el(doc, 'button', { class: 'btn', type: 'button' }, icon(doc, 'history'), 'Use this');
        useSaved.addEventListener('click', () => show({ text: a.answer, needs: '' }));
        return el(doc, 'div', { class: 'saved-item' }, el(doc, 'p', {}, a.answer), useSaved);
      });
      savedBox.replaceChildren(el(doc, 'span', {}, shown.length === 1 ? 'Your earlier answer' : 'Your earlier answers'), ...items);
      savedBox.hidden = false;
    }
    // A strong earlier answer is the one to use: the AI drafts only when asked (no wait, no cost).
    if (strong) {
      const fresh = el(doc, 'button', { class: 'btn', type: 'button' }, icon(doc, 'sparkles'), 'Draft a new one');
      fresh.addEventListener('click', () => {
        fresh.remove();
        if (!pop?.isConnected) return;
    void run();
      });
      savedBox.append(fresh);
      show({ text: hit.answer, needs: '' });
      return;
    }
    if (!pop?.isConnected) return;
    void run();
  };

  const looked = lookedLately();
  let retry = 0;
  const onFocus = (e: FocusEvent) => focused(e.target as HTMLElement | null);
  const focused = (target: HTMLElement | null) => {
    // A rich-text editor (focus lands on it, or inside it) counts as the box it is.
    const rich = target?.closest?.<HTMLElement>('[contenteditable="true"], [contenteditable=""], [role="textbox"]');
    if (rich && isRichText(rich)) target = rich;
    if (!target || !(target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement || isRichText(target))) return;
    window.clearTimeout(hideTimer);
    if (field?.el === target) return showMark(field, markMode);
    if (looked(target)) {
      // Seen a moment ago (Autofill just filled it, or the page keeps focusing it):
      // look once more when the moment is over, if the person is still in it.
      window.clearTimeout(retry);
      retry = window.setTimeout(() => { if (doc.activeElement === target) focused(target); }, 1600);
      return;
    }
    void (async () => {
      if (!extensionAlive() || !(await loadSettings().catch(() => null))?.assist) return;
      // Only on application forms: a comment box elsewhere is not Wera's business.
      const onForm = doc.defaultView?.__weraPage?.kind === 'form' || pageKind(doc) === 'form';
      if (!onForm) return;
      const f = collectFields(doc, undefined, true).find((x) => x.el === target);
      if (!f || doc.activeElement !== target) return;
      // The person opened the picker from the keyboard while this was loading: leave it open.
      if (pop && field?.el === target) return;
      if (isOpenQuestion(f)) {
        closePop();
        showMark(f, 'draft');
      } else if (isQuickFillField(f) && !(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement ? target.value : target.textContent ?? '').trim()) {
        closePop();
        showMark(f, 'quick');
      }
    })();
  };
  const onBlur = () => {
    // A moment, so a click on the mark lands first.
    hideTimer = window.setTimeout(() => {
      if (!pop) {
        hideMark();
        field = null;
      }
    }, 200);
  };
  /** The quick-insert picker for the box the person is in, from the keyboard (#276). */
  const quickInsertHere = (target: HTMLElement, beforeOpen?: () => void) => {
    const rich = target.closest?.<HTMLElement>('[contenteditable="true"], [contenteditable=""], [role="textbox"]');
    const box = rich && isRichText(rich) ? rich : target;
    if (!(box instanceof HTMLInputElement || box instanceof HTMLTextAreaElement || isRichText(box))) return false;
    if (box instanceof HTMLInputElement && box.type === 'password') return false;
    const f = collectFields(doc, undefined, true).find((x) => x.el === box);
    if (!f || f.trap) return false;
    beforeOpen?.();
    window.clearTimeout(hideTimer);
    field = f;
    void openQuickFill(true);
    return true;
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && pop) closePop();
    // Alt+Shift+I in any box: insert a detail, past job, skill or saved answer at the cursor.
    if (e.altKey && e.shiftKey && e.code === 'KeyI' && !pop && e.target instanceof HTMLElement && quickInsertHere(e.target)) e.preventDefault();
  };
  // Typing "/wera" in a box opens the same picker, and the "/wera" goes away (only on eligible inputs).
  const onInput = (e: Event) => {
    const t = e.target as HTMLElement | null;
    if (!t || pop) return;
    if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement) {
      if (t.value.endsWith('/wera')) quickInsertHere(t, () => insertText(t, t.value.slice(0, -5)));
      return;
    }
    // Rich-text boxes (#427): "/wera" just before the cursor.
    const rich = t.closest?.<HTMLElement>('[contenteditable="true"], [contenteditable=""], [role="textbox"]');
    if (!rich || !isRichText(rich)) return;
    const sel = doc.getSelection();
    const at = sel?.rangeCount ? sel.getRangeAt(0) : null;
    const node = at?.startContainer;
    if (!sel || !at || !node || node.nodeType !== Node.TEXT_NODE || !rich.contains(node) || !(node.textContent ?? '').slice(0, at.startOffset).endsWith('/wera')) return;
    quickInsertHere(rich, () => {
      const word = doc.createRange();
      word.setStart(node, at.startOffset - 5);
      word.setEnd(node, at.startOffset);
      sel.removeAllRanges();
      sel.addRange(word);
      // As a person deletes, so the editor keeps its own model; by hand where that isn't offered.
      let gone: boolean;
      try {
        gone = doc.execCommand('delete');
      } catch {
        gone = false;
      }
      if (!gone) word.deleteContents();
    });
  };
  const onMove = () => place();
  // A click anywhere else on the page closes the draft.
  const onDown = (e: MouseEvent) => {
    if (!pop || !ui || e.composedPath().includes(ui.host) || e.target === field?.el) return;
    closePop();
    if (doc.activeElement !== field?.el) hideMark();
  };

  doc.addEventListener('focusin', onFocus, true);
  doc.addEventListener('focusout', onBlur, true);
  doc.addEventListener('keydown', onKey, true);
  doc.addEventListener('input', onInput, true);
  doc.addEventListener('mousedown', onDown, true);
  window.addEventListener('scroll', onMove, true);
  window.addEventListener('resize', onMove);
  return () => {
    doc.removeEventListener('focusin', onFocus, true);
    doc.removeEventListener('focusout', onBlur, true);
    doc.removeEventListener('keydown', onKey, true);
    doc.removeEventListener('input', onInput, true);
    doc.removeEventListener('mousedown', onDown, true);
    window.removeEventListener('scroll', onMove, true);
    window.removeEventListener('resize', onMove);
    window.clearTimeout(retry);
    stopTheme();
    ui?.stop();
    ui?.host.remove();
  };
}
