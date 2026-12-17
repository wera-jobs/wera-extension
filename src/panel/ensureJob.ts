// Shared helper for turning the current browser page into a JobDraft Wera
// can save (page JSON-LD / site-extracted draft -> AI extract -> fallback).
import type { WeraApi } from '../shared/api';
import { payFromText } from '../shared/facts';
import { log } from '../shared/log';
import type { JobDraft } from '../shared/types';
import type { PanelPageState } from './usePanelPage';

/** Best-effort draft scraped locally from the page without calling AI. */
export function localDraftOfPage(page: PanelPageState): JobDraft {
  const existing = page.info?.draft ?? page.handle.draft;
  if (existing) return existing;
  const text = page.info?.text ?? '';
  const title = (page.handle.title || document.title || '').trim();
  const company = (page.handle.company || '').trim();
  return {
    url: location.href,
    company,
    title,
    location: '',
    work_mode: '',
    employment_type: '',
    department: '',
    salary: payFromText(text) ?? '',
    industry: '',
    description: text,
    source: 'manual',
  };
}

/**
 * Reads a JobDraft for the current page: prefers structured page data
 * (JSON-LD or site extractor), otherwise asks `/api/ext/extract`.
 */
export async function readPageDraft(
  api: WeraApi,
  page: PanelPageState,
  opts: { allowFallback?: boolean } = {},
): Promise<JobDraft | null> {
  const data = page.info?.draft ?? page.handle.draft;
  const text = page.info?.text ?? '';
  // The pay the panel shows from the page's text is saved with the job, when its job data names none (#430).
  if (data?.title && data.company) return data.salary ? data : { ...data, salary: payFromText(data.description || text) };
  const extracted = text.length >= 200
    ? await api.extract(location.href, document.title, text).catch((e: unknown) => {
        log.warn('panel', 'reading the posting failed', e);
        return null;
      })
    : null;
  if (extracted?.is_job_posting && extracted.title && extracted.company) return extracted.salary ? extracted : { ...extracted, salary: payFromText(extracted.description || text) };
  if (opts.allowFallback) {
    const local = localDraftOfPage(page);
    if (local.title && local.company && local.description.length >= 200) {
      return { ...local, source: 'page-data' };
    }
  }
  return null;
}
