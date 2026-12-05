// Inline Jobright-style Wera fit & action card inside LinkedIn's job detail pane (#296).
// Shows live match score (from Wera's ATS catalog or instant skill match), status/visa/early
// signals, direct company-site ATS link when available, and 1-click Save + Open Wera triggers.
import { extensionAlive, sendSafe } from '../shared/alive';
import type { BadgeQuery, BadgeResult } from '../shared/jobs';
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

function chip(doc: Document, text: string, bg: string, fg: string, title = ''): HTMLElement {
  const el = doc.createElement('span');
  el.style.cssText = `display:inline-flex;align-items:center;padding:2px 8px;border-radius:999px;background:${bg};color:${fg};font-size:11px;font-weight:600;line-height:1.4;white-space:nowrap;`;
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

function markSaved(btn: HTMLButtonElement): void {
  btn.disabled = true;
  btn.textContent = 'Saved';
  btn.style.background = '#dbeafe';
  btn.style.color = '#1e40af';
  btn.style.borderColor = '#bfdbfe';
}

function renderCard(doc: Document, host: HTMLElement, draft: JobDraft, res: BadgeResult | null): void {
  const key = `${draft.url}|${draft.title}|${draft.company}`;
  let card = host.querySelector<HTMLElement>(`[${CARD_ATTR}]`);
  if (!card) {
    card = doc.createElement('div');
    card.setAttribute(CARD_ATTR, key);
    card.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:10px 0 4px;padding:8px 12px;border-radius:10px;border:1px solid #e2e8f0;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;font-size:12px;color:#0f172a;';
    host.appendChild(card);
  }
  card.setAttribute(CARD_ATTR, key);
  card.textContent = '';

  const score = res?.score ?? null;
  const isWera = res?.source === 'wera';
  const scoreBg = score == null ? '#e2e8f0' : score >= 80 ? '#dcfce7' : score >= 65 ? '#dbeafe' : '#f1f5f9';
  const scoreFg = score == null ? '#475569' : score >= 80 ? '#166534' : score >= 65 ? '#1e40af' : '#334155';
  const scoreText = score != null ? (isWera ? `Wera ${score}% Match` : `Wera ~${score}% Match`) : 'Wera';
  card.appendChild(chip(doc, scoreText, scoreBg, scoreFg, isWera ? 'Wera fit score for your profile' : 'Quick skill match against your resume'));

  if (res?.status && STATUS_STYLE[res.status]) {
    const [label, bg, fg] = STATUS_STYLE[res.status]!;
    card.appendChild(chip(doc, label, bg, fg));
  }
  if (res?.sponsors) card.appendChild(chip(doc, 'Sponsors visas', '#ecfdf5', '#065f46'));
  if (res?.early) card.appendChild(chip(doc, 'Early applicant', '#fef3c7', '#92400e'));
  if (res?.repost) card.appendChild(chip(doc, 'Applied before', '#fee2e2', '#991b1b'));

  if (res?.applyUrl && companySite(res.applyUrl)) {
    const a = doc.createElement('a');
    a.href = res.applyUrl;
    a.target = '_blank';
    a.rel = 'noreferrer';
    a.textContent = 'Company site ↗';
    a.style.cssText = 'display:inline-flex;align-items:center;padding:2px 8px;border-radius:999px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;font-size:11px;font-weight:600;text-decoration:none;';
    card.appendChild(a);
  }

  const actions = doc.createElement('div');
  actions.style.cssText = 'display:inline-flex;align-items:center;gap:6px;margin-left:auto;';

  if (!res?.status) {
    const saveBtn = doc.createElement('button');
    saveBtn.type = 'button';
    saveBtn.textContent = 'Save to Wera';
    saveBtn.style.cssText = 'padding:4px 10px;border-radius:999px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;font-size:11px;font-weight:600;cursor:pointer;';
    saveBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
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
    });
    actions.appendChild(saveBtn);
  }

  const openBtn = doc.createElement('button');
  openBtn.type = 'button';
  openBtn.textContent = 'Open Wera';
  openBtn.style.cssText = 'padding:4px 10px;border-radius:999px;border:none;background:#0f172a;color:#fff;font-size:11px;font-weight:600;cursor:pointer;';
  openBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    void sendSafe({ type: 'wera:panel-ensure', open: true });
  });
  actions.appendChild(openBtn);
  card.appendChild(actions);
}

/** Watches LinkedIn job detail panes and renders the inline Wera match & action bar. */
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
    renderCard(doc, anchor, draft, null);
    const query: BadgeQuery = { key, url: draft.url, title: draft.title, company: draft.company, text: `${draft.title} ${draft.company} ${draft.description}`.slice(0, 1200) };
    // The background answers with one badge per query, in order.
    void sendSafe<BadgeResult[] | null>({ type: 'wera:job-badges', items: [query] }).then((results) => {
      if (lastKey === key && anchor.isConnected) renderCard(doc, anchor, draft, results?.[0] ?? null);
    });
  };

  const schedule = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(update, 250);
  };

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
