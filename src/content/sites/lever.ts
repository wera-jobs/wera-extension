// Lever (jobs.lever.co): one page, fields named for what they hold
// ("name", "org", "urls[LinkedIn]", "eeo[gender]"), the employer's own
// questions in "cards[…]".
import type { FieldPurpose, JobDraft } from '../../shared/types';
import type { Field } from '../fields';
import type { Site } from './types';

const NAMES: Record<string, FieldPurpose | null> = {
  name: 'full_name', email: 'email', phone: 'phone', location: 'location', org: 'current_company', resume: 'resume',
  'urls[LinkedIn]': 'linkedin', 'urls[GitHub]': 'github', 'urls[Twitter]': 'twitter', 'urls[Portfolio]': 'portfolio', 'urls[Other]': null,
  'eeo[gender]': 'gender', 'eeo[race]': 'race', 'eeo[veteran]': 'veteran', 'eeo[disability]': 'disability',
  // "Additional information": where a cover letter goes on Lever.
  comments: 'cover_letter',
};

function purpose(f: Field): FieldPurpose | null | undefined {
  const name = f.el.getAttribute('name') ?? '';
  return name in NAMES ? NAMES[name] : undefined;
}

export const lever: Site = {
  name: 'Lever',
  matches: (doc) => /^jobs(\.eu)?\.lever\.co$/i.test(doc.location?.hostname ?? ''),
  purpose,
  // Lever reads an attached resume and overwrites the name, email, phone and more.
  readsResume: 2500,
};

const clip = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').replace(/\s*\/\s*$/, '').trim();

/**
 * The posting a Lever page shows, posting or /apply (which has no job data):
 * its heading, the company from the page title, and the categories under the
 * heading (#411). Null off Lever or without a heading.
 */
export function readLeverJob(doc: Document, url: string): JobDraft | null {
  if (!lever.matches(doc)) return null;
  const head = doc.querySelector('.posting-headline');
  const title = clip(head?.querySelector('h2'));
  if (!title) return null;
  const cats = head?.querySelector('.posting-categories') ?? doc.querySelector('.posting-categories');
  const pageTitle = (doc.querySelector<HTMLMetaElement>('meta[property="og:title"]')?.content || doc.title).trim();
  const slug = (new URL(url).pathname.split('/').filter(Boolean)[0] ?? '').replace(/[-_]+/g, ' ');
  const lead = pageTitle.endsWith(title) ? pageTitle.slice(0, -title.length).replace(/\s*[-–|:]\s*$/, '').trim() : '';
  const company = lead || slug.replace(/\b\w/g, (c) => c.toUpperCase());
  const place = clip(cats?.querySelector('.location'));
  const mode = clip(cats?.querySelector('.workplaceTypes')).toLowerCase();
  const body = [...doc.querySelectorAll('[data-qa="job-description"], .section-wrapper .section.page-centered:not(.application-form)')]
    .filter((s) => !s.closest('form'))
    .map((s) => (s as HTMLElement).innerText ?? s.textContent ?? '')
    .join('\n\n')
    .trim();
  return {
    url,
    company,
    title,
    location: place,
    work_mode: /remote/.test(mode) ? 'remote' : /hybrid/.test(mode) ? 'hybrid' : /on-?site|in.?office/.test(mode) ? 'onsite' : '',
    employment_type: ({ 'full-time': 'full_time', 'part-time': 'part_time', contract: 'contract', contractor: 'contract', intern: 'internship', internship: 'internship' } as Record<string, string>)[clip(cats?.querySelector('.commitment')).toLowerCase()] ?? '',
    department: clip(cats?.querySelector('.department')),
    salary: '',
    industry: '',
    description: body || doc.querySelector<HTMLMetaElement>('meta[property="og:description"]')?.content?.trim() || '',
    source: 'page-data',
  };
}
