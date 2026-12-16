// Many company career pages embed the application form from their
// applicant tracking system in an iframe (Greenhouse's "grnhse_iframe",
// Lever, iCIMS...). Wera fills it there too, once it may read that site.

import { deepQueryAll } from './fields';

const ATS_HOSTS =
  /(^|\.)(greenhouse\.io|lever\.co|ashbyhq\.com|myworkdayjobs\.com|myworkdaysite\.com|workday\.com|icims\.com|smartrecruiters\.com|jobvite\.com|bamboohr\.com|workable\.com|recruitee\.com|breezy\.hr|applytojob\.com|teamtailor\.com|personio\.(de|com)|rippling(-ats)?\.com|dover\.(com|io)|gem\.com|paylocity\.com|paycomonline\.(net|com)|dayforcehcm\.com|adp\.com|ultipro\.(com|ca)|ukg\.net|taleo\.net|successfactors\.(com|eu)|sapsf\.(com|eu)|oraclecloud\.com|eightfold\.ai|phenompeople\.com|avature\.net|brassring\.com|csod\.com|polymer\.co|pinpointhq\.com|jazzhr\.com)$/;
const APPLY_PATH = /apply|application|job|career|candidate/i;

// Where applications themselves are served, not the vendors' own sites: "Book a demo" on
// www.greenhouse.io or www.workable.com is a sales form like any other.
const APPLICANT_HOSTS =
  /^((job-)?boards(\.eu)?\.greenhouse\.io|jobs(\.eu)?\.lever\.co|jobs\.ashbyhq\.com|(jobs|careers)\.smartrecruiters\.com|(jobs|app)\.jobvite\.com|apply\.workable\.com|ats\.rippling\.com|app\.dover\.com|jobs\.gem\.com|recruiting\.paylocity\.com|(workforcenow|recruiting2?|myjobs)\.adp\.com|smartapply\.indeed\.com)$|\.(myworkdayjobs\.com|myworkdaysite\.com|icims\.com|applytojob\.com|rippling-ats\.com|taleo\.net|successfactors\.(com|eu)|sapsf\.(com|eu)|oraclecloud\.com|dayforcehcm\.com|paycomonline\.(net|com)|phenompeople\.com|eightfold\.ai|avature\.net|csod\.com|brassring\.com|ultipro\.(com|ca)|ukg\.net|polymer\.co|jobs\.personio\.(de|com))$|^(?!www\.)[^.]+\.(bamboohr\.com|recruitee\.com|breezy\.hr|teamtailor\.com|pinpointhq\.com|freshteam\.com)$/i;

/** Whether a host serves applications for employers (an applicant system's own pages, not its vendor's marketing site). */
export const isApplicantHost = (host: string) => APPLICANT_HOSTS.test(host);

/**
 * Origins of embedded frames on other sites that look like an application
 * form: a known applicant tracking system, or an apply/job path, and big
 * enough to be a form (not an ad, a video or a captcha).
 */
export function formFrameOrigins(doc: Document): string[] {
  const out = new Set<string>();
  for (const f of deepQueryAll<HTMLIFrameElement>(doc, 'iframe')) {
    let u: URL;
    try {
      u = new URL(f.getAttribute('src') ?? '', doc.location.href);
    } catch {
      continue;
    }
    if ((u.protocol !== 'https:' && u.protocol !== 'http:') || u.origin === doc.location.origin) continue;
    const isKnownAts = ATS_HOSTS.test(u.hostname);
    if (!isKnownAts && !APPLY_PATH.test(u.pathname + u.search)) continue;
    const r = f.getBoundingClientRect();
    // jsdom and frames not laid out yet report 0; known ATS iframes often start at small height before postMessage auto-resize.
    const w = r.width || Number(f.getAttribute('width')) || 0;
    const h = r.height || Number(f.getAttribute('height')) || 0;
    if ((w || h) && (isKnownAts ? (w > 0 && w < 200) || (h > 0 && h <= 2) : (w < 200 || h < 150))) continue;
    out.add(u.origin);
  }
  return [...out].slice(0, 4);
}
