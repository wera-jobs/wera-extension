// Addresses as Wera compares them: by origin (a site) or host. A malformed
// address belongs to no site.

export function originOf(url: string): string {
  try {
    return new URL(url).origin;
  } catch {
    return '';
  }
}

export function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return '';
  }
}

/** The site a host belongs to ("greenhouse.io" for job-boards.greenhouse.io; "acme.co.uk" for careers.acme.co.uk). */
export function siteOf(host: string): string {
  const parts = host.toLowerCase().replace(/:\d+$/, '').split('.').filter(Boolean);
  if (parts.length <= 2) return parts.join('.');
  const [second, last] = parts.slice(-2) as [string, string];
  const n = last.length === 2 && second.length <= 3 ? 3 : 2;
  return parts.slice(-n).join('.');
}

/** The posting an address names: its id, and where in the address the id stands. */
function postingId(url: string): { at: string; id: string } | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  for (const key of ['gh_jid', 'jobId', 'job_id', 'jid', 'jk', 'reqId', 'requisitionId', 'ashby_jid']) {
    const id = u.searchParams.get(key);
    if (id) return { at: `${u.host}?${key}`, id: id.toLowerCase() };
  }
  const parts = u.pathname.split('/').filter(Boolean);
  for (const [i, part] of parts.entries()) {
    const id = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.exec(part)?.[0]
      ?? (/^(jobs?|positions?|postings?|openings?|vacanc(y|ies)|requisitions?)$/i.test(parts[i - 1] ?? '') ? /^\d+(?=-|$)/.exec(part)?.[0] : undefined);
    if (id) return { at: `${u.host}/${parts.slice(0, i).join('/')}`, id: id.toLowerCase() };
  }
  return null;
}

/**
 * Whether two addresses are plainly two postings: an id in the same place
 * of each, and not the same one ("/acme/jobs/1" and "/acme/jobs/2").
 * Addresses without comparable ids say nothing (an application's own
 * address often has another form than its posting's).
 */
export function otherPosting(a: string, b: string): boolean {
  const x = postingId(a);
  const y = postingId(b);
  return !!x && !!y && x.at === y.at && x.id !== y.id;
}
