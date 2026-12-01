// Dealbreakers at the top of the panel, before any filling (#273): what in
// the posting rules the person out by their own details, quoted, plus what
// Wera's scoring already found (a blocker, no sponsorship).
import { useEffect, useMemo, useState } from 'react';
import { OctagonAlert } from 'lucide-react';
import { dealbreakers, type Dealbreaker } from '../content/dealbreakers';
import type { ApplicantView, WeraApi, WeraJob } from '../shared/api';
import { loadProfileCache } from '../shared/profileCache';
import type { CompanyApplication } from '../shared/history';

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

const STATUS: Record<string, string> = { applied: 'applied', interviewing: 'interviewing', offer: 'an offer', rejected: 'rejected' };
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '');

/**
 * Applying again (#274): the same role applied to lately under another address (a repost, another
 * city), or other recent applications at this company (many employers wait months between them).
 */
export function AppliedBefore({ api, company, title, jobId }: { api: WeraApi | null; company: string; title: string; jobId: number | null }) {
  const key = `${company}|${title}|${jobId ?? ''}`;
  const [state, setState] = useState<{ key: string; list: CompanyApplication[] }>({ key: '', list: [] });
  useEffect(() => {
    if (!api || !company) return;
    let gone = false;
    void api.jobHistory(company, title, jobId).then((l) => !gone && setState({ key, list: l }), () => {});
    return () => {
      gone = true;
    };
  }, [api, company, title, jobId, key]);
  const list = state.key === key ? state.list : [];
  if (!api || !company || !list.length) return null;
  const same = list.filter((a) => a.same_role);
  const rejected = list.find((a) => a.status === 'rejected');
  return (
    <section aria-label="Applied here before" className="space-y-1 rounded-card border border-warn/40 bg-warn/5 px-3 py-2.5 text-xs">
      {same.length > 0 ? (
        <p className="font-medium">You applied to this role at {company}{same[0]!.applied_at ? ` on ${when(same[0]!.applied_at)}` : ''}, under another address ({STATUS[same[0]!.status] ?? same[0]!.status}). It looks like a repost.</p>
      ) : (
        <p className="font-medium">You applied to {list.length} other role{list.length === 1 ? '' : 's'} at {company} in the last six months.</p>
      )}
      <ul className="space-y-0.5 text-[11px] text-muted">
        {list.slice(0, 3).map((a) => (
          <li key={a.job_id}>
            <a href={api.dashboardUrl(`/jobs/${a.job_id}`)} target="_blank" rel="noreferrer" className="hover:text-text hover:underline">{a.title}</a> · {STATUS[a.status] ?? a.status}{a.applied_at ? ` ${when(a.applied_at)}` : ''}
          </li>
        ))}
      </ul>
      {rejected && <p className="text-[11px] text-muted">Many employers wait three to six months after a rejection before considering a new application.</p>}
    </section>
  );
}
