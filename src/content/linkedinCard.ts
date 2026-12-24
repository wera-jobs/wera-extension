// A compact Jobright-style Wera card inside LinkedIn's job detail pane (#296, #301): the match
// score, status/visa/early signals, the company's own application link, an expandable list of
// the skills the posting asks for that the resume has and lacks, and Save / Tailor / Open
// actions. It lives in a shadow root so LinkedIn's styles never reach it, and it replaces the
// side panel while the person only browses LinkedIn's jobs.
import { extensionAlive, sendSafe } from '../shared/alive';
import type { BadgeQuery, BadgeResult, SkillsMatch } from '../shared/jobs';
import type { JobDraft } from '../shared/types';
import { linkedInDetailPane, readLinkedInJob } from './sites/linkedin';

const CARD_ATTR = 'data-wera-li-card';
const HOST = /(^|\.)linkedin\.com$/i;

const STATUS_STYLE: Record<string, [string, string, string]> = {
  saved: ['Saved', '#dbeafe', '#1e40af'],
  applied: ['Applied', '#ede9fe', '#5b21b6'],
  interviewing: ['Interviewing', '#fef3c7', '#92400e'],
  offer: ['Offer', '#dcfce7', '#166534'],
  rejected: ['Rejected', '#fee2e2', '#991b1b'],
};

const STYLE = `
:host { all: initial; display: block; margin: 10px 0 4px; }
.card { font: 12px/1.4 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a;
  border: 1px solid #e2e8f0; background: #f8fafc; border-radius: 10px; padding: 8px 12px; }
.row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.chip { display: inline-flex; align-items: center; padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 600; white-space: nowrap; }
.actions { display: inline-flex; align-items: center; gap: 6px; margin-left: auto; }
button, a.link { font: inherit; font-size: 11px; font-weight: 600; padding: 4px 10px; border-radius: 999px; border: 1px solid #cbd5e1;
  background: #fff; color: #0f172a; cursor: pointer; text-decoration: none; }
button:disabled { cursor: default; }
button.primary { background: #0f172a; color: #fff; border-color: #0f172a; }
button:focus-visible, a.link:focus-visible { outline: 2px solid #2563eb; outline-offset: 1px; }
.skills { margin-top: 8px; padding-top: 8px; border-top: 1px solid #e2e8f0; }
.skills h4 { margin: 6px 0 4px; font-size: 11px; font-weight: 600; color: #475569; }
.skills .row { gap: 4px; }
.skills p { margin: 0; color: #475569; font-size: 11px; }
.has { background: #dcfce7; color: #166534; }
.lacks { background: #fef3c7; color: #92400e; }
@media (prefers-color-scheme: dark) {
  .card { color: #f1f5f9; border-color: #334155; background: #1e293b; }
  button, a.link { border-color: #475569; background: #0f172a; color: #f1f5f9; }
  button.primary { background: #f8fafc; color: #0f172a; border-color: #f8fafc; }
  .skills { border-top-color: #334155; }
  .skills h4, .skills p { color: #cbd5e1; }
  .has { background: #14532d; color: #bbf7d0; }
  .lacks { background: #78350f; color: #fde68a; }
}
`;

/** Skills found for each job this page showed, so moving back to a job does not ask again. */
const skillsCache = new Map<string, SkillsMatch | null>();

function chip(doc: Document, text: string, bg: string, fg: string, title = ''): HTMLElement {
  const el = doc.createElement('span');
  el.className = 'chip';
  el.style.background = bg;
  el.style.color = fg;
  el.textContent = text;
  if (title) el.title = title;
  return el;
}

/** Whether a link leaves LinkedIn for the company's own site (false for a malformed one). */
function companySite(url: string): boolean {
  try {
    const u = new URL(url);
    return /^https?:$/.test(u.protocol) && !HOST.test(u.hostname);
  } catch {
    return false;
  }
}

function button(doc: Document, text: string, onClick: (b: HTMLButtonElement) => void, primary = false): HTMLButtonElement {
  const b = doc.createElement('button');
  b.type = 'button';
  b.textContent = text;
  if (primary) b.className = 'primary';
  b.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    onClick(b);
  });
  return b;
}

function markSaved(btn: HTMLButtonElement): void {
  btn.disabled = true;
  btn.textContent = 'Saved';
  btn.style.background = '#dbeafe';
  btn.style.color = '#1e40af';
  btn.style.borderColor = '#bfdbfe';
}

/** The card's shadow root, made on first use. */
function rootOf(doc: Document, anchor: HTMLElement): ShadowRoot {
  let host = anchor.querySelector<HTMLElement>(`[${CARD_ATTR}]`);
  if (!host) {
    host = doc.createElement('div');
    host.setAttribute(CARD_ATTR, '');
    anchor.appendChild(host);
  }
  return host.shadowRoot ?? host.attachShadow({ mode: 'open' });
}

function renderSkills(doc: Document, box: HTMLElement, match: SkillsMatch | null | undefined): void {
  box.textContent = '';
  if (match === undefined) {
    const p = doc.createElement('p');
    p.textContent = 'Reading the skills this job asks for...';
    box.appendChild(p);
    return;
  }
  if (!match || (!match.matched.length && !match.missing.length)) {
    const p = doc.createElement('p');
    p.textContent = match ? 'This posting names no skills Wera knows.' : 'Add a resume in Wera to see which skills you have for this job.';
    box.appendChild(p);
    return;
  }
  for (const [label, list, cls] of [['Your resume has', match.matched, 'has'], ['Your resume lacks', match.missing, 'lacks']] as const) {
    if (!list.length) continue;
    const h = doc.createElement('h4');
    h.textContent = `${label} (${list.length})`;
    const row = doc.createElement('div');
    row.className = 'row';
    for (const s of list.slice(0, 20)) {
      const c = doc.createElement('span');
      c.className = `chip ${cls}`;
      c.textContent = s;
      row.appendChild(c);
    }
    box.append(h, row);
  }
}

function renderCard(doc: Document, anchor: HTMLElement, draft: JobDraft, res: BadgeResult | null, isCurrent: () => boolean): void {
  const key = `${draft.url}|${draft.title}|${draft.company}`;
  const root = rootOf(doc, anchor);
  root.host.setAttribute(CARD_ATTR, key);
  root.textContent = '';
  const style = doc.createElement('style');
  style.textContent = STYLE;
  const card = doc.createElement('div');
  card.className = 'card';
  card.setAttribute('role', 'region');
  card.setAttribute('aria-label', 'Wera');
  root.append(style, card);

  const row = doc.createElement('div');
  row.className = 'row';
  card.appendChild(row);

  const score = res?.score ?? null;
  const isWera = res?.source === 'wera';
  const scoreBg = score == null ? '#e2e8f0' : score >= 80 ? '#dcfce7' : score >= 65 ? '#dbeafe' : '#f1f5f9';
  const scoreFg = score == null ? '#475569' : score >= 80 ? '#166534' : score >= 65 ? '#1e40af' : '#334155';
  const scoreText = score != null ? (isWera ? `Wera ${score}% Match` : `Wera ~${score}% Match`) : 'Wera';
  const scoreChip = chip(doc, scoreText, scoreBg, scoreFg, isWera ? 'Wera fit score for your profile' : 'Quick skill match against your resume');
  scoreChip.setAttribute('data-wera-li-score', '');
  row.appendChild(scoreChip);

  if (res?.status && STATUS_STYLE[res.status]) {
    const [label, bg, fg] = STATUS_STYLE[res.status]!;
    row.appendChild(chip(doc, label, bg, fg));
  }
  if (res?.sponsors) row.appendChild(chip(doc, 'Sponsors visas', '#ecfdf5', '#065f46'));
  if (res?.early) row.appendChild(chip(doc, 'Early applicant', '#fef3c7', '#92400e'));
  if (res?.repost) row.appendChild(chip(doc, 'Applied before', '#fee2e2', '#991b1b'));

  if (res?.applyUrl && companySite(res.applyUrl)) {
    const a = doc.createElement('a');
    a.className = 'link';
    a.href = res.applyUrl;
    a.target = '_blank';
    a.rel = 'noreferrer';
    a.textContent = 'Company site ↗';
    row.appendChild(a);
  }

  const actions = doc.createElement('div');
  actions.className = 'actions';
  row.appendChild(actions);

  // Skills: read from the posting when first opened (word matching against the resume, no AI).
  const skills = doc.createElement('div');
  skills.className = 'skills';
  skills.hidden = true;
  skills.id = 'wera-li-skills';
  const toggle = button(doc, 'Skills ▾', (b) => {
    skills.hidden = !skills.hidden;
    b.textContent = skills.hidden ? 'Skills ▾' : 'Skills ▴';
    b.setAttribute('aria-expanded', String(!skills.hidden));
    if (skills.hidden) return;
    if (skillsCache.has(key)) return renderSkills(doc, skills, skillsCache.get(key));
    renderSkills(doc, skills, undefined);
    void sendSafe<SkillsMatch | null>({ type: 'wera:job-skills', title: draft.title, description: draft.description || draft.title }).then((m) => {
      skillsCache.set(key, m ?? null);
      if (isCurrent() && skills.isConnected) renderSkills(doc, skills, m ?? null);
    });
  });
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-controls', skills.id);
  actions.appendChild(toggle);

  if (!res?.status) {
    actions.appendChild(button(doc, 'Save to Wera', (saveBtn) => {
      saveBtn.disabled = true;
      saveBtn.textContent = 'Saving...';
      // The background answers with the saved job's badge, or null when it could not save.
      void sendSafe<BadgeResult | null>({ type: 'wera:job-board-save', item: { key, url: draft.url, title: draft.title, company: draft.company, text: draft.description || `${draft.title} ${draft.company}` } }).then((saved) => {
        if (saved) {
          markSaved(saveBtn);
        } else {
          saveBtn.disabled = false;
          saveBtn.textContent = 'Save to Wera';
        }
      });
    }));
  }

  // Tailoring is written and checked in the panel: it saves the job if need be and starts there (#446).
  actions.appendChild(button(doc, 'Tailor resume', () => void sendSafe({ type: 'wera:panel-ensure', open: true, tailor: true })));
  actions.appendChild(button(doc, 'Open Wera', () => void sendSafe({ type: 'wera:panel-ensure', open: true }), true));
  card.appendChild(skills);
}

/** Watches LinkedIn job detail panes and renders the inline Wera match & action card. */
export function watchLinkedInCard(doc: Document): () => void {
  if (!HOST.test(doc.location?.hostname ?? '')) return () => {};
  let lastKey = '';
  let timer = 0;

  const update = () => {
    if (!extensionAlive()) return;
    const pane = linkedInDetailPane(doc);
    if (!pane) return;
    const draft = readLinkedInJob(doc, doc.location.href);
    if (!draft) return;
    const anchor = pane.querySelector<HTMLElement>('.job-details-jobs-unified-top-card__container--two-pane, .jobs-unified-top-card__content--two-pane, .job-details-jobs-unified-top-card__primary-description-container, .jobs-unified-top-card') ?? pane.firstElementChild as HTMLElement | null;
    if (!anchor) return;
    const key = `${draft.url}|${draft.title}|${draft.company}`;
    if (key === lastKey && anchor.querySelector(`[${CARD_ATTR}]`)) return;
    lastKey = key;
    const isCurrent = () => lastKey === key;
    renderCard(doc, anchor, draft, null, isCurrent);
    const query: BadgeQuery = { key, url: draft.url, title: draft.title, company: draft.company, text: `${draft.title} ${draft.company} ${draft.description}`.slice(0, 1200) };
    // The background answers with one badge per query, in order.
    void sendSafe<BadgeResult[] | null>({ type: 'wera:job-badges', items: [query] }).then((results) => {
      if (isCurrent() && anchor.isConnected) renderCard(doc, anchor, draft, results?.[0] ?? null, isCurrent);
    });
  };

  const schedule = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(update, 250);
  };

  // The card's own changes happen in its shadow root, which this observer does not see.
  const obs = new MutationObserver(schedule);
  if (doc.body) obs.observe(doc.body, { childList: true, subtree: true });
  window.addEventListener('popstate', schedule);
  schedule();

  return () => {
    window.clearTimeout(timer);
    obs.disconnect();
    window.removeEventListener('popstate', schedule);
  };
}

/** Whether a page is LinkedIn's job browsing (a search, a collection or a posting), where the card stands in for the panel. */
export function linkedInBrowsing(url: string): boolean {
  try {
    const u = new URL(url);
    return HOST.test(u.hostname) && /^\/jobs\/(view|search|collections)(\/|$)/.test(u.pathname);
  } catch {
    return false;
  }
}
