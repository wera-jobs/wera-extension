// LinkedIn Easy Apply. Runs inside the Easy Apply modal dialog over a
// job listing. Steps advance via "Next" and "Review" buttons with
// aria-labels ("Continue to next step", "Review your application"),
// and a progress bar shows how far along the modal is.
import { payFromText } from '../../shared/facts';
import { scrub } from '../../shared/traps';
import type { FieldPurpose, JobDraft } from '../../shared/types';
import type { Field } from '../fields';
import type { Site, Step } from './types';

const HOST = /(^|\.)linkedin\.com$/i;

const DETAIL_PANE = '.jobs-search__job-details--wrapper, .scaffold-layout__detail, .job-view-layout, .jobs-details__main-content';

/** Canonical LinkedIn job URL ("https://www.linkedin.com/jobs/view/<id>") when on a LinkedIn job page. */
export function canonicalLinkedInUrl(raw: string): string {
  try {
    const u = new URL(raw);
    if (!HOST.test(u.hostname) || !u.pathname.startsWith('/jobs/')) return raw;
    const cur = u.searchParams.get('currentJobId');
    if (cur && /^\d{5,}$/.test(cur)) return `https://www.linkedin.com/jobs/view/${cur}`;
    const m = /^\/jobs\/view\/(?:[^/]+-)?(\d{5,})(?:\/.*)?$/.exec(u.pathname);
    if (m?.[1]) return `https://www.linkedin.com/jobs/view/${m[1]}`;
  } catch {
    // not a valid URL
  }
  return raw;
}

function isLinkedInHost(doc: Document, url?: string): boolean {
  if (HOST.test(doc.location?.hostname ?? '')) return true;
  if (!url) return false;
  try {
    return HOST.test(new URL(url).hostname);
  } catch {
    return false;
  }
}

/** The right-hand job detail pane on LinkedIn search/collections/view pages, or null. */
export function linkedInDetailPane(doc: Document, url?: string): HTMLElement | null {
  if (!isLinkedInHost(doc, url)) return null;
  return doc.querySelector<HTMLElement>(DETAIL_PANE);
}

const cleanText = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

/**
 * Extracts a structured JobDraft directly from LinkedIn's job detail pane DOM
 * so QuickMatch, Dealbreakers, inline fit cards, and 1-click Save never get
 * polluted by the 25 unrelated cards in the left-hand search list (#296).
 */
export function readLinkedInJob(doc: Document, url: string): JobDraft | null {
  if (!isLinkedInHost(doc, url)) return null;
  const pane = linkedInDetailPane(doc, url);
  if (!pane) return null;
  const title = cleanText(pane.querySelector('.job-details-jobs-unified-top-card__job-title, .t-24.job-details-jobs-unified-top-card__job-title, .jobs-unified-top-card__job-title, h1'));
  const company = cleanText(pane.querySelector('.job-details-jobs-unified-top-card__company-name, .jobs-unified-top-card__company-name, [data-company-name="true"]'));
  if (!title || !company) return null;
  const meta = cleanText(pane.querySelector('.job-details-jobs-unified-top-card__primary-description-container, .jobs-unified-top-card__primary-description'));
  const location = meta.split(/[·•|]/)[0]?.trim() ?? '';
  const pills = [...pane.querySelectorAll('.job-details-preferences-and-skills__pill, .job-details-jobs-unified-top-card__job-insight, li.jobs-unified-top-card__job-insight')]
    .map((el) => cleanText(el)).join(' ');
  const combinedMeta = `${meta} ${pills}`;
  const work_mode = /\bremote\b/i.test(combinedMeta) ? 'remote' : /\bhybrid\b/i.test(combinedMeta) ? 'hybrid' : /\bon[- ]?site\b/i.test(combinedMeta) ? 'onsite' : '';
  const descEl = pane.querySelector('#job-details, .jobs-description__content, .jobs-description-content__text, article.jobs-description__container');
  const rawDesc = (descEl?.textContent ?? '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, 24000);
  const description = scrub(rawDesc).clean;
  const pillPay = pills.replace(/\/(yr|year|hr|hour)\s*-\s*/gi, ' - ');
  const salary = payFromText(`Salary: ${pillPay}`) || payFromText(description) || '';
  return {
    url: canonicalLinkedInUrl(url),
    company,
    title,
    location,
    work_mode,
    employment_type: /\bfull[- ]?time\b/i.test(combinedMeta) ? 'full-time' : /\bintern(ship)?\b/i.test(combinedMeta) ? 'internship' : /\bcontract\b/i.test(combinedMeta) ? 'contract' : '',
    department: '',
    salary,
    industry: '',
    description,
    source: 'page-data',
  };
}

function modal(doc: Document): HTMLElement | null {
  return doc.querySelector<HTMLElement>('.jobs-easy-apply-modal, [data-test-modal-id="easy-apply-modal"], [role="dialog"].artdeco-modal');
}

const NAMES: [RegExp, FieldPurpose][] = [
  [/phoneNumber-nationalNumber|phone-number/i, 'phone'],
  [/phoneNumber-country/i, 'phone_code'],
  [/emailAddress|email-address/i, 'email'],
  [/firstName|first-name/i, 'first_name'],
  [/lastName|last-name/i, 'last_name'],
  [/location-geo|city-input/i, 'city'],
  [/jobs-document-upload-file-input/i, 'resume'],
];

function purpose(f: Field): FieldPurpose | null | undefined {
  const key = `${f.el.id} ${f.el.getAttribute('name') ?? ''} ${f.el.className ?? ''}`;
  for (const [re, p] of NAMES) if (re.test(key)) return p;
  return undefined;
}

function next(doc: Document): HTMLElement | null {
  const root = modal(doc) ?? doc;
  const btn = root.querySelector<HTMLElement>(
    'button[data-easy-apply-next-button], button[aria-label="Continue to next step"], button[aria-label="Review your application"]',
  );
  if (btn && !(btn as HTMLButtonElement).disabled) return btn;
  return null;
}

function step(doc: Document): Step | null {
  const root = modal(doc);
  if (!root) return null;
  const bar = root.querySelector<HTMLProgressElement>('progress[max], [role="progressbar"][aria-valuenow]');
  const heading = (root.querySelector('h3, h2')?.textContent ?? '').replace(/\s+/g, ' ').trim();
  if (bar) {
    const val = Number(bar.getAttribute('value') ?? bar.getAttribute('aria-valuenow') ?? 0);
    const max = Number(bar.getAttribute('max') ?? bar.getAttribute('aria-valuemax') ?? 100);
    if (max > 0) {
      const pct = Math.min(100, Math.max(0, Math.round((val / max) * 100)));
      return { name: heading || `${pct}%`, index: Math.max(1, Math.round(pct / 25)), total: 4 };
    }
  }
  return heading ? { name: heading, index: 1, total: 1 } : null;
}

export const linkedin: Site = {
  name: 'LinkedIn',
  matches: (doc) => HOST.test(doc.location?.hostname ?? '') && !!modal(doc),
  purpose,
  next,
  step,
  pace: 80,
};
