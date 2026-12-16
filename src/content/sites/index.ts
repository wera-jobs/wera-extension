// Site rules: what Wera knows about the application systems people meet
// most (Workday, Greenhouse, Lever, Ashby, Jobvite, Workable). Each knows its site's own
// field names, how its widgets behave, where its way forward is and which
// step the user is on (how it fills its widgets is in sites/fill.ts).
// Wera's general rules handle everything a site rule leaves alone, and
// every other site.
import type { Site } from './types';
export type { Site, Step } from './types';
import { ashby } from './ashby';
import { EXTRA_SITES } from './ats';
import { MORE_SITES } from './more';
import { pattern, remoteRules } from '../../shared/remoteRules';
import { greenhouse } from './greenhouse';
import { indeed } from './indeed';
import { jobvite } from './jobvite';
import { lever } from './lever';
import { linkedin } from './linkedin';
import { workable } from './workable';
import { workday } from './workday';

const SITES: Site[] = [workday, greenhouse, lever, ashby, jobvite, workable, linkedin, indeed, ...EXTRA_SITES, ...MORE_SITES];

/** A site from the remote rules (#143): its own names win over a built-in site's for the same host. */
function remoteSite(doc: Document): Site | null {
  const host = doc.location?.hostname ?? '';
  const r = remoteRules()?.sites?.find((s) => pattern(s.hosts)?.test(host));
  if (!r) return null;
  const base = SITES.find((s) => s.matches(doc));
  const fields = (r.fields ?? []).map(([p, purpose]) => [pattern(p)!, purpose] as const);
  return {
    ...base,
    name: r.name,
    baseName: base?.baseName ?? base?.name,
    matches: () => true,
    purpose: (f) => {
      const key = `${f.el.getAttribute('name') ?? ''} ${f.el.id} ${f.el.getAttribute('data-automation-id') ?? ''} ${f.el.getAttribute('data-testid') ?? ''} ${f.label}`;
      for (const [re, p] of fields) if (re.test(key)) return p;
      return base?.purpose?.(f);
    },
    next: (d) => {
      for (const sel of r.next ?? []) {
        try {
          const b = d.querySelector<HTMLElement>(sel);
          if (b) return b;
        } catch {
          // not a selector
        }
      }
      return base?.next?.(d) ?? null;
    },
    gate: (d) => {
      for (const [sel, say] of r.gate ?? []) {
        try {
          if (d.querySelector(sel)) return say;
        } catch {
          // not a selector
        }
      }
      return base?.gate?.(d) ?? null;
    },
    ...(r.pace != null ? { pace: r.pace } : {}),
  };
}

/** The site rules for a document, if Wera has some. Not remembered: a single-page site can change what it shows. */
export function siteFor(doc: Document): Site | null {
  return remoteSite(doc) ?? SITES.find((s) => s.matches(doc)) ?? null;
}
