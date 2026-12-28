// The job the panel is on: its card (fit, title, company, tracker
// status), Save for a posting, and what Wera did when the site confirmed
// an application.
import { AppliedBefore, Dealbreakers } from './Dealbreakers';
import { localDraftOfPage, readPageDraft } from './ensureJob';
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import clsx from 'clsx';
import { Ban, Bookmark, ChevronDown, FileText, PartyPopper, Send, Sparkles, X, Zap } from 'lucide-react';
import { ApiError, type ApplicationStatus, type JobH1B, type JobKeywords, type ResumeSummary, type WeraApi, type WeraJob } from '../shared/api';
import type { JobDraft } from '../shared/types';
import { describeError } from '../shared/errors';
import { applyingSince, markApplying } from '../shared/flow';
import { queuedHere } from '../shared/queue';
import { prettyReason } from '../shared/jobs';
import { log } from '../shared/log';
import { frames, rpc } from '../shared/rpc';
import { NextMatch, useNextMatch } from './AppliedAlert';
import { Traps } from './Traps';
import { TailoredLine, useTailoredScore } from './Tailored';
import { BigButton, Button, Field, INPUT, Notice, Skeleton } from './ui';
import type { PanelPageState } from './usePanelPage';

export function Badge({ className, children }: { className: string; children: ReactNode }) {
  return <span className={clsx('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] leading-4 font-medium whitespace-nowrap', className)}>{children}</span>;
}

/** A job's words as chips: what the user has, then what they lack. */
function Chips({ have, lack, onAdd }: { have: string[]; lack: string[]; onAdd?: (skill: string) => Promise<void> }) {
  const [adding, setAdding] = useState('');
  const [all, setAll] = useState(false);
  const shownHave = all ? have : have.slice(0, 8);
  const shownLack = all ? lack : lack.slice(0, 8);
  const hiddenCount = Math.max(0, have.length - 8) + Math.max(0, lack.length - 8);
  return (
    <div className="flex flex-wrap gap-1">
      {shownHave.map((k) => <Badge key={k} className="border-good/25 bg-good/10 text-good">{k}</Badge>)}
      {shownLack.map((k) => onAdd ? (
        <button key={k} type="button" disabled={!!adding} title={`I have ${k}: add it to my profile and score this job again`}
          onClick={() => {
            setAdding(k);
            void onAdd(k).finally(() => setAdding(''));
          }}
          className="inline-flex items-center gap-0.5 rounded-md border border-dashed border-border bg-surface-2 px-1.5 py-0.5 text-[11px] text-muted hover:border-accent/50 hover:text-text disabled:opacity-60">
          + {k}{adding === k ? '…' : ''}
        </button>
      ) : <Badge key={k} className="border-border bg-surface-2 text-muted">{k}</Badge>)}
      {hiddenCount > 0 && (
        <button type="button" onClick={() => setAll((v) => !v)}
          className="rounded-md px-1.5 py-0.5 text-[11px] font-medium text-accent hover:underline">
          {all ? 'Show fewer' : `+${hiddenCount} more`}
        </button>
      )}
    </div>
  );
}

const PARTS: [keyof NonNullable<WeraJob['fit_parts']>, string][] = [['role', 'Role'], ['seniority', 'Level'], ['skills', 'Skills'], ['domain', 'Domain'], ['location', 'Location']];

/** The ratings a fit score rests on, as small bars. */
function FitParts({ parts }: { parts: NonNullable<WeraJob['fit_parts']> }) {
  return (
    <div className="grid grid-cols-[4.5rem_1fr_1.5rem] items-center gap-x-2 gap-y-1">
      {PARTS.map(([k, label]) => {
        const v = Number(parts[k]);
        return [
          <span key={`${k}l`} className="text-[11px] text-muted">{label}</span>,
          <span key={`${k}b`} className="h-1.5 overflow-hidden rounded-full bg-surface-2"><span className={clsx('block h-full rounded-full', v >= 7 ? 'bg-good' : v >= 4 ? 'bg-warn' : 'bg-bad')} style={{ width: `${v * 10}%` }} /></span>,
          <span key={`${k}n`} className="text-right font-mono text-[11px] text-text">{v}</span>,
        ];
      })}
      {parts.blocker && <span className="col-span-3 text-[11px] text-bad">Something in the posting rules you out (a clearance, citizenship or license).</span>}
    </div>
  );
}

const SPONSORS: Record<string, string> = { yes: 'This job offers visa sponsorship.', no: 'This job does not offer visa sponsorship.' };

/**
 * A job not in Wera yet: how the resume meets the keywords on its page,
 * at once and for free (word matching), before anything is saved. The
 * share is drawn as a bar, and a resume that shows none of the words is
 * told so in words: a bare "0%" reads as something broken. On an
 * application there is no Save button, so the way to the fit score is here.
 */
export function QuickMatch({ api, page, onScore }: { api: WeraApi; page: PanelPageState; onScore?: () => Promise<void> }) {
  // The page's job data when it describes the job in full, else what the page shows.
  const data = page.info?.draft?.description ?? '', shown = page.info?.text ?? '';
  const text = data.length >= shown.length ? data : shown;
  const [keywords, setKeywords] = useState<JobKeywords | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (text.length < 200) return;
    let live = true;
    api.postingKeywords(text).then((k) => live && setKeywords(k), (e: unknown) => log.warn('fit', "matching the page's keywords failed", e));
    return () => {
      live = false;
    };
  }, [api, text]);
  const coverage = keywords?.coverage;
  if (!coverage || coverage.matched.length + coverage.missing.length < 3) return null;
  const total = coverage.matched.length + coverage.missing.length;
  const score = async () => {
    if (!onScore) return;
    setBusy(true);
    setError('');
    try {
      await onScore();
    } catch (e) {
      log.warn('fit', 'saving the job for its score failed', e);
      setError(describeError(e, "Couldn't save this job"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="rounded-card border border-border bg-surface text-xs">
      <button type="button" className="block w-full px-3 py-2.5 text-left" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <span className="flex items-center gap-2">
          <span className="min-w-0 flex-1 font-medium">
            {coverage.matched.length ? <>Quick look: your resume has <span className="font-mono">{coverage.matched.length}</span> of the <span className="font-mono">{total}</span> skills named on this page</>
              : <>Quick look: your resume shows none of the <span className="font-mono">{total}</span> skills named on this page yet</>}
          </span>
          <ChevronDown className={clsx('size-3 shrink-0 text-muted transition-transform', open && 'rotate-180')} />
        </span>
        <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-surface-2" role="img" aria-label={`${coverage.percent}% of the keywords`}>
          <span className={clsx('block h-full rounded-full', coverage.percent >= 60 ? 'bg-good' : coverage.percent >= 30 ? 'bg-accent-2' : 'bg-faint')} style={{ width: `${Math.max(coverage.percent, 2)}%` }} />
        </span>
      </button>
      {open && (
        <div className="space-y-2 border-t border-border px-3 py-2">
          <Chips have={coverage.matched} lack={coverage.missing} />
          <p className="text-faint">Words only. Once the job is saved, Wera reads it for the skills it really asks for, so that count can differ, and your fit score also weighs the role, level and place.{!onScore && ' Save the job to get it.'}</p>
        </div>
      )}
      {onScore && (
        <div className="flex items-center gap-2 border-t border-border px-3 py-2">
          <p className="min-w-0 flex-1 text-[11px] text-muted">{error || 'See how well this job fits you before you apply.'}</p>
          <Button className="shrink-0 px-2 py-1" busy={busy} onClick={() => void score()}>{!busy && <Sparkles className="size-3.5" />} Get fit score</Button>
        </div>
      )}
    </div>
  );
}

/** Why the job scored what it did, and how the resume meets it. */
export function Fit({ api, page }: { api: WeraApi; page: PanelPageState }) {
  const job = page.job;
  const id = job?.id;
  const [open, setOpen] = useState(false);
  const [keywords, setKeywords] = useState<JobKeywords | null>(null);
  const [h1b, setH1b] = useState<JobH1B | null>(null);
  useEffect(() => {
    if (id == null) return;
    let live = true;
    api.jobKeywords(id).then((k) => live && setKeywords(k), (e: unknown) => log.warn('fit', 'loading the job\'s keywords failed', e));
    return () => {
      live = false;
    };
  }, [api, id]);
  useEffect(() => {
    if (id == null || !open || h1b) return;
    api.h1b(id).then(setH1b, (e: unknown) => log.warn('fit', 'loading H-1B filings failed', e));
  }, [api, id, open, h1b]);
  if (!job) return null;
  const coverage = keywords?.coverage;
  const have = coverage?.matched ?? job.skills_matched ?? [];
  const lack = coverage?.missing ?? job.skills_missing ?? [];
  const sponsor = job.sponsorship ? SPONSORS[job.sponsorship] : '';
  // Ruled out by the user's own preferences or the posting's facts: no score will come, so say why (as the dashboard does).
  const ruledOut = job.stage === 'excluded' && job.fit_score == null && (
    <div className="flex items-start gap-2.5 rounded-card border border-border bg-surface px-3 py-2.5 text-xs" role="status">
      <Ban className="mt-0.5 size-3.5 shrink-0 text-bad" />
      <div className="min-w-0">
        <p className="font-medium">Not a match for you, so it has no fit score</p>
        <p className="mt-0.5 text-muted">{job.exclude_reason ? prettyReason(job.exclude_reason) : 'Your preferences rule this job out.'}</p>
        {job.exclude_evidence && <p className="mt-0.5 line-clamp-3 text-faint">“{job.exclude_evidence}”</p>}
      </div>
    </div>
  );
  if (!job.reason && !have.length && !lack.length && !sponsor) return ruledOut || null;
  const total = have.length + lack.length;
  return (
    <>
      {ruledOut}
      <div className="rounded-card border border-border bg-surface text-xs">
        <button type="button" className="flex w-full items-center gap-2 px-3 py-2 text-left" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          <span className="min-w-0 flex-1 font-medium">
            {coverage?.matched.length ? <>Your resume has <span className="font-mono">{coverage.matched.length}</span> of this job's <span className="font-mono">{total}</span> keywords</>
              : ruledOut ? "This job's keywords" : 'Why this fit'}
          </span>
          <ChevronDown className={clsx('size-3 shrink-0 text-muted transition-transform', open && 'rotate-180')} />
        </button>
        {open && (
          <div className="space-y-2 border-t border-border px-3 py-2">
            {job.reason && <p className="text-muted">{job.reason}</p>}
            {job.fit_parts && <FitParts parts={job.fit_parts} />}
            {(have.length > 0 || lack.length > 0) && <Chips have={have} lack={lack} onAdd={async (skill) => {
              try {
                const r = await api.addSkill(skill, job.id);
                if (r.job) page.setJob(r.job);
                setKeywords(null);
                api.jobKeywords(job.id).then(setKeywords, () => {});
              } catch (e) {
                log.warn('fit', 'adding the skill failed', e);
              }
            }} />}
            {lack.length > 0 && <p className="text-[11px] text-faint">Have one of these? Tap it to add it to your profile, and Wera scores this job again.</p>}
            {sponsor && <p className="text-muted">{sponsor}</p>}
            {job.early && <p className="text-good">Posted in the last three days: you would be an early applicant.</p>}
            {!!job.also_in?.length && <p className="text-muted">Also posted in {job.also_in.slice(0, 4).join(', ')}{job.also_in.length > 4 ? ` and ${job.also_in.length - 4} more` : ''}.</p>}
            {h1b?.matched && h1b.filings > 0 && <p className="text-muted">{job.company} filed {h1b.filings} H-1B petition{h1b.filings === 1 ? '' : 's'}.</p>}
          </div>
        )}
      </div>
    </>
  );
}

/** How long Apply with Wera waits for an application to open before it says it didn't. */
export const APPLY_WAIT_MS = 10_000;

/**
 * Whether Apply with Wera pressed the page's button and no application
 * opened: the press is still waiting after APPLY_WAIT_MS and this tab
 * still shows the posting. An application here or in a new tab takes the
 * press (see shared/flow), so it never says so wrongly. Survives a site
 * that reloads the posting instead of opening a form.
 */
function useApplyStuck(tabId: number | null, pressed: number): boolean {
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    if (tabId == null) return;
    let gone = false;
    let timer = 0;
    const check = async () => {
      const at = await applyingSince(tabId).catch(() => null);
      if (gone) return;
      if (at == null) return setStuck(false);
      const left = at + APPLY_WAIT_MS - Date.now();
      if (left <= 0) setStuck(true);
      else timer = window.setTimeout(() => void check(), left + 50);
    };
    void check();
    return () => {
      gone = true;
      window.clearTimeout(timer);
    };
  }, [tabId, pressed]);
  return stuck;
}

/** A posting: apply from here, save it (with its fit), or say how to apply. */
export function Posting({ api, page, tabId, onUseForm, addRequest, onAddDone, tailorRequest = 0 }: {
  api: WeraApi; page: PanelPageState; tabId: number | null; onUseForm?: () => void; addRequest?: AddRequest; onAddDone?: () => void;
  /** Goes up each time "Tailor resume" is pressed on the page (LinkedIn's card): saves the job when it is new, then tailors. */
  tailorRequest?: number;
}) {
  const [busy, setBusy] = useState<'' | 'save' | 'apply'>('');
  const [going, setGoing] = useState(false);
  const [pressed, setPressed] = useState(0);
  const stuck = useApplyStuck(tabId, pressed);
  const [error, setError] = useState('');
  const [review, setReview] = useState<{ draft: JobDraft; read: boolean } | null>(null);
  // The right-click menu's "Add a job to Wera": the form, at once.
  const [addSeen, setAddSeen] = useState(0);
  if (addRequest && addRequest.n > addSeen) {
    setAddSeen(addRequest.n);
    setReview({ draft: handDraft(page, addRequest), read: false });
  }
  // A posting the application queue opened: press Apply, and the application fills itself.
  const applyNow = useRef<(() => Promise<void>) | null>(null);
  const queuedApply = useRef(false);
  const canApply = page.handle.canApply || !!page.info?.apply;
  useEffect(() => {
    if (queuedApply.current || tabId == null || !canApply || page.loading) return;
    queuedApply.current = true;
    void queuedHere().then((q) => (q ? applyNow.current?.() : undefined)).catch(() => {});
  }, [tabId, canApply, page.loading]);
  const saveNow = useRef<(() => Promise<void>) | null>(null);
  const savedFor = useRef(0);
  const saved = !!page.job;
  useEffect(() => {
    if (!tailorRequest || savedFor.current === tailorRequest || page.loading || saved) return;
    savedFor.current = tailorRequest;
    void saveNow.current?.();
  }, [tailorRequest, page.loading, saved]);
  // Only the first read shows a placeholder: a re-read (the page moved on) keeps the buttons where they are.
  if (page.loading && !page.info) return <Skeleton className="h-11" />;
  /** The job as the page states it, or as the AI read it from the page. */
  const readDraft = async (): Promise<JobDraft> => {
    const draft = await readPageDraft(api, page);
    if (!draft) throw new Error("Wera doesn't see a job posting on this page");
    return draft;
  };
  const applyUrl = page.info?.applyUrl;
  const save = async () => page.setJob(await api.addJob({ ...(await readDraft()), apply_url: applyUrl }));
  // Not a posting as far as Wera can tell: the job is typed in by hand.
  const jobLike = !!page.handle.kind || !!page.info?.jobLike || !!page.info?.draft;
  const onSave = async () => {
    if (!jobLike) {
      setReview({ draft: handDraft(page), read: false });
      return;
    }
    setBusy('save');
    setError('');
    try {
      const draft = await readPageDraft(api, page);
      // Structured page data (JSON-LD or LinkedIn detail pane) with title+company saves in 1 click;
      // otherwise the form, filled from what the AI read, or for the person to fill (#295, #316).
      if (draft && draft.source === 'page-data' && draft.title.trim() && draft.company.trim()) {
        page.setJob(await api.addJob({ ...draft, apply_url: applyUrl }));
      } else {
        setReview(draft ? { draft: { ...draft, apply_url: applyUrl }, read: true } : { draft: handDraft(page), read: false });
      }
    } catch (e) {
      log.warn('posting', 'saving the job failed', e);
      // The server away or refusing is no reason to type the job in: say so, Save tries again (#426).
      if (e instanceof ApiError && (e.status === 0 || e.status >= 500 || e.status === 429 || e.status === 401 || /public web/.test(e.message))) setError(describeError(e, "Couldn't save this job"));
      else setReview({ draft: handDraft(page), read: false });
    } finally {
      setBusy('');
    }
  };
  // Saves the job, presses the page's Apply button, and the application fills itself, here or in the tab it opens.
  const onApply = async () => {
    setBusy('apply');
    setError('');
    try {
      if (!page.job) await save().catch((e: unknown) => log.warn('posting', 'saving the job before applying failed', e));
      if (tabId != null) await markApplying(tabId);
      const { ok } = await frames('press-apply');
      setPressed(Date.now());
      if (ok) setGoing(true);
      else setError("Wera couldn't press this page's Apply button. Press it yourself: Wera fills the application there.");
    } catch (e) {
      setError(describeError(e, "Couldn't open the application"));
    } finally {
      setBusy('');
    }
  };
  const apply = page.handle.canApply || !!page.info?.apply;
  // eslint-disable-next-line react-hooks/refs -- the latest Apply, for the queue's effect above
  applyNow.current = onApply;
  // eslint-disable-next-line react-hooks/refs -- the latest Save, for the tailor request's effect above
  saveNow.current = onSave;
  if (review) {
    const close = () => {
      setReview(null);
      onAddDone?.();
    };
    return <JobForm draft={review.draft} read={review.read} onCancel={close} onSave={async (d) => {
      page.setJob(await api.addJob({ ...d, source: 'manual' }));
      close();
    }} />;
  }
  return (
    <div className="space-y-2">
      <Dealbreakers api={api} text={page.info?.text ?? ''} job={page.job} />
      <AppliedBefore api={api} company={page.job?.company ?? page.handle.company} title={page.job?.title ?? page.handle.title} jobId={page.job?.id ?? null} />
      {stuck && !error ? <Notice tone="warn">The application didn't open. Press the site's own Apply button: Wera fills the form as soon as it shows.</Notice>
        : going ? <Notice tone="good">Opening the application: Wera fills it as soon as it shows.</Notice>
        : apply && (
          <BigButton className="w-full" onClick={() => void onApply()} busy={busy === 'apply'}>
            {busy !== 'apply' && <Send className="size-4" />} Apply with Wera
          </BigButton>
        )}
      {!page.job && (apply ? (
        <Button className="w-full py-2" onClick={() => void onSave()} busy={busy === 'save'}>{busy !== 'save' && <Bookmark className="size-3.5" />} Save to Wera</Button>
      ) : (
        <BigButton className="w-full" onClick={() => void onSave()} busy={busy === 'save'}>
          {busy !== 'save' && <Bookmark className="size-4" />} {jobLike ? 'Save to Wera' : 'Add a job by hand'}
        </BigButton>
      ))}
      {onUseForm && (!apply ? (
        <Button className="w-full py-2" onClick={onUseForm}>
          <Zap className="size-3.5" /> Autofill this page
        </Button>
      ) : (
        <button type="button" onClick={onUseForm} className="block w-full text-center text-[11px] text-muted hover:text-text hover:underline">
          Already on the application form? Open autofill
        </button>
      ))}
      <p className="text-[11px] text-faint">
        {page.job ? (apply ? 'Presses the Apply button, then fills the application.' : <>Press the site's <b className="text-text">Apply</b> button: Wera autofills the application there.</>)
          : jobLike ? 'Saves it to your Jobs and Tracker with a fit score.'
          : "Wera doesn't see a job posting here. Add one by hand: its details, its link and the description."}
      </p>
      {error && <Notice tone="bad">{error}</Notice>}
      {page.job && <TailorResume api={api} jobId={page.job.id} request={tailorRequest} />}
      <Traps traps={page.info?.traps ?? []} />
    </div>
  );
}

const WORK_MODES: [JobDraft['work_mode'], string][] = [['', 'Not stated'], ['remote', 'Remote'], ['hybrid', 'Hybrid'], ['onsite', 'On site']];
const EMPLOYMENT = ['', 'Full-time', 'Part-time', 'Contract', 'Internship', 'Temporary'];

/**
 * A job to save by hand, like Jobright's "Add job": the fields Wera read off the page to check,
 * or, when it read nothing, empty for the person to fill (#316). The description is what the fit
 * score reads, so the form says when it is missing.
 */
export function JobForm({ draft, read, onSave, onCancel }: { draft: JobDraft; read: boolean; onSave: (d: JobDraft) => Promise<void>; onCancel: () => void }) {
  const [d, setD] = useState(draft);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  type Text = 'title' | 'company' | 'location' | 'salary' | 'url' | 'description' | 'employment_type';
  const set = (k: Text) => (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setD((x) => ({ ...x, [k]: e.target.value }));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const url = d.url.trim();
    if (!/^https?:\/\/\S+$/i.test(url)) {
      setError("Add the job's web address (starting with https://), so Wera can open it again.");
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onSave({ ...d, url, title: d.title.trim(), company: d.company.trim(), description: d.description.trim() });
    } catch (err) {
      setError(describeError(err, "Couldn't save this job"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={(e) => void submit(e)} className="anim-rise space-y-2.5 rounded-card border border-border bg-surface p-3" aria-label={read ? 'Check the job before saving' : 'Add a job'}>
      <div>
        <p className="text-xs font-semibold">{read ? 'Check the job before saving' : 'Add a job'}</p>
        <p className="text-[11px] text-muted">{read ? 'Wera read this from the page. Fix anything it got wrong.'
          : "Wera couldn't read a job on this page. Fill in what you know: it joins your Jobs and Tracker, and Wera starts watching the company for more roles."}</p>
      </div>
      <Field label="Job title"><input className={INPUT} value={d.title} onChange={set('title')} required maxLength={200} /></Field>
      <Field label="Company"><input className={INPUT} value={d.company} onChange={set('company')} required maxLength={140} /></Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Location"><input className={INPUT} value={d.location} onChange={set('location')} maxLength={200} placeholder="City, or Remote" /></Field>
        <Field label="Pay"><input className={INPUT} value={d.salary} onChange={set('salary')} maxLength={120} placeholder="optional" /></Field>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Work mode">
          <select className={INPUT} value={d.work_mode} onChange={(e) => setD((x) => ({ ...x, work_mode: e.target.value as JobDraft['work_mode'] }))}>
            {WORK_MODES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
          </select>
        </Field>
        <Field label="Type">
          <select className={INPUT} value={EMPLOYMENT.includes(d.employment_type) ? d.employment_type : ''} onChange={set('employment_type')}>
            {EMPLOYMENT.map((v) => <option key={v} value={v}>{v || 'Not stated'}</option>)}
          </select>
        </Field>
      </div>
      <Field label="Job link"><input className={INPUT} inputMode="url" value={d.url} onChange={set('url')} required maxLength={2000} /></Field>
      <div>
        <Field label="Description">
          <textarea className={clsx(INPUT, 'min-h-28 resize-y')} value={d.description} onChange={set('description')} maxLength={60000} placeholder="Paste the job description" />
        </Field>
        {!d.description.trim() && <p className="mt-0.5 text-[11px] text-faint">Paste the job description: Wera can't score your fit without it.</p>}
      </div>
      {error && <Notice tone="bad">{error}</Notice>}
      <div className="flex gap-2">
        <Button type="button" className="flex-1" onClick={onCancel}>Cancel</Button>
        <Button type="submit" variant="primary" className="flex-1" busy={busy}>{!busy && <Bookmark className="size-3.5" />} Save to Wera</Button>
      </div>
    </form>
  );
}

/** What the page gave, for a job typed in by hand: its address, and the text the person selected or the page's own. */
export function handDraft(page: PanelPageState, add?: AddRequest): JobDraft {
  const local = localDraftOfPage(page);
  const jobLike = !!page.handle.kind || !!page.info?.jobLike;
  return {
    ...local,
    url: add?.url || local.url,
    // A page that is not a posting has no job title of its own: its tab title would only be in the way.
    title: jobLike ? local.title : '',
    description: add?.text?.trim() || (jobLike ? local.description : ''),
    apply_url: page.info?.applyUrl,
    source: 'manual',
  };
}

/** The right-click menu asked to add a job: the selected text and link, when there were any. */
export interface AddRequest {
  n: number;
  text?: string;
  url?: string;
}

/** Tailor the resume to a saved job before applying, and see what it does to the fit. */
function TailorResume({ api, jobId, request }: { api: WeraApi; jobId: number; request: number }) {
  const card = useRef<HTMLDivElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [version, setVersion] = useState(0);
  // Several base resumes (ML, Backend...): the user picks the one to start from.
  const [bases, setBases] = useState<ResumeSummary[]>([]);
  const [base, setBase] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    void api.listResumes().then((list) => {
      if (!live) return;
      const b = list.filter((r) => r.job_id == null);
      setBases(b);
      setBase((b.find((r) => r.is_default) ?? b[0])?.id ?? null);
      setLoaded(true);
    }, (e: unknown) => {
      log.warn('tailor', 'listing your resumes failed', e);
      setLoaded(true);
    });
    return () => {
      live = false;
    };
  }, [api]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const score = useTailoredScore(api, jobId, version);
  const tailor = async () => {
    setBusy(true);
    setError('');
    try {
      await api.tailorResume(jobId, '', bases.length > 1 ? base : null);
      setVersion((n) => n + 1);
    } catch (e) {
      setError(describeError(e, "Couldn't tailor your resume"));
    } finally {
      setBusy(false);
    }
  };
  // Asked from the page (#446): start, unless there are several resumes to pick from; either way bring it into view.
  const asked = useRef(0);
  const tailorNow = useRef(tailor);
  useEffect(() => {
    tailorNow.current = tailor;
  });
  useEffect(() => {
    if (!request || asked.current === request || !loaded) return;
    asked.current = request;
    card.current?.scrollIntoView?.({ block: 'nearest' });
    if (bases.length <= 1 && !score) void tailorNow.current();
  }, [request, loaded, bases.length, score]);
  return (
    <div ref={card} className="flex items-center gap-2.5 rounded-card border border-border bg-surface px-3 py-2.5">
      <FileText className="size-4 shrink-0 text-muted" />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium">{score ? 'Resume tailored for this job' : 'Tailor your resume'}</p>
        {score ? <TailoredLine score={score} api={api} /> : <p className="text-[11px] text-muted">{error || 'A copy written toward this job, used when Wera fills the application.'}</p>}
      </div>
      {score ? (
        <a href={api.dashboardUrl(`/jobs/${jobId}`)} target="_blank" rel="noreferrer" className="text-[11px] font-medium text-accent hover:underline">Edit</a>
      ) : (
        <div className="flex shrink-0 flex-col items-end gap-1">
          <Button className="px-2 py-1" busy={busy} onClick={() => void tailor()}>{!busy && <Sparkles className="size-3.5" />} Tailor</Button>
          {bases.length > 1 && (
            <select aria-label="Start from" value={base ?? ''} onChange={(e) => setBase(Number(e.target.value) || null)}
              className="max-w-36 rounded-md border border-border bg-surface-2 px-1.5 py-0.5 text-[11px] text-text">
              {bases.map((r) => <option key={r.id} value={r.id}>{r.title || 'Resume'}{r.is_default ? ' (default)' : ''}</option>)}
            </select>
          )}
        </div>
      )}
    </div>
  );
}

/** The site confirmed the application: what Wera did, with an undo. */
export function Submitted({ api, page }: { api: WeraApi; page: PanelPageState }) {
  const s = page.submitted!;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const next = useNextMatch(api, page.job?.id ?? null);
  const undo = async (job: WeraJob, to: ApplicationStatus) => {
    setBusy(true);
    try {
      page.setJob(await api.setStatus(job.id, to));
      page.clearSubmitted();
    } catch (e) {
      setError(describeError(e, "Couldn't undo"));
    } finally {
      setBusy(false);
    }
  };
  const addApplied = async () => {
    const draft = page.info?.draft ?? page.handle.draft ?? localDraftOfPage(page);
    if (!draft.title.trim() || !draft.company.trim()) {
      setError('Add the job title and company from the panel first to track it.');
      return;
    }
    setBusy(true);
    try {
      const added = await api.addJob(draft);
      page.setJob(await api.setStatus(added.id, 'applied'));
      page.clearSubmitted();
    } catch (e) {
      setError(describeError(e, "Couldn't add this job as applied"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="anim-rise rounded-card border border-good/30 bg-good/[0.07] p-3 text-xs">
      <div className="flex items-start gap-2">
        <PartyPopper className="mt-0.5 size-4 shrink-0 text-accent" />
        <div className="min-w-0 flex-1">
          {s.state === 'marked' ? (
            <>
              <p className="text-sm font-semibold">Application sent. Marked as applied.</p>
              <p className="mt-0.5 text-muted">{s.job.title} at {s.job.company} is in Applied in your Wera tracker. Good luck!</p>
              <div className="mt-2 flex gap-3">
                <a href={api.dashboardUrl('/tracker')} target="_blank" rel="noreferrer" className="font-medium text-accent hover:underline">Open the tracker</a>
                <button type="button" className="text-faint hover:text-text" disabled={busy} onClick={() => page.job && void undo(page.job, (s.previous ?? 'saved') as ApplicationStatus)}>Undo</button>
              </div>
            </>
          ) : s.state === 'already' ? (
            <p className="font-semibold">Application sent. It is already in your tracker.</p>
          ) : s.state === 'unknown' ? (
            <>
              <p className="text-sm font-semibold">Applied? Track it in Wera</p>
              <p className="mt-0.5 text-muted">{s.draft ? `${s.draft.title}${s.draft.company ? ` at ${s.draft.company}` : ''} is not in your Wera lists yet.` : 'This job is not in your Wera lists yet.'}</p>
              {((page.info?.draft ?? page.handle.draft) || (page.handle.title && page.handle.company)) && <Button className="mt-2" busy={busy} onClick={() => void addApplied()}>Add as applied</Button>}
            </>
          ) : null}
          {error && <div className="mt-2"><Notice tone="bad">{error}</Notice></div>}
          {next && <div className="mt-2"><NextMatch job={next} onOpen={() => {
            rpc({ type: 'wera:open-next', jobId: next.id, url: next.url }).catch((e: unknown) => setError(describeError(e, "Couldn't open that job")));
          }} /></div>}
        </div>
        <button type="button" className="text-faint hover:text-text" onClick={page.clearSubmitted} aria-label="Close"><X className="size-3.5" /></button>
      </div>
    </div>
  );
}
