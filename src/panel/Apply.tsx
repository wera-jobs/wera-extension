// An application in the Wera panel: one Autofill button, then only what
// still needs the user (with why), Continue on multi-page forms, the
// resume and cover letter Wera uses, and what it filled.
import { AppliedBefore, Dealbreakers } from './Dealbreakers';
import { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import clsx from 'clsx';
import { AlertTriangle, ArrowRight, Check, CheckCircle2, ChevronDown, Copy, FileText, Flag, PenLine, RefreshCw, Sparkles, Square, Zap, Undo2, Ban } from 'lucide-react';
import type { LetterSteer, WeraApi } from '../shared/api';
import { PAST_APPLIED } from '../shared/jobs';
import { frames, rpc } from '../shared/rpc';
import { diagnostics, reportPage, REPORT_DETAILS_MAX } from './diagnostics';
import { describeError } from '../shared/errors';
import type { PanelProps } from './types';
import { isGuess, rowLabel, parsedDifferently } from './rows';
import { BigButton, Button, Notice } from './ui';
import { LETTER, RESUME, needsYou, useAutofill, type Row } from './useAutofill';
import type { PanelPageState } from './usePanelPage';
import { Traps } from './Traps';
import { TailoredLine, useTailoredScore } from './Tailored';

/** An application: Autofill, then what still needs the user, then Continue on multi-page forms. */
export function Apply({ api, page, settings, tabId, fillRequest }: PanelProps & { api: WeraApi }) {
  const a = useAutofill(api, page, settings, tabId);
  const [reporting, setReporting] = useState(false);

  // The toolbar shortcut or right-click menu asked to fill.
  const [handled, setHandled] = useState(0);
  useEffect(() => {
    if (fillRequest > handled && !page.loading && !a.busy) {
      // A request from outside React (a message from the background).
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setHandled(fillRequest);
      void a.autofill();
    }
  }, [fillRequest, handled, page.loading, a]);

  // The job card shows the system and step the fill read.
  const { noteForm } = page;
  useEffect(() => {
    if (a.plan) noteForm(a.plan.site, a.plan.step);
  }, [a.plan, noteForm]);

  const needs = useMemo(() => needsYou(a.rows), [a.rows]);
  const guesses = needs.filter((r) => isGuess(r) && !r.confirm).length;
  const filled = a.rows.filter((r) => r.status === 'filled' || r.status === 'already');
  const total = a.rows.length;
  const done = a.phase === 'filled' || a.phase === 'final';
  // A job site's account step: the password is still to come, and its boxes are not in the list, so nothing here is "all filled" (#423).
  const onAccount = /account|sign in/i.test((a.plan ? a.plan.gate : page.info?.gate) ?? '');
  const label = a.phase === 'reading' ? 'Reading the form…' : a.phase === 'filling' ? `Filling… ${filled.length}/${total}`
    : a.phase === 'thinking' ? `Answering ${a.thinking} question${a.thinking === 1 ? '' : 's'}…` : a.phase === 'stopping' ? 'Stopping…' : a.phase === 'continuing' ? 'Moving to the next page…'
    : done ? 'Fill again' : 'Autofill';

  return (
    <div className="space-y-3">
      {page.newStep > 0 && a.phase !== 'continuing' && a.plan && (
        <Notice tone="warn">
          <div className="flex items-center gap-2">
            <span className="flex-1">A new step appeared with {page.newStep} field{page.newStep === 1 ? '' : 's'}.</span>
            <Button variant="primary" onClick={() => void a.autofill()} busy={a.busy}>Fill it</Button>
          </div>
        </Notice>
      )}
      {a.phase === 'idle' && <Dealbreakers api={api} text={page.info?.text ?? ''} job={page.job} />}
      {a.phase === 'idle' && !(page.job?.application_status && PAST_APPLIED.has(page.job.application_status)) && (
        <AppliedBefore api={api} company={page.job?.company ?? page.handle.company} title={page.job?.title ?? page.handle.title} jobId={page.job?.id ?? null} />
      )}
      {(a.plan?.gate ?? page.info?.gate) && <Notice tone="warn">{a.plan?.gate ?? page.info?.gate}</Notice>}
      {/account|sign in/i.test(a.plan?.gate ?? page.info?.gate ?? '') && <AccountHelp api={api} />}
      {page.job?.application_status && PAST_APPLIED.has(page.job.application_status) && !page.submitted && (
        <Notice tone="warn">Your tracker says you already applied to this job.</Notice>
      )}
      <div className="flex gap-2">
        <BigButton className="min-w-0 flex-1" onClick={() => void a.autofill()} busy={a.busy} title="Alt+Shift+F">
          {!a.busy && <Zap className="size-4" />} <span className="truncate">{label}</span>
        </BigButton>
        {done && !a.busy && filled.length > 0 && (
          <button type="button" onClick={() => void a.undo()} title="Put every field Wera filled back as it was"
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-xs font-semibold text-text hover:bg-surface-2">
            <Undo2 className="size-3.5" /> Undo
          </button>
        )}
        {a.stoppable && (
          <button type="button" onClick={a.stop} title="Stop filling. What is already filled stays."
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-xs font-semibold text-text hover:border-bad/50 hover:text-bad">
            <Square className="size-3 fill-current" /> Stop
          </button>
        )}
      </div>
      <ParseDiff rows={a.rows} onFix={(list) => void Promise.all(list.map((r) => a.fillOne(r, r.value)))} />
      {a.phase === 'idle' && !a.plan && (
        <p className="text-center text-[11px] text-faint">Fills your details, attaches your resume and drafts the open questions. You review and submit.</p>
      )}
      {a.error && (
        <Notice tone="bad">
          <div className="flex items-center justify-between gap-2">
            <span>{a.error}</span>
            {a.signedOut ? (
              <Button className="shrink-0 px-2 py-1" onClick={() => void chrome.runtime.sendMessage({ type: 'wera:sign-out', keepPasswords: true }).catch(() => {})}>Sign in again</Button>
            ) : (
              <Button className="shrink-0 px-2 py-1" onClick={() => void a.autofill()}>Retry</Button>
            )}
          </div>
        </Notice>
      )}
      {a.warnings.length > 0 && (
        <Notice tone="warn">
          <ul className="space-y-1">{a.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
        </Notice>
      )}
      {a.notice && <Notice tone="good">{a.notice}</Notice>}
      <Traps traps={[...(page.info?.traps ?? []), ...(a.plan?.traps ?? [])]} onDraftAnyway={a.noAiHere && done ? () => void a.draftDespitePolicy() : undefined} />

      {done && needs.length > 0 && (
        <div className="anim-rise space-y-1.5">
          <div className="flex items-center gap-2">
            <h3 className="flex flex-1 items-center gap-1.5 text-[11px] font-semibold tracking-wide text-muted uppercase"><AlertTriangle className="size-3.5 text-warn" /> Needs you ({needs.length})</h3>
            <Stepper rows={needs} />
          </div>
          <ul className="space-y-1.5">{needs.map((r) => <NeedRow key={r.id} r={r} onUse={(v) => void a.fillOne(r, v)} />)}</ul>
          {guesses > 1 && <Button className="w-full" busy={a.busy} onClick={() => void a.acceptGuesses()}>Use all {guesses} guesses</Button>}
        </div>
      )}
      {done && needs.length === 0 && total > 0 && !onAccount && (
        <Notice tone="good"><span className="inline-flex items-center gap-1.5"><CheckCircle2 className="size-3.5" /> Everything Wera can see is filled. Check the page, then {a.phase === 'final' ? 'submit it yourself' : 'continue'}.</span></Notice>
      )}
      {a.phase === 'filled' && a.plan?.next && !a.plan.next.final && (
        <Button variant="primary" className="w-full py-2.5" onClick={() => void a.continueOn()} busy={a.busy}>
          Continue to the next page <ArrowRight className="size-3.5" />
        </Button>
      )}
      {a.phase === 'final' && a.plan?.next?.final && (
        <p className="text-[11px] text-muted">Last page: check everything, then press <b className="text-text">{a.plan.next.label}</b> on the site yourself.</p>
      )}
      {total > 0 && !onAccount && <Completion rows={a.rows} open={done} onUndo={(id) => void a.undo([id])} onNever={(r, on) => void a.setNever(r, on)} />}

      {a.corrections.length > 0 && (
        <div className="anim-rise space-y-1.5">
          {a.corrections.map((c) => (
            <div key={c.key} className="rounded-lg border border-accent/30 bg-surface px-2.5 py-2 text-xs">
              <p className="text-text">You changed <span className="font-medium">{c.label}</span> to <span className="font-medium">"{c.to}"</span>. Update your Wera details?</p>
              <div className="mt-1.5 flex justify-end gap-1.5">
                <Button variant="ghost" className="px-2 py-1" onClick={() => a.dismissCorrection(c.key)}>Dismiss</Button>
                <Button variant="primary" className="px-2.5 py-1" onClick={() => void a.acceptCorrection(c)}>Update</Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Docs api={api} page={page} a={a} />

      <div className="flex flex-wrap items-center gap-3">
        <a href={api.dashboardUrl('/profile#application')} target="_blank" rel="noreferrer" className="text-[11px] text-faint hover:text-text hover:underline">
          Your details and saved answers
        </a>
        <span className="text-[11px] text-faint" title="Type /wera in any box or press Alt+Shift+I to quick-insert any detail">Tip: type /wera</span>
        {a.plan && !reporting && (
          <button type="button" onClick={() => setReporting(true)} className="ml-auto inline-flex items-center gap-1 text-[11px] text-faint hover:text-text">
            <Flag className="size-3" /> Report a problem
          </button>
        )}
      </div>
      {a.plan && reporting && <ReportProblem api={api} a={a} onClose={() => setReporting(false)} />}
    </div>
  );
}

/**
 * "Report a problem": what went wrong in the person's words, sent to the
 * Wera team with what Wera read on this page and what happened (see
 * diagnostics.ts; self-identification answers are left out).
 */
export function ReportProblem({ api, a, onClose }: { api: WeraApi; a: Parameters<typeof diagnostics>[0]; onClose: () => void }) {
  const [note, setNote] = useState('');
  const [state, setState] = useState<'' | 'sending' | 'sent'>('');
  const [error, setError] = useState('');
  const send = async () => {
    setState('sending');
    setError('');
    try {
      const details = (await diagnostics(a)).slice(0, REPORT_DETAILS_MAX);
      await api.reportProblem({ note: note.trim(), page: reportPage(), version: chrome.runtime.getManifest?.().version ?? '', details });
      setState('sent');
    } catch (e) {
      setState('');
      setError(describeError(e, "Couldn't send the report"));
    }
  };
  if (state === 'sent') {
    return (
      <div className="anim-rise flex items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-xs text-muted" role="status">
        <CheckCircle2 className="size-3.5 shrink-0 text-good" />
        <span className="flex-1">Sent. Thank you, we'll look into it.</span>
        <button type="button" className="text-[11px] text-faint hover:text-text" onClick={onClose}>Close</button>
      </div>
    );
  }
  return (
    <div className="anim-rise space-y-2 rounded-lg border border-border bg-surface p-3">
      <textarea aria-label="What went wrong?" placeholder="What went wrong? For example: the phone box was left empty." value={note}
        onChange={(e) => setNote(e.target.value)} rows={3} maxLength={4000} autoFocus
        className="w-full resize-y rounded-lg border border-border bg-surface-2 p-2 text-xs text-text placeholder:text-faint focus:border-accent/60 focus:outline-none" />
      <p className="text-[11px] text-faint">Sends your note and what Wera read on this page to the Wera team. Self-identification answers are left out.</p>
      {error && <Notice tone="bad">{error}</Notice>}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" className="px-2 py-1" onClick={onClose}>Cancel</Button>
        <Button variant="primary" className="px-2.5 py-1" busy={state === 'sending'} disabled={!note.trim()} onClick={() => void send()}>Send report</Button>
      </div>
    </div>
  );
}

/** One field that needs the user: why, a click to it on the page, and Wera's guess to use when it has one. */
function NeedRow({ r, onUse }: { r: Row; onUse: (value: string) => void }) {
  const guess = isGuess(r);
  // A guess among a few listed choices: every choice is a button, Wera's first, so either answer is one click.
  const choices = guess && r.options.length >= 2 && r.options.length <= 4 && r.options.includes(r.value) && r.options.every((o) => o.length <= 28)
    ? [r.value, ...r.options.filter((o) => o !== r.value)] : null;
  const why = r.chosen ? `Wera chose "${r.result || r.value}": check it`
    : r.drafted ? (r.purpose === 'cover_letter' ? 'Wera wrote this letter for this job: read it in the panel below' : 'Wera drafted this answer: read it and make it yours')
    : r.status === 'review' ? r.result || r.note || 'check it'
    : guess && r.confirm ? `${r.value} · ${r.note}`
    : guess ? `Wera's guess: ${r.value}`
    : r.group === 'consent' ? 'agree yourself after reading it'
    : r.note || 'required: fill it on the page';
  return (
    <li className={clsx('rounded-lg border bg-surface px-2.5 py-2 text-xs', r.drafted || r.chosen ? 'border-accent-2/30' : 'border-warn/30')}>
      <div className="flex items-center gap-2">
        <button type="button" className="min-w-0 flex-1 truncate text-left font-medium text-text hover:underline" onClick={() => void frames('highlight', r.id)} title="Show it on the page">
          {rowLabel(r)}{r.required && <span className="text-bad"> *</span>}
        </button>
        {guess && !choices && <Button className="px-2 py-1" onClick={() => onUse(r.value)}>Use</Button>}
        {!guess && r.status === 'review' && r.value && <Button className="px-2 py-1" title="Try filling this field again" onClick={() => onUse(r.value)}>Retry</Button>}
      </div>
      <p className={clsx('mt-0.5 line-clamp-2 text-[11px]', r.drafted || r.chosen ? 'text-accent-2' : 'text-muted')}>{why}</p>
      {choices && (
        <div className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label={`Answer "${rowLabel(r)}"`}>
          {choices.map((o, i) => (
            <button key={o} type="button" onClick={() => onUse(o)} title={i === 0 ? "Wera's guess" : undefined}
              className={clsx('rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors',
                i === 0 ? 'border-accent/50 bg-accent/10 text-text hover:bg-accent/20' : 'border-border bg-surface-2 text-muted hover:border-accent/40 hover:text-text')}>
              {o}
            </button>
          ))}
        </div>
      )}
    </li>
  );
}

/** Resume and cover letter for this application. */
function Docs({ api, page, a }: { api: WeraApi; page: PanelPageState; a: ReturnType<typeof useAutofill> }) {
  const [writing, setWriting] = useState(false);
  const [tailoring, setTailoring] = useState(false);
  const [insertingResume, setInsertingResume] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [tailored, setTailored] = useState(0);
  const job = page.job;
  const score = useTailoredScore(api, job?.id, tailored);
  const chosen = a.resumes.find((r) => r.id === a.selectedResumeId) ?? null;
  const resumeText = !a.resume ? 'none yet' : a.resume.kind === 'tailored' ? (chosen?.title || `tailored for ${job?.company ?? 'this job'}`) : a.resume.kind === 'base' ? (chosen?.title || 'your main resume') : 'your uploaded file';
  const showTailoredScore = !chosen || chosen.job_id === job?.id;
  return (
    <div className="divide-y divide-border rounded-card border border-border bg-surface">
      <div className="space-y-1.5 px-3 py-2.5">
        <div className="flex items-center gap-2.5">
          <FileText className="size-4 shrink-0 text-muted" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium">Resume</p>
            {a.noResume && !a.resume ? (
              // A new account: nothing to attach, and little for Autofill to fill (#395).
              <p className="text-[11px] text-warn">
                None in your Wera yet.{' '}
                <a href={api.dashboardUrl('/welcome')} target="_blank" rel="noreferrer" className="font-medium text-accent hover:underline">Add your resume</a>
                {' '}so Autofill has your details.
              </p>
            ) : (
              <p className="truncate text-[11px] text-muted">{a.plan ? resumeText : 'attached when Wera fills the form'}</p>
            )}
            {showTailoredScore ? <TailoredLine score={score} api={api} /> : chosen?.fit_score && (
              <p className="mt-0.5 text-[11px] text-muted">Fit <span className="font-mono font-semibold text-text">{chosen.fit_score.after}</span></p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Button className="px-2 py-1" busy={insertingResume} disabled={a.busy} title="Attach only your resume to this form" onClick={() => {
              setInsertingResume(true);
              void a.insertResume().finally(() => setInsertingResume(false));
            }}>Insert</Button>
            {a.resume?.kind === 'tailored' ? (
              <a href={api.dashboardUrl(job ? `/jobs/${job.id}` : '/profile/resume')} target="_blank" rel="noreferrer" className="text-[11px] font-medium text-accent hover:underline">Edit</a>
            ) : (
              <Button className="px-2 py-1" busy={tailoring} title="Write a copy of your resume for this job" onClick={() => {
                setTailoring(true);
                void a.tailor().then((ok) => ok && setTailored((n) => n + 1)).finally(() => setTailoring(false));
              }}>
                {!tailoring && <Sparkles className="size-3.5" />} Tailor
              </Button>
            )}
          </div>
        </div>
        {a.resumes.length > 1 && (
          <select aria-label="Choose resume" disabled={switching || a.busy} value={a.selectedResumeId ?? ''}
            onChange={(e) => {
              const id = Number(e.target.value);
              if (!id) return;
              setSwitching(true);
              void a.selectResume(id).finally(() => setSwitching(false));
            }}
            className="w-full rounded-md border border-border bg-surface-2 px-2 py-1 text-[11px] text-text focus:border-accent/60 focus:outline-none">
            {a.resumes.map((r) => {
              const tag = r.job_id == null ? (r.is_default ? 'Default' : 'Base') : r.job_id === job?.id ? 'Tailored for this job' : 'Tailored';
              const fit = r.fit_score ? ` · Fit ${r.fit_score.after}` : r.job_id == null && job?.fit_score != null ? ` · Fit ${job.fit_score}` : '';
              return <option key={r.id} value={r.id}>{r.title || tag} ({tag}{fit})</option>;
            })}
          </select>
        )}
      </div>
      <LetterCard a={a} writing={writing} setWriting={setWriting} />
    </div>
  );
}

const TONES: [NonNullable<LetterSteer['tone']>, string][] = [['', 'Any tone'], ['warm', 'Warm'], ['formal', 'Formal'], ['confident', 'Confident'], ['enthusiastic', 'Enthusiastic'], ['concise', 'Concise']];
const LENGTHS: [NonNullable<LetterSteer['length']>, string][] = [['', 'Any length'], ['short', 'Short'], ['standard', 'Standard'], ['long', 'Long']];

/** The cover letter: write it (straight into the form), read it, copy it, edit it, or write it again in another tone or length. */
function LetterCard({ a, writing, setWriting }: { a: ReturnType<typeof useAutofill>; writing: boolean; setWriting: (b: boolean) => void }) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  const [tone, setTone] = useState<NonNullable<LetterSteer['tone']>>('');
  const [length, setLength] = useState<NonNullable<LetterSteer['length']>>('');
  const [copied, setCopied] = useState(false);
  const [inserting, setInserting] = useState(false);
  const write = (steer?: LetterSteer) => {
    setWriting(true);
    void a.writeLetter(steer).then((ok) => ok && setOpen(true)).finally(() => setWriting(false));
  };
  const insert = () => {
    setInserting(true);
    void a.insertLetter().finally(() => setInserting(false));
  };
  const select = 'rounded-md border border-border bg-surface-2 px-1.5 py-0.5 text-[11px] text-text';
  return (
    <div className="space-y-2 px-3 py-2.5">
      <div className="flex items-center gap-2.5">
        <PenLine className="size-4 shrink-0 text-muted" />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium">Cover letter</p>
          <p className="truncate text-[11px] text-muted">{a.letter ? 'ready: click Insert or autofill' : 'none for this job yet'}</p>
        </div>
        {a.letter ? (
          <div className="flex shrink-0 items-center gap-1.5">
            <Button variant="primary" className="px-2 py-1" busy={inserting} disabled={a.busy} title="Insert only your cover letter into this form" onClick={insert}>Insert</Button>
            <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="inline-flex items-center gap-1 text-[11px] font-medium text-accent hover:underline">
              {open ? 'Hide' : 'Read'} <ChevronDown className={clsx('size-3 transition-transform', open && 'rotate-180')} />
            </button>
          </div>
        ) : (
          <Button className="px-2 py-1" busy={writing} onClick={() => write()}>{!writing && <Sparkles className="size-3.5" />} Write</Button>
        )}
      </div>
      {a.letter && open && (
        <div className="space-y-1.5">
          {editing ? (
            <textarea aria-label="Your cover letter" value={text} onChange={(e) => setText(e.target.value)} rows={10}
              className="w-full resize-y rounded-lg border border-border bg-surface-2 p-2 text-xs text-text" />
          ) : (
            <p className="max-h-56 overflow-y-auto rounded-lg bg-surface-2 p-2 text-xs whitespace-pre-wrap text-text">{a.letter}</p>
          )}
          <div className="flex flex-wrap items-center gap-1.5">
            {editing ? (
              <>
                <Button className="px-2 py-1" busy={writing} onClick={() => {
                  setWriting(true);
                  void a.saveLetter(text).then((ok) => ok && setEditing(false)).finally(() => setWriting(false));
                }}>Save</Button>
                <button type="button" className="text-[11px] text-muted hover:text-text" onClick={() => setEditing(false)}>Cancel</button>
              </>
            ) : (
              <>
                <Button className="px-2 py-1" onClick={() => {
                  void navigator.clipboard.writeText(a.letter).then(() => {
                    setCopied(true);
                    window.setTimeout(() => setCopied(false), 1200);
                  }, () => {});
                }}>{copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />} {copied ? 'Copied' : 'Copy'}</Button>
                <Button className="px-2 py-1" onClick={() => { setText(a.letter); setEditing(true); }}>Edit</Button>
              </>
            )}
          </div>
          {!editing && (
            <div className="flex flex-wrap items-center gap-1.5">
              <select aria-label="Tone" value={tone} onChange={(e) => setTone(e.target.value as typeof tone)} className={select}>
                {TONES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
              <select aria-label="Length" value={length} onChange={(e) => setLength(e.target.value as typeof length)} className={select}>
                {LENGTHS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
              <Button className="px-2 py-1" busy={writing} onClick={() => write({ tone, length })}>{!writing && <RefreshCw className="size-3.5" />} Write again</Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** A field's state as the completion card shows it. */
function stateOf(r: Row): 'done' | 'check' | 'todo' | 'filling' {
  if (r.status === 'filling') return 'filling';
  if (r.status === 'filled' && (r.drafted || r.chosen)) return 'check';
  if (r.status === 'filled' || r.status === 'already') return 'done';
  // Answered on the page before Wera came, and left as it was (a "+1 US" picker set by the site).
  if (!r.status && r.current !== '') return 'done';
  return 'todo';
}

/** Where a filled value came from (#271). */
const SOURCE: Record<string, string> = { details: 'Details', profile: 'Profile', saved: 'Saved', ai: 'AI', resume: 'Resume', letter: 'Letter', you: 'You' };

function CompletionRow({ r, onUndo, onNever }: { r: Row; onUndo: (id: string) => void; onNever: (r: Row, on: boolean) => void }) {
  const st = stateOf(r);
  const own = !r.status && r.current !== '';
  const value = own ? r.current : r.value === RESUME ? 'resume' : r.value === LETTER ? 'cover letter' : r.result || r.value;
  const from = !own && (st === 'done' || st === 'check') && r.source ? (r.edited || r.byPerson ? SOURCE.you : SOURCE[r.source]) : undefined;
  return (
    <li className="group">
      <div className="flex items-center">
      <button type="button" onClick={() => void frames('highlight', r.id)} title={r.note ? `${r.note}. Show it on the page.` : 'Show it on the page'}
        className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-1.5 py-1 text-left text-[11px] hover:bg-surface-2">
        {st === 'done' ? <CheckCircle2 className="size-3.5 shrink-0 text-good" aria-label="filled" />
          : st === 'check' ? <CheckCircle2 className="size-3.5 shrink-0 text-accent-2" aria-label="filled, check it" />
          : st === 'filling' ? <span className="size-3.5 shrink-0 animate-pulse rounded-full bg-accent/40" aria-label="filling" />
          : <span className="grid size-3.5 shrink-0 place-items-center rounded-full border border-border text-faint" aria-label="not filled">–</span>}
        <span className={clsx('min-w-0 flex-1 truncate', st === 'todo' ? 'text-text' : 'text-muted')}>{rowLabel(r)}</span>
        {st !== 'todo' && value && <span className="max-w-[40%] truncate text-text">{value}</span>}
        {from && <span className="shrink-0 rounded bg-surface-2 px-1 text-[9px] font-medium text-muted" title={`From: ${from}`}>{from}</span>}
        {r.never && <span className="shrink-0 rounded bg-surface-2 px-1 text-[9px] font-medium text-faint">never</span>}
      </button>
      {!own && (st === 'done' || st === 'check') && (
        <button type="button" aria-label={`Undo ${rowLabel(r)}`} title="Put this field back as it was" onClick={() => onUndo(r.id)}
          className="ml-0.5 rounded p-1 text-faint opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 hover:text-text focus:opacity-100"><Undo2 className="size-3" /></button>
      )}
      <button type="button" aria-label={r.never ? `Fill ${rowLabel(r)} again on this site` : `Never fill ${rowLabel(r)} on this site`}
        title={r.never ? 'Let Wera fill this field here again' : 'Never fill this field on this site'} onClick={() => onNever(r, !r.never)}
        className={clsx('rounded p-1 text-faint hover:text-text focus:opacity-100', r.never ? 'opacity-100' : 'opacity-0 group-focus-within:opacity-100 group-hover:opacity-100')}><Ban className="size-3" /></button>
      </div>
      {r.note && (r.never || r.reverted) && <p className="truncate pl-7 text-[10px] text-faint">{r.note}</p>}
    </li>
  );
}

/**
 * How complete the form is: the share of required fields filled, then
 * each required field and (folded) each optional one, with its state.
 * A row shows its field on the page.
 */
function Completion({ rows, open: start, onUndo, onNever }: { rows: Row[]; open: boolean; onUndo: (id: string) => void; onNever: (r: Row, on: boolean) => void }) {
  const [open, setOpen] = useState(start);
  const [opened, setOpened] = useState(start);
  if (start && !opened) {
    setOpened(true);
    setOpen(true);
  }
  const [showOptional, setShowOptional] = useState(false);
  const required = rows.filter((r) => r.required);
  const optional = rows.filter((r) => !r.required);
  const doneOf = (list: Row[]) => list.filter((r) => stateOf(r) === 'done' || stateOf(r) === 'check').length;
  const base = required.length ? required : rows;
  const pct = base.length ? Math.round((100 * doneOf(base)) / base.length) : 0;
  return (
    <div className="rounded-card border border-border bg-surface text-xs">
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="flex w-full items-center gap-2 px-3 py-2 text-left">
        <span className="font-medium">Completion</span>
        <span className="font-mono text-muted">{pct}%</span>
        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
          <span className="block h-full rounded-full bg-good transition-all duration-300" style={{ width: `${pct}%` }} />
        </span>
        <ChevronDown className={clsx('size-3 shrink-0 text-muted transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="space-y-2 border-t border-border px-2 py-2">
          {required.length > 0 && (
            <section aria-label="Required fields">
              <h4 className="px-1.5 text-[10px] font-semibold tracking-wide text-faint uppercase">Required ({doneOf(required)}/{required.length})</h4>
              <ul>{required.map((r) => <CompletionRow key={r.id} r={r} onUndo={onUndo} onNever={onNever} />)}</ul>
            </section>
          )}
          {optional.length > 0 && (
            <section aria-label="Optional fields">
              <button type="button" onClick={() => setShowOptional((v) => !v)} className="flex w-full items-center gap-1 px-1.5 text-[10px] font-semibold tracking-wide text-faint uppercase hover:text-text">
                Optional ({doneOf(optional)}/{optional.length}) <ChevronDown className={clsx('size-3 transition-transform', showOptional && 'rotate-180')} />
              </button>
              {showOptional && <ul>{optional.map((r) => <CompletionRow key={r.id} r={r} onUndo={onUndo} onNever={onNever} />)}</ul>}
            </section>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * A job site's account page (Workday asks for one per company): fill the email and the
 * person's job-site password, kept only in this browser. Wera never presses the page's button.
 */
function AccountHelp({ api }: { api: WeraApi }) {
  // The account form's site (a known applicant system): its own password (#265).
  const [site, setSite] = useState<string | null>(null);
  const [password, setPassword] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');
  const [shown, setShown] = useState(false);
  const [replacing, setReplacing] = useState(false);
  useEffect(() => {
    void frames('accountFrame').then(async (at) => {
      if (!at) return setSite('');
      setSite(at.host);
      setPassword(await rpc<string>({ type: 'wera:vault', op: 'get', site: at.host }));
    }, () => setSite(''));
  }, []);
  const vault = async (op: 'set' | 'generate', value?: string): Promise<boolean> => {
    setDone('');
    try {
      setPassword(await rpc<string>({ type: 'wera:vault', op, site, password: value }));
      setReplacing(false);
      return true;
    } catch (e) {
      setDone(describeError(e, "Couldn't save the password"));
      return false;
    }
  };
  const fill = async () => {
    setBusy(true);
    setDone('');
    try {
      const me = await api.applicant();
      const r = await frames('account', me.applicant.email ?? '');
      setDone(r.filled ? (r.page === 'create'
        ? 'Filled. Agree to the site\'s terms if it asks, press Create Account, and open the email it sends to verify. Then sign in: Wera fills the same password.'
        : 'Filled. Press Sign In, then Autofill on the application.') : 'No account form here that Wera can fill.');
    } catch (e) {
      setDone(describeError(e, "Couldn't fill the account form"));
    } finally {
      setBusy(false);
    }
  };
  // Only on a known applicant system's account form: nowhere else does Wera offer a password.
  if (!site || password === null) return null;
  const choose = (
    <div className="space-y-1.5">
      <Button className="w-full" onClick={() => void vault('generate')}>Make a strong password for {site}</Button>
      <div className="flex gap-1.5">
        <input type="password" aria-label="Your password for this site" placeholder="Or type your own" value={typed} onChange={(e) => setTyped(e.target.value)}
          className="min-w-0 flex-1 rounded-md border border-border bg-surface-2 px-2 py-1 text-xs text-text" />
        <Button className="px-2 py-1" onClick={() => { if (typed.length >= 8) void vault('set', typed).then((ok) => { if (ok) setTyped(''); }); }}>Keep</Button>
      </div>
    </div>
  );
  return (
    <div className="space-y-2 rounded-card border border-border bg-surface px-3 py-2.5 text-xs">
      <p className="font-medium">Your password for {site}</p>
      <p className="text-muted">Each job site gets its own, so one site's breach gives away no other. It stays in this browser, encrypted; Wera's server never sees it. Change or delete it in Settings.</p>
      {password && !replacing ? (
        <>
          <div className="flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded bg-surface-2 px-2 py-1 font-mono text-[11px]">{shown ? password : '•'.repeat(12)}</code>
            <button type="button" className="text-[11px] text-muted hover:text-text" onClick={() => setShown((v) => !v)}>{shown ? 'Hide' : 'Show'}</button>
            <button type="button" className="text-[11px] text-muted hover:text-text" onClick={() => void navigator.clipboard.writeText(password).catch(() => {})}>Copy</button>
            <button type="button" className="text-[11px] text-muted hover:text-text" onClick={() => setReplacing(true)}>Change</button>
          </div>
          <Button variant="primary" className="w-full" busy={busy} onClick={() => void fill()}>Fill my email and password</Button>
        </>
      ) : choose}
      {done && <p className="text-muted">{done}</p>}
    </div>
  );
}

/**
 * The site read the resume itself and filled some fields differently from what Wera knows (#272):
 * the two side by side, with Fix (Wera's) or Keep (the site's) for each, and Fix all.
 */
function ParseDiff({ rows, onFix }: { rows: Row[]; onFix: (rows: Row[]) => void }) {
  const [kept, setKept] = useState<Set<string>>(new Set());
  const list = parsedDifferently(rows).filter((r) => !kept.has(r.id));
  if (!list.length) return null;
  return (
    <section aria-label="Read differently" className="space-y-2 rounded-card border border-warn/40 bg-warn/5 px-3 py-2.5 text-xs">
      <div className="flex items-center gap-2">
        <p className="flex-1 font-medium">The site read your resume differently in {list.length} field{list.length === 1 ? '' : 's'}</p>
        <Button className="px-2 py-1" onClick={() => onFix(list)}>Fix all from Wera</Button>
      </div>
      <ul className="space-y-1.5">
        {list.map((r) => (
          <li key={r.id} className="space-y-0.5">
            <p className="text-[11px] text-muted">{rowLabel(r)}</p>
            <div className="grid grid-cols-[auto_1fr] gap-x-2 text-[11px]">
              <span className="text-faint">Site</span><span className="truncate text-bad line-through decoration-bad/40" title={r.current}>{r.current}</span>
              <span className="text-faint">Wera</span><span className="truncate text-text" title={r.value}>{r.value}</span>
            </div>
            <div className="flex gap-3 text-[11px]">
              <button type="button" className="font-medium text-accent hover:underline" onClick={() => onFix([r])} aria-label={`Fix ${rowLabel(r)} from Wera`}>Fix</button>
              <button type="button" className="text-muted hover:text-text" onClick={() => setKept((k) => new Set(k).add(r.id))} aria-label={`Keep the site's ${rowLabel(r)}`}>Keep</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Prev / Next through the fields that need the person (#276): each press takes the page to the
 * field and puts the cursor in it. Alt+Shift+J does Next from anywhere on the page.
 */
function Stepper({ rows }: { rows: Row[] }) {
  const [at, setAt] = useState(-1);
  const atRef = useRef(-1);
  const go = useCallback((by: number) => {
    if (!rows.length) return;
    const i = atRef.current;
    const next = ((i < 0 && by < 0 ? 0 : i) + by + rows.length) % rows.length;
    atRef.current = next;
    setAt(next);
    void frames('highlight', rows[next]!.id);
  }, [rows]);
  useEffect(() => {
    const onStep = () => go(1);
    window.addEventListener('wera:step', onStep);
    return () => window.removeEventListener('wera:step', onStep);
  }, [go]);
  if (rows.length < 2) return null;
  const shown = at >= 0 && at < rows.length ? at + 1 : '–';
  return (
    <span className="inline-flex items-center gap-1 text-[11px] text-muted" aria-label="Step through the fields that need you">
      <button type="button" className="rounded px-1 hover:bg-surface-2 hover:text-text" aria-label="Previous field that needs you" onClick={() => go(-1)}>‹</button>
      <span className="font-mono">{shown}/{rows.length}</span>
      <button type="button" className="rounded px-1 hover:bg-surface-2 hover:text-text" aria-label="Next field that needs you" title="Next (Alt+Shift+J)" onClick={() => go(1)}>›</button>
    </span>
  );
}
