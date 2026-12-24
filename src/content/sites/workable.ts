// Workable: the job and school sections open inline, each with its own Save.
// Two open at once fight over the focus, which hangs the page, and Workable
// fills them itself from the resume, which it needs a moment to read.
import type { JobDraft } from '../../shared/types';
import type { Site } from './types';

export const workable: Site = {
  name: 'Workable',
  matches: (doc) => /^apply\.workable\.com$/i.test(doc.location?.hostname ?? ''),
  noBlocks: true,
  readsResume: 2500,
};

const says = (doc: Document, ui: string) => (doc.querySelector(`[data-ui="${ui}"]`)?.textContent ?? '').replace(/\s+/g, ' ').trim();

/**
 * The posting over a Workable application, which carries no job data: its heading says the title,
 * the place and the kind of work. Where the job is decides the work-rights questions.
 */
export function readWorkableJob(doc: Document, url: string): JobDraft | null {
  if (!workable.matches(doc)) return null;
  const title = says(doc, 'job-title');
  if (!title) return null;
  const meta = (name: string) => doc.querySelector<HTMLMetaElement>(`meta[property="${name}"]`)?.content?.trim() ?? '';
  const named = meta('og:title') || doc.title.replace(/\s*-\s*Application\s*$/i, '');
  const mode = says(doc, 'job-workplace').toLowerCase();
  const type = says(doc, 'job-type').toLowerCase();
  return {
    url,
    company: named.startsWith(title) ? named.slice(title.length).replace(/^\s*[-–|]\s*/, '').trim() : '',
    title,
    location: says(doc, 'job-location'),
    work_mode: /remote/.test(mode) ? 'remote' : /hybrid/.test(mode) ? 'hybrid' : /on-?site/.test(mode) ? 'onsite' : '',
    employment_type: /full/.test(type) ? 'full_time' : /part/.test(type) ? 'part_time' : /contract/.test(type) ? 'contract' : /intern/.test(type) ? 'internship' : '',
    department: says(doc, 'job-department'),
    salary: '',
    industry: '',
    description: (doc.querySelector<HTMLElement>('[data-ui="job-description"]')?.textContent ?? '').trim() || meta('og:description'),
    source: 'page-data',
  };
}
