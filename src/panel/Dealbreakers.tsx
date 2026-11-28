// Dealbreakers at the top of the panel, before any filling (#273): what in
// the posting rules the person out by their own details, quoted, plus what
// Wera's scoring already found (a blocker, no sponsorship).
import { useEffect, useMemo, useState } from 'react';
import { OctagonAlert } from 'lucide-react';
import { dealbreakers, type Dealbreaker } from '../content/dealbreakers';
import type { ApplicantView, WeraApi, WeraJob } from '../shared/api';
import { loadProfileCache } from '../shared/profileCache';

/** The person's details: the panel's cached copy at once, else asked of Wera. */
function useApplicantView(api: WeraApi | null): ApplicantView | null {
  const [view, setView] = useState<ApplicantView | null>(null);
  useEffect(() => {
    if (!api) return;
    let gone = false;
    void loadProfileCache(api.server).then(async (cached) => {
      const v = cached?.view ?? (await api.applicant().catch(() => null));
      if (!gone) setView(v);
    }, () => {});
    return () => {
      gone = true;
    };
  }, [api]);
  return view;
}

export function Dealbreakers({ api, text, job }: { api: WeraApi | null; text: string; job: WeraJob | null }) {
  const view = useApplicantView(api);
  const found = useMemo<Dealbreaker[]>(() => {
    const own = view ? dealbreakers(text, { ...view.applicant, experience: view.experience }) : [];
    // What Wera's scoring found on a saved job, unless the posting's own sentence already says it.
    if (job?.sponsorship === 'no' && view?.applicant.needs_sponsorship === 'yes' && !own.some((d) => d.kind === 'sponsorship')) {
      own.unshift({ kind: 'sponsorship', why: "This company doesn't sponsor visas for this role, and you need sponsorship", quote: '' });
    }
    if (job?.fit_parts?.blocker && !own.some((d) => d.kind === 'clearance' || d.kind === 'citizenship')) {
      own.unshift({ kind: 'clearance', why: 'Something in the posting rules you out (a clearance, citizenship or license)', quote: '' });
    }
    return own;
  }, [view, text, job]);
  if (!found.length) return null;
  return (
    <section aria-label="Before you apply" className="space-y-1.5 rounded-card border border-bad/40 bg-bad/5 px-3 py-2.5 text-xs">
      <p className="flex items-center gap-1.5 font-semibold text-bad"><OctagonAlert className="size-3.5" /> Before you apply</p>
      <ul className="space-y-1.5">
        {found.map((d) => (
          <li key={d.kind}>
            <p className="text-text">{d.why}.</p>
            {d.quote && <q className="block text-[11px] text-muted italic">{d.quote}</q>}
          </li>
        ))}
      </ul>
    </section>
  );
}
