// Wera's autofill, as the panel runs it on an application page: read the
// form in every frame, fill what Wera knows at once (details, resume,
// earlier answers), then ask the AI about what is left in parallel and
// fill its sure answers as each batch lands, and draft the open questions.
// Wera never submits; what it could not settle is listed for the user.
// Anything that fails along the way is said in the panel (warnings), and
// written to the log (Settings > Debug log, Copy diagnostics).
import { unsupportedNote } from '../shared/api';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { LetterSteer, ResumeFile, ResumeSummary, RunAttachments, SuggestField, Suggestion, WeraApi } from '../shared/api';
import { answerKey, bestAnswer, type SavedAnswer } from '../shared/answers';
import { detailCorrection } from '../shared/details';
import { describeError, isSignedOut } from '../shared/errors';
import { loadFlow, markApplying, saveFlow, takeApplying, type Flow } from '../shared/flow';
import { queuedHere, reportQueue } from '../shared/queue';
import { neverFill, neverKey, setNeverFill } from '../shared/neverFill';
import { clearProfileCache, loadProfileCache, saveProfileCache } from '../shared/profileCache';
import { log } from '../shared/log';
import { frames } from '../shared/rpc';
import { siteKey, type Settings } from '../shared/settings';
import type { Applicant, ApplicantKey, FillResult, JobDraft, PagePlan, Profile, ScanRequest } from '../shared/types';
import { answersToLearn } from '../shared/learn';
import { readPageDraft } from './ensureJob';
import { payFromText } from '../shared/facts';
import { asSalaryOffer, chunk, fitsPurpose, followUpOf, isFollowUp, isGuess, isSalary, LETTER, mayChoose, needsDraft, needsLetter, needsSuggestion, needsYou, pool, readsLikeAnswer, RESUME, rowLabel, rowsFor, withNever, type Row } from './rows';
import type { PanelEvent, PanelPageState } from './usePanelPage';

export { needsYou, type Row } from './rows';
export { LETTER, RESUME } from './rows';

export type Phase = 'idle' | 'reading' | 'filling' | 'thinking' | 'stopping' | 'filled' | 'continuing' | 'final';

/** A stored detail the person changed on the form after Wera filled it. */
export interface DetailCorrection {
  id: string;
  key: ApplicantKey;
  label: string;
  from: string;
  to: string;
}

const suggestKey = (r: Row) => `${location.host}|${r.label}|${r.kind}|${r.options.join('/')}`;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The user's Stop for one run of autofill: `on` once pressed, and a promise that waiting work races against. */
interface Halt {
  on: boolean;
  stop: () => void;
  stopped: Promise<null>;
}
function newHalt(): Halt {
  let stop = () => {};
  const h: Halt = { on: false, stop: () => stop(), stopped: new Promise<null>((r) => { stop = () => { h.on = true; r(null); }; }) };
  return h;
}

/** How long the panel keeps a resume file it fetched (a dashboard edit in between is picked up after this). */
const RESUME_CACHE_MS = 10 * 60_000;

export function useAutofill(api: WeraApi, page: PanelPageState, settings: Settings, tabId: number | null, revealDelay = 250) {
  const suggestedRef = useRef(new Map<string, Suggestion>());
  const [phase, setPhase] = useState<Phase>('idle');
  const [plan, setPlan] = useState<PagePlan | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState('');
  const [signedOut, setSignedOut] = useState(false);
  // Problems that did not stop the fill ("your resume could not be loaded"), each said once.
  const [warnings, setWarnings] = useState<string[]>([]);
  const [notice, setNotice] = useState('');
  const [resume, setResume] = useState<ResumeFile | null>(null);
  const [resumes, setResumes] = useState<ResumeSummary[]>([]);
  // Whether the resume list has come back: an empty list then means a new account (#395).
  const [resumesRead, setResumesRead] = useState(false);
  const [selectedResumeId, setSelectedResumeId] = useState<number | null>(null);
  // The resume the user picked in the panel: it stays through Autofill and later steps.
  const picked = useRef<number | null>(null);
  // The resume file and the letter's PDF, kept while the panel is open: pressing Autofill again, or
  // the next step of a long form, attaches them without asking the server to make them again.
  const resumeCache = useRef<{ key: string; at: number; file: Promise<ResumeFile | null> } | null>(null);
  const letterPdfCache = useRef<{ key: string; file: { name: string; base64: string } } | null>(null);
  const [letter, setLetter] = useState('');
  const [flow, setFlow] = useState<Flow | null>(null);
  const [thinking, setThinking] = useState(0);
  const [corrections, setCorrections] = useState<DetailCorrection[]>([]);
  // Fields Wera filled that the person then changed on the page, and whether this page was reported.
  const changedIds = useRef(new Set<string>());
  const reported = useRef(false);
  // Fields the person told Wera never to fill on this site (#271).
  const never = useRef<Set<string>>(new Set());
  useEffect(() => {
    void neverFill(siteKey(document)).then((k) => (never.current = k), () => {});
  }, []);
  const runIdRef = useRef(0);
  const siteRef = useRef('');
  // The employer asks for no AI, and the user chose to have Wera draft anyway.
  const [draftAnyway, setDraftAnyway] = useState(false);
  const noAiHere = useMemo(() => [...(page.info?.traps ?? []), ...(plan?.traps ?? [])].some((t) => t.kind === 'ai_policy'), [page.info?.traps, plan?.traps]);
  const applicant = useRef<Applicant | null>(null);
  const bank = useRef<SavedAnswer[]>([]);
  const scanReq = useRef<ScanRequest | null>(null);
  const sources = useRef<Record<string, string>>({});
  // Sections Wera has pressed Add in, by form address: never again for that form, whatever
  // re-renders look like a new step (an Add that opens a dialog, blocks Wera can't read).
  const addedFor = useRef(new Set<string>());
  // The resume and letter as last read: a fill started in the same run as the read must see them.
  const files = useRef<{ resume: ResumeFile | null; letter: string }>({ resume: null, letter: '' });
  // The rows as last rendered, for work that finishes after several updates.
  const latest = useRef<Row[]>([]);
  useEffect(() => {
    latest.current = rows;
  });
  const counted = useRef(false);
  // Stop: work that is waiting (on the AI, on the page settling) gives up at once, and nothing more is entered.
  const halt = useRef<Halt>(newHalt());
  const orStop = useCallback(<T,>(p: Promise<T>): Promise<T | null> => Promise.race([p, halt.current.stopped]), []);
  // The panel went away (the page rebuilt itself, Wera was hidden): its fill ends with it,
  // or it would go on filling whatever form the page shows next.
  useEffect(() => () => halt.current.stop(), []);
  const host = location.host;
  const jobId = page.job?.id ?? null;
  const posting = useMemo(() => ({
    company: page.job?.company ?? page.info?.draft?.company ?? page.handle.company,
    title: page.job?.title ?? (page.info?.draft?.title || page.handle.title || document.title),
    description: page.info?.draft?.description || page.info?.text || '',
    location: page.job?.location_summary ?? page.job?.location_raw ?? page.info?.draft?.location ?? page.handle.draft?.location ?? '',
  }), [page.job, page.info, page.handle]);
  // Where the job is, for work-rights questions: its location, what the AI read when it ruled the job
  // outside the US ("Munich, Germany"), and the title, which often names the city ("... - London, UK")
  // when the page's location doesn't ("In-Office") (#404, #414).
  const jobPlace = useMemo(() => {
    const nonUs = page.job?.exclude_reason?.endsWith('non_us') ? page.job.exclude_evidence ?? '' : '';
    return [posting.location, nonUs, posting.title].filter(Boolean).join(' | ');
  }, [posting.location, posting.title, page.job]);

  const warn = useCallback((msg: string, cause?: unknown) => {
    log.warn('autofill', msg, cause);
    setWarnings((w) => (w.includes(msg) ? w : [...w, msg]));
  }, []);

  const merge = useCallback((got: Row[]) => {
    const by = new Map(got.map((r) => [r.id, r]));
    setRows((rs) => rs.map((r) => by.get(r.id) ?? r));
  }, []);

  // On an application, what a fill needs from Wera loads before the press: the details and the
  // resume file (which the server makes as a PDF). Nothing is filled or sent to the AI.
  const warmed = useRef('');
  const onForm = !!page.info?.hasForm && !page.loading;
  useEffect(() => {
    const key = `${jobId ?? ''}|${picked.current ?? ''}`;
    if (!onForm || warmed.current === key) return;
    const first = warmed.current === '';
    warmed.current = key;
    const serverKey = api.dashboardUrl('');
    if (first) void loadProfileCache(serverKey).then(async (cached) => {
      if (!cached) {
        const [v, s] = await Promise.all([api.applicant(), api.answers().catch(() => [] as SavedAnswer[])]);
        await saveProfileCache(serverKey, v, s);
      }
    }).catch(() => {});
    if (resumeCache.current?.key !== key) {
      const file = api.resumeFile(jobId, picked.current);
      resumeCache.current = { key, at: Date.now(), file };
      file.catch(() => {
        resumeCache.current = null;
      });
    }
    // Preload any existing cover letter for this job so the standalone Insert button is ready before full Autofill.
    if (jobId != null && !files.current.letter) {
      void api.coverLetter(jobId).then((l) => {
        if (l?.body) {
          files.current = { ...files.current, letter: l.body };
          setLetter(l.body);
        }
      }).catch(() => {});
    }
  }, [onForm, api, jobId]);

  /** Reads the form in every frame (and adds job and school blocks the resume needs, once). */
  const read = useCallback(async (): Promise<{ plan: PagePlan; rows: Row[] } | null> => {
    setPhase('reading');
    setError('');
    setSignedOut(false);
    setWarnings([]);
    try {
      const serverKey = api.dashboardUrl('');
      const cached = await loadProfileCache(serverKey);
      const fetchProfile = async (silent: boolean) => {
        const [v, s] = await Promise.all([
          api.applicant(),
          api.answers().catch((e: unknown) => {
            if (!silent) warn(describeError(e, "Couldn't load your earlier answers, so Wera fills without them"), e);
            return [] as SavedAnswer[];
          }),
        ]);
        void saveProfileCache(serverKey, v, s);
        return { view: v, saved: s };
      };
      if (cached) void fetchProfile(true).catch(() => {});
      const [{ view, saved }, file, cover] = await Promise.all([
        cached ? Promise.resolve(cached) : fetchProfile(false),
        (async () => {
          const key = `${jobId ?? ''}|${picked.current ?? ''}`;
          const hit = resumeCache.current;
          if (hit && hit.key === key && Date.now() - hit.at < RESUME_CACHE_MS) return hit.file;
          const file = api.resumeFile(jobId, picked.current);
          resumeCache.current = { key, at: Date.now(), file };
          file.catch(() => {
            resumeCache.current = null;
          });
          return file;
        })().catch((e: unknown) => {
          warn(describeError(e, "Couldn't load your resume, so Wera won't attach it"), e);
          return null;
        }),
        jobId != null ? api.coverLetter(jobId).catch((e: unknown) => {
          warn(describeError(e, "Couldn't load this job's cover letter"), e);
          return null;
        }) : Promise.resolve(null),
      ]);
      applicant.current = view.applicant;
      bank.current = saved;
      sources.current = view.sources;
      files.current = { resume: file, letter: cover?.body ?? '' };
      setResume(file);
      if (file?.id != null) setSelectedResumeId(file.id);
      setLetter(cover?.body ?? '');
      const profile: Profile = { ...view.applicant, experience: view.experience, education: view.education, skills: view.skills };
      const req: ScanRequest = {
        profile, answers: saved.map((s) => ({ question: s.question, answer: s.answer, company: s.company })),
        resumeName: file?.name, coverLetter: !!cover?.body, company: posting.company || undefined, jobLocation: jobPlace || undefined,
      };
      scanReq.current = req;
      let p = await frames('scan', req);
      const blockKey = (ad: NonNullable<PagePlan['adders']>[number]) => `${location.pathname}|${ad.frameId ?? 0}|${ad.section}`;
      const todo = (p.adders ?? []).filter((ad) => !addedFor.current.has(blockKey(ad)));
      if (todo.length) {
        let added = 0;
        for (const ad of todo) {
          addedFor.current.add(blockKey(ad));
          added += await frames('add-entries', ad.frameId ?? 0, ad.section, ad.missing);
        }
        if (added) {
          log.info('autofill', `added ${added} job/school block(s) for the resume`);
          await wait(200);
          p = await frames('scan', req);
          // Slow ATSs (Workday) may still be mounting the new block's inputs: give them one more settle pass.
          if (p.adders?.some((ad) => todo.some((t) => t.section === ad.section))) {
            await wait(600);
            p = await frames('scan', req);
          }
        }
      }
      const next = withNever(rowsFor(p, view.sources, payFromText(posting.description)), never.current, neverKey);
      log.info('autofill', `read ${next.length} fields; Wera knows ${next.filter((r) => r.checked).length}`);
      setPlan(p);
      setRows(next);
      return { plan: p, rows: next };
    } catch (e) {
      log.error('autofill', 'reading the form failed', e);
      if (isSignedOut(e)) setSignedOut(true);
      setError(describeError(e, "Couldn't read this application"));
      setPhase('idle');
      return null;
    }
  }, [api, jobId, posting.company, posting.description, jobPlace, warn]);

  /**
   * The page's posting as Wera can save it: its job data, else what the
   * AI reads off the page, else its title and text (a Greenhouse form has
   * no job data, and a job must be saved to write its letter).
   */
  const draftOfPage = useCallback(async (): Promise<JobDraft | null> => {
    return readPageDraft(api, page, { allowFallback: true });
  }, [api, page]);

  // One save per page at a time: Autofill's save and the cover letter's asked together, and on a
  // slow server one timed out while the other saved, so the panel said both (#412).
  const saving = useRef<{ url: string; job: Promise<number | null> } | null>(null);

  /** The job this application is for in Wera: the page's, else its posting saved now so the application shows up. */
  const ensureJob = useCallback(async (): Promise<number | null> => {
    if (jobId != null) return jobId;
    const url = location.href;
    if (saving.current?.url === url) return saving.current.job;
    const job = (async () => {
      const draft = await draftOfPage();
      if (!draft) return null;
      try {
        const j = await api.addJob(draft);
        page.setJob(j);
        const title = j?.title || draft.title || 'this job';
        const company = j?.company || draft.company || '';
        setNotice(`Saved ${title}${company ? ` at ${company}` : ''} to your Wera lists, so this application shows up there.`);
        return j?.id ?? null;
      } catch (e) {
        warn(describeError(e, "Couldn't save this job to your Wera lists"), e);
        return null;
      }
    })();
    saving.current = { url, job };
    // A failed save may be tried again by the next action.
    void job.then((id) => {
      if (id == null && saving.current?.job === job) saving.current = null;
    });
    return job;
  }, [api, draftOfPage, jobId, page, warn]);

  /** Fills rows in the page; each ticks off as its frame reports it. Returns the results. */
  const fill = useCallback(async (list: Row[]): Promise<FillResult[]> => {
    const items = list.filter((r) => r.checked && r.value !== '').map((r) => ({ id: r.id, value: r.value, label: r.label, kind: r.kind, entry: r.entry, check: r.chosen || undefined }));
    if (!items.length || halt.current.on) return [];
    const queued = new Set(items.map((i) => i.id));
    setRows((rs) => rs.map((r) => (queued.has(r.id) ? { ...r, status: 'filling', result: undefined } : r)));
    const wantsLetterFile = list.some((r) => r.checked && r.value === LETTER && r.kind === 'file');
    const forJob = wantsLetterFile ? await ensureJob() : jobId;
    const letterText = files.current.letter ?? '';
    const letterKey = `${forJob ?? ''}|${letterText.length}|${letterText.slice(0, 64)}|${letterText.slice(-64)}`;
    const cachedPdf = letterPdfCache.current?.key === letterKey ? letterPdfCache.current.file : null;
    const letterFile = !wantsLetterFile || forJob == null ? null : cachedPdf ?? await api.coverLetterPdf(forJob).then((f) => {
      if (f) letterPdfCache.current = { key: letterKey, file: f };
      return f;
    }).catch((e: unknown) => {
      warn(describeError(e, "Couldn't make the cover letter PDF"), e);
      return null;
    });
    const { resume: file, letter: body } = files.current;
    if (halt.current.on) return [];
    const results = await frames('apply', { items, resume: file ?? undefined, coverLetter: body || undefined, letterFile: letterFile ?? undefined, pace: 0 });
    const by = new Map(results.map((x) => [x.id, x]));
    setRows((rs) => rs.map((r) => {
      const x = by.get(r.id);
      // Stopped before its turn: back to how it stood, to fill on the next run.
      return !x ? r : x.status === 'skipped' ? { ...r, status: undefined, result: undefined } : { ...r, status: x.status, result: x.note ?? x.value, byPerson: x.status === 'already' ? r.byPerson : undefined };
    }));
    const missed = results.filter((x) => x.status === 'review');
    if (missed.length) log.info('autofill', `${missed.length} field(s) to check`, missed.map((x) => `${x.label}: ${x.note ?? ''}`));
    return results;
  }, [api, ensureJob, jobId, warn]);

  /** Asks the AI about what Wera's details left empty, in parallel batches; fills sure answers as each lands. */
  const suggestAndFill = useCallback(async (list: Row[]) => {
    let ask = list.filter(needsSuggestion);
    if (!settings.aiSuggest || !ask.length) return;
    const cache = suggestedRef.current;
    // Dropdowns that list their choices only once opened: read them first, so the AI picks from the real list.
    const blind = ask.filter((r) => (r.kind === 'listbox' || r.kind === 'combobox') && !r.options.length && !cache.has(suggestKey(r)));
    if (blind.length) {
      const opts: Record<string, string[]> = await frames('options', blind.map((r) => r.id)).catch((e: unknown) => {
        log.warn('autofill', 'reading dropdown choices failed', e);
        return {};
      });
      ask = ask.map((r) => (opts[r.id]?.length ? { ...r, options: opts[r.id]! } : r));
    }
    const fresh = ask.filter((r) => !cache.has(suggestKey(r)));
    const answered = async (batch: Row[]) => {
      const out: Row[] = [];
      for (const r of batch) {
        const s = cache.get(suggestKey(r));
        if (!s || !fitsPurpose(r.purpose, s.value) || !readsLikeAnswer(r, s.value)) continue;
        // Sure answers go in. So does an inferred pick from a list of choices, marked for the user to check; other guesses wait for a click.
        const chosen = s.confidence !== 'high' && mayChoose(r, s.value);
        const row: Row = { ...r, value: s.value, source: 'ai', confidence: s.confidence, note: s.why || (s.confidence === 'low' ? 'a guess: check it' : ''), checked: s.confidence === 'high' || chosen, chosen: chosen || undefined };
        out.push(isSalary(row) ? asSalaryOffer(row, payFromText(posting.description)) : row);
      }
      if (!out.length || halt.current.on) return;
      merge(out);
      await fill(out.filter((r) => r.checked));
    };
    // Answers from earlier in this page's life first, then new ones, eight fields to a request.
    await answered(ask.filter((r) => cache.has(suggestKey(r))));
    let failed = 0;
    let cause: unknown = null;
    await Promise.all(chunk(fresh, 8).map(async (batch) => {
      const fields: SuggestField[] = batch.map((r) => ({ id: r.id, label: r.asked ?? r.label, kind: r.kind, options: r.options.length ? r.options : undefined, required: r.required || undefined, max_length: r.maxLength }));
      const got = await orStop(api.suggest(fields, jobId, posting).then((x) => x.answers).catch((e: unknown) => {
        failed += batch.length;
        cause = e;
        return null;
      }));
      if (!got) return;
      const byId = new Map(got.map((s) => [s.id, s]));
      for (const r of batch) {
        const hit = byId.get(r.id);
        if (hit) cache.set(suggestKey(r), hit);
      }
      await answered(batch);
    }));
    if (failed && !halt.current.on) warn(describeError(cause, `Wera's AI couldn't answer ${failed} field${failed === 1 ? '' : 's'}: fill them in yourself`), cause);
  }, [api, fill, jobId, merge, orStop, posting, settings.aiSuggest, warn]);

  /** Answers open questions: the user's earlier answer when the question matches, else a draft (three at a time). */
  const draftAndFill = useCallback(async (list: Row[], anyway = draftAnyway) => {
    const open = list.filter(needsDraft);
    if (!open.length) return;
    const fromBank: Row[] = [];
    const toDraft: Row[] = [];
    for (const r of open) {
      const hit = bestAnswer(bank.current, r.label, 0.75, posting.company);
      if (hit && hit.answer.length >= 20) fromBank.push({ ...r, value: hit.answer, source: 'saved', note: 'your earlier answer', checked: true });
      else toDraft.push(r);
    }
    if (fromBank.length) {
      merge(fromBank);
      await fill(fromBank);
    }
    if (!settings.aiQuestions) return;
    if (noAiHere && !anyway) {
      merge(toDraft.map((r) => ({ ...r, note: 'the employer asks for your own words here: write it yourself' })));
      return;
    }
    let failed = 0;
    let cause: unknown = null;
    await pool(toDraft, 3, async (r) => {
      const words = r.maxLength ? Math.max(25, Math.min(300, Math.floor(r.maxLength / 7))) : 150;
      if (halt.current.on) return;
      const a = await orStop(api.answer(r.asked ?? r.label, jobId, words, posting).catch((e: unknown) => {
        failed++;
        cause = e;
        return null;
      }));
      if (halt.current.on) return;
      if (!a?.answer || !readsLikeAnswer(r, a.answer)) {
        if (a?.needs_input) merge([{ ...r, note: `add yourself: ${a.needs_input}` }]);
        return;
      }
      const gap = unsupportedNote(a.unsupported);
      const note = a.needs_input ? `drafted by Wera: read it, and add ${a.needs_input}` : gap ? `drafted by Wera: ${gap}` : 'drafted by Wera: read it';
      const row: Row = { ...r, value: a.answer, source: 'ai', note, checked: true, drafted: true };
      merge([row]);
      await fill([row]);
    });
    if (failed && !halt.current.on) warn(describeError(cause, `Wera couldn't draft ${failed} answer${failed === 1 ? '' : 's'}; write ${failed === 1 ? 'it' : 'them'} on the form, or use the Wera button in the box`), cause);
  }, [api, draftAnyway, fill, jobId, merge, noAiHere, orStop, posting, settings.aiQuestions, warn]);

  /** The user read that the employer asks for no AI, and wants Wera's drafts all the same. */
  const draftDespitePolicy = useCallback(async () => {
    setDraftAnyway(true);
    setPhase('thinking');
    await draftAndFill(latest.current, true).catch((e: unknown) => setError(describeError(e, "Couldn't draft these answers")));
    setPhase('filled');
  }, [draftAndFill]);

  /**
   * "If yes, please explain", once the question before it has its answer:
   * asked of the AI with that answer when it applies, "N/A" when it does
   * not and the form insists, and left for the user until then. first is
   * the page's fields in page order.
   */
  const followUps = useCallback(async (first: Row[]) => {
    const now = new Map(latest.current.map((r) => [r.id, r]));
    const rows = first.map((r) => now.get(r.id) ?? r);
    const ask: Row[] = [];
    const moot: Row[] = [];
    const waiting: Row[] = [];
    rows.forEach((r, i) => {
      const f = followUpOf(rows, i);
      if (!f || r.value !== '' || r.current !== '' || r.trap || r.never) return;
      if (f.applies) ask.push({ ...r, asked: `${f.question.label} ${f.said}. ${r.label}` });
      else if (f.applies === null) waiting.push({ ...r, note: `depends on "${f.question.label.slice(0, 60)}": answer that first` });
      else if (r.required && (r.kind === 'text' || r.kind === 'textarea')) moot.push({ ...r, value: 'N/A', source: 'details', note: `does not apply: you answered "${f.said}"`, checked: true });
    });
    merge([...waiting, ...moot]);
    await fill(moot);
    await Promise.all([suggestAndFill(ask), draftAndFill(ask)]);
  }, [draftAndFill, fill, merge, suggestAndFill]);

  /**
   * A form that asks for a cover letter when this job has none yet: Wera
   * writes one for the job (from the resume and the posting) and attaches
   * it, as a PDF or in the box, for the user to read. Only when drafting
   * is on.
   */
  const letterAndFill = useCallback(async (list: Row[]) => {
    const want = list.filter(needsLetter);
    if (!want.length || files.current.letter || !settings.aiQuestions || (noAiHere && !draftAnyway)) return;
    const forJob = await ensureJob();
    if (halt.current.on) return;
    if (forJob == null) {
      merge(want.map((r) => ({ ...r, note: 'save the job from its posting, then write its letter in the panel' })));
      return;
    }
    try {
      const l = await orStop(api.writeCoverLetter(forJob));
      if (!l?.body) return;
      files.current = { ...files.current, letter: l.body };
      setLetter(l.body);
      log.info('autofill', 'wrote a cover letter for this job');
    } catch (e) {
      warn(describeError(e, "Couldn't write a cover letter for this job; attach your own"), e);
      return;
    }
    const rows = want.map((r): Row => ({ ...r, value: LETTER, source: 'ai', note: 'Wera wrote this letter for this job: read it', checked: true, drafted: true }));
    merge(rows);
    await fill(rows);
  }, [api, draftAnyway, ensureJob, fill, merge, noAiHere, orStop, settings.aiQuestions, warn]);

  /** Remembers the page's answers for the next form (details are learned by the page itself, on Next or Submit). */
  const learn = useCallback(async (list: Row[]) => {
    if (!settings.learn || !list.length) return;
    try {
      const snap = await frames('snapshot');
      const answers = answersToLearn(list, snap, bank.current, posting.company);
      if (answers.length) {
        await api.saveAnswers(answers);
        void clearProfileCache();
        log.info('autofill', `remembered ${answers.length} answer(s) for next time`);
      }
    } catch (e) {
      warn(describeError(e, "Couldn't save this page's answers for next time"), e);
    }
  }, [api, posting.company, settings.learn, warn]);

  /** Counts the page (once) in Wera's record of this application. */
  const count = useCallback(async (filled: number, fromAI: number, forJob: number | null, sent: RunAttachments) => {
    if (tabId == null || !filled || counted.current) return;
    counted.current = true;
    try {
      const f = (await loadFlow(tabId, host)) ?? { runId: 0, host, jobId: forJob, pages: 1, continuing: false, at: Date.now() };
      const runId = f.runId ? (await api.addRunPage(f.runId, filled, fromAI, sent), f.runId) : (await api.startRun(host, forJob, filled, fromAI, sent)).id;
      const next = { ...f, runId, jobId: forJob ?? f.jobId, continuing: false };
      setFlow(next);
      await saveFlow(tabId, next);
    } catch (e) {
      // Only the dashboard's record of autofills misses this page.
      log.warn('autofill', 'could not record the autofill run', e);
    }
  }, [api, host, tabId]);

  /**
   * How this page's fields fared, once (on Continue or when the site confirms): each field's
   * purpose (never its value), whether Wera filled it and whether the person changed it.
   */
  // Sent without awaiting anything first, so it also goes out as the panel unmounts or the page unloads (#264).
  const reportQuality = useCallback(() => {
    const runId = runIdRef.current;
    if (reported.current || !runId) return;
    reported.current = true;
    const fields = latest.current.filter((r) => r.purpose).map((r) => ({
      purpose: r.purpose!, kind: r.kind, filled: (r.status === 'filled' || changedIds.current.has(r.id)) && !r.byPerson, changed: !r.byPerson && changedIds.current.has(r.id),
    }));
    changedIds.current = new Set();
    if (fields.length) void api.addRunFields(runId, siteRef.current || host, fields).catch((e: unknown) => log.warn('autofill', 'reporting the page\'s fields failed', e));
  }, [api, host]);
  const reportRef = useRef(reportQuality);
  useEffect(() => {
    reportRef.current = reportQuality;
    siteRef.current = plan?.site ?? '';
  }, [reportQuality, plan?.site]);
  useEffect(() => {
    runIdRef.current = flow?.runId ?? runIdRef.current;
  }, [flow?.runId]);
  // The site confirmed the application: the last page is reported too. The panel may unmount on that same
  // render (the Applied card replaces it), and a full-page submit unloads it: report then as well.
  useEffect(() => {
    if (page.submitted) reportRef.current();
  }, [page.submitted]);
  useEffect(() => {
    const handle = page.handle;
    const onHide = () => {
      if (handle.submitted || (handle.sentAt && Date.now() - handle.sentAt < 60_000)) reportRef.current();
    };
    window.addEventListener('pagehide', onHide);
    return () => {
      window.removeEventListener('pagehide', onHide);
      if (handle.submitted) reportRef.current();
    };
  }, [page.handle]);

  /** Undo autofill (#271): puts the fields Wera filled (or just these) back as they were. */
  const undo = useCallback(async (ids?: string[]) => {
    const got = await frames('revert', ids).catch((e: unknown) => {
      log.warn('autofill', 'undo failed', e);
      return [];
    });
    const back = new Set(got.filter((r) => r.ok).map((r) => r.id));
    const theirs = got.filter((r) => r.changed).length;
    const stuck = got.filter((r) => !r.ok && !r.changed);
    const kept = theirs ? ` ${theirs} you changed since stay${theirs === 1 ? 's' : ''} as you left ${theirs === 1 ? 'it' : 'them'}.` : '';
    setRows((rs) => rs.map((r) => (back.has(r.id) ? { ...r, status: undefined, result: '', reverted: true, drafted: false, chosen: false, note: 'put back as it was' } : r)));
    if (stuck.length) setNotice(`Put back ${back.size}; ${stuck.length} Wera couldn't clear: change ${stuck.length === 1 ? 'it' : 'them'} on the page.${kept}`);
    else if (theirs && !back.size) setNotice(`Nothing to put back.${kept}`);
    else if (back.size) setNotice(ids ? 'Put back as it was.' : `Put ${back.size} field${back.size === 1 ? '' : 's'} back as ${back.size === 1 ? 'it was' : 'they were'}.${kept}`);
  }, []);

  /** Never fill this field on this site again, or fill it again (#271). */
  const setNever = useCallback(async (row: Row, on: boolean) => {
    never.current = await setNeverFill(siteKey(document), neverKey(row), on);
    setRows((rs) => rs.map((r) => (neverKey(r) === neverKey(row)
      ? (on ? { ...r, checked: false, never: true, note: 'you told Wera never to fill this here' } : { ...r, never: false, note: undefined })
      : r)));
  }, []);

  /** The page as it is now, once what went in has settled. */
  const rescan = useCallback(async (): Promise<PagePlan | null> => {
    const req = scanReq.current;
    if (!req) return null;
    if ((await orStop(wait(revealDelay).then(() => true))) == null) return null;
    return frames('scan', req).catch((e: unknown) => {
      log.warn('autofill', 'reading the page again failed', e);
      return null;
    });
  }, [orStop, revealDelay]);

  /** Fills the fields that appeared since ("Race" once "Hispanic or Latino" is No). Returns them. */
  const revealed = useCallback(async (now: PagePlan | null, known: Row[]): Promise<Row[]> => {
    if (!now) return [];
    // New fields only: one the page merely re-rendered (a new mark, same label and kind) is not new.
    const seen = new Set(known.flatMap((x) => [x.id, `${x.label}|${x.kind}`]));
    const hasResume = known.some((x) => x.purpose === 'resume' && (x.status === 'filled' || x.status === 'already'));
    const fresh = withNever(rowsFor(now, sources.current, payFromText(posting.description)), never.current, neverKey)
      .filter((x) => !seen.has(x.id) && !seen.has(`${x.label}|${x.kind}`) && !(hasResume && x.purpose === 'resume'));
    if (!fresh.length) return [];
    log.info('autofill', `${fresh.length} field(s) appeared after filling`);
    setPlan(now);
    setRows((rs) => [...rs, ...fresh]);
    await fill(fresh);
    return fresh;
  }, [fill, posting.description]);

  /**
   * Checks what filled still shows: some pages empty a field when they
   * re-render or read a resume. A field left empty is filled once more,
   * and listed if it will not stay. Files are left out: many pages take
   * the file and drop the input it came through.
   */
  const repair = useCallback(async (now: PagePlan | null) => {
    if (!now) return;
    const emptied = (plan: PagePlan, list: Row[]) => {
      const shows = new Map(plan.fields.flatMap((f) => [[f.id, f.current], [`${f.label}|${f.kind}`, f.current]]));
      return list.filter((r) => r.status === 'filled' && r.group !== 'documents' && (shows.get(r.id) ?? shows.get(`${r.label}|${r.kind}`)) === '');
    };
    const lost = emptied(now, latest.current);
    if (!lost.length) return;
    log.info('autofill', `${lost.length} field(s) came back empty`, lost.map((r) => r.label));
    await fill(lost.map((r) => ({ ...r, checked: true })));
    const after = await rescan();
    if (!after) return;
    const gone = new Set(emptied(after, lost).map((r) => r.id));
    if (gone.size) setRows((rs) => rs.map((r) => (gone.has(r.id) ? { ...r, status: 'review', result: 'the page keeps clearing this: fill it yourself' } : r)));
  }, [fill, rescan]);

  /** Autofill: read, attach the files, fill what Wera knows, then the AI's answers and drafts as they come. */
  const autofill = useCallback(async () => {
    const mine = (halt.current = newHalt());
    setNotice('');
    const got = await read();
    if (!got) return;
    // Stopped: what went in stays, nothing waits half done, and Fill again takes it from there.
    const stopped = () => {
      if (!mine.on) return false;
      log.info('autofill', 'stopped by the user');
      setThinking(0);
      setRows((rs) => rs.map((r) => (r.status === 'filling' ? { ...r, status: undefined } : r)));
      setNotice('Stopped. What Wera filled stays on the page. Press Fill again to carry on.');
      setPhase(!got.plan.next || got.plan.next.final ? 'final' : 'filled');
      // Everything this run started has ended by now: the user's own clicks (Use, Tailor) fill again.
      if (halt.current === mine) halt.current = newHalt();
      return true;
    };
    if (stopped()) return;
    setPhase('filling');
    // The job this application is for, saved now (reading the posting may take the AI a while):
    // the letter and the tracker's count wait on it, the fields do not.
    const jobSoon = ensureJob().catch(() => null);
    try {
      // The AI starts on the page's questions at once, while what Wera knows goes in: its answers
      // land as they come (fills in a frame run one at a time). Follow-ups wait for the answers
      // they follow.
      const firsts = got.rows.filter((r) => !isFollowUp(r));
      setThinking(firsts.filter(needsSuggestion).length + firsts.filter(needsDraft).length + (firsts.some(needsLetter) && settings.aiQuestions ? 1 : 0));
      const ai = Promise.all([suggestAndFill(firsts), draftAndFill(firsts), letterAndFill(got.rows)]);
      // The files first: many systems read an uploaded resume and fill the form themselves, over what is there.
      const docs = got.rows.filter((r) => r.group === 'documents');
      await fill(docs);
      await fill(got.rows.filter((r) => r.group !== 'documents' && r.checked));
      if (stopped()) return;
      setPhase('thinking');
      // Answers can reveal more fields, and so can the AI's below.
      let now = await rescan();
      const extra = await revealed(now, got.rows);
      await Promise.all([ai, extra.length ? Promise.all([suggestAndFill(extra), draftAndFill(extra), letterAndFill(extra)]) : null]);
      if (stopped()) return;
      await followUps(latest.current);
      for (let round = 0; round < 2 && !mine.on; round++) {
        now = await rescan();
        const more = await revealed(now, latest.current);
        if (!more.length) break;
        await Promise.all([suggestAndFill(more), draftAndFill(more)]);
        await followUps(latest.current);
      }
      if (stopped()) return;
      setThinking(0);
      await repair(now);
      if (stopped()) return;
      const forJob = await jobSoon;
      const filled = latest.current.filter((x) => x.status === 'filled');
      // Which resume went in (and whether a letter), for the tracker's record of this application.
      const resume = filled.some((x) => x.value === RESUME) ? files.current.resume : null;
      await count(filled.length, filled.filter((x) => x.source === 'ai').length, forJob, {
        resume: resume ? { kind: resume.kind, name: resume.name } : undefined,
        letter: filled.some((x) => x.value === LETTER),
      });
      page.clearNewStep();
      setPhase(!got.plan.next || got.plan.next.final ? 'final' : 'filled');
      // An application the queue opened: say how it came out, for the queue's list.
      if (tabId != null) {
        const needs = needsYou(latest.current).length;
        void queuedHere().then((q) => (q ? reportQueue(needs ? 'needs' : 'ready', { filled: filled.length, needs }) : undefined)).catch(() => {});
      }
    } catch (e) {
      if (stopped()) return;
      log.error('autofill', 'filling failed', e);
      if (isSignedOut(e)) setSignedOut(true);
      setError(describeError(e, 'Wera stopped filling'));
      setRows((rs) => rs.map((r) => (r.status === 'filling' ? { ...r, status: undefined } : r)));
      setPhase('idle');
    }
  }, [read, fill, rescan, revealed, repair, suggestAndFill, draftAndFill, followUps, letterAndFill, settings.aiQuestions, ensureJob, count, page, tabId]);

  /** Stop: ends the fill under way, in the panel and in every frame of the page. Nothing that went in is undone. */
  const stop = useCallback(() => {
    setPhase((p) => {
      if (p === 'continuing') {
        halt.current = newHalt();
        return 'filled';
      }
      if (p === 'reading' || p === 'filling' || p === 'thinking') {
        if (!halt.current.on) {
          halt.current.stop();
          frames('stop').catch((e: unknown) => log.warn('autofill', 'telling the page to stop failed', e));
        }
        return 'stopping';
      }
      return p;
    });
  }, []);

  /** Fills one value the user approved (an AI guess, or a choice they made in the panel). */
  const fillOne = useCallback(async (r: Row, value: string) => {
    // The user chose it: no longer Wera's to flag.
    const row = { ...r, value, checked: true, chosen: undefined, source: r.source ?? 'you' } as Row;
    merge([row]);
    await fill([row]).catch((e: unknown) => setError(describeError(e, `Couldn't fill "${r.label}"`)));
  }, [fill, merge]);

  /** Enters every answer Wera only guessed, for a user who has read them. */
  const acceptGuesses = useCallback(async () => {
    // Salary is never part of "Use all": it is offered on its own.
    const list = latest.current.filter((r) => isGuess(r) && !r.confirm).map((r): Row => ({ ...r, checked: true }));
    merge(list);
    await fill(list).catch((e: unknown) => setError(describeError(e, "Couldn't fill Wera's guesses")));
  }, [fill, merge]);

  /** Approve & continue: learn, press Next, then fill the next page when it shows. */
  const continueOn = useCallback(async () => {
    if (!plan?.next) return;
    setPhase('continuing');
    setError('');
    page.clearNewStep();
    await learn(rows);
    void reportQuality();
    const r = await frames('next', plan.next.id).catch((e: unknown) => {
      log.warn('autofill', 'pressing Next failed', e);
      return { ok: false, final: false };
    });
    if (!r.ok) {
      if (r.final) setPhase('final');
      else {
        setError("Wera couldn't press the page's Next button. Press it yourself, and Wera fills the next page.");
        setPhase('filled');
      }
      return;
    }
    counted.current = false;
    reported.current = false;
    if (tabId != null) {
      const f = (await loadFlow(tabId, host).catch(() => null)) ?? flow ?? { runId: 0, host, jobId, pages: 1, continuing: false, at: Date.now() };
      const next = { ...f, continuing: true, pages: f.pages + 1 };
      setFlow(next);
      await saveFlow(tabId, next).catch((e: unknown) => log.warn('autofill', 'could not keep the application in progress', e));
    }
  }, [plan, page, learn, rows, tabId, host, flow, jobId, reportQuality]);

  // Each field a frame fills is reported as it lands; edits the person makes afterwards teach Wera.
  useEffect(() => {
    const onMessage = (msg: PanelEvent) => {
      if (msg?.type !== 'wera:frame-event') return;
      if (msg.event.type === 'wera:fill-progress') {
        const res = msg.event.result;
        setRows((rs) => rs.map((r) => (r.id === res.id ? { ...r, status: res.status, byPerson: res.status === 'already' ? r.byPerson : undefined, result: res.note ?? res.value } : r)));
        return;
      }
      if (msg.event.type !== 'wera:field-changed') return;
      const { id, value } = msg.event;
      const row = latest.current.find((r) => r.id === id);
      if (!row) return;
      const nextVal = value.trim();
      // If the user manually filled a "Needs you" / review field on the page, update Completion & Needs you live (#365).
      if (row.status !== 'filled' && row.status !== 'already') {
        if (!nextVal) return;
        setRows((rs) => rs.map((r) => (r.id === id ? { ...r, status: 'filled', byPerson: true, result: nextVal, drafted: undefined, chosen: undefined } : r)));
        return;
      }
      // Editing a drafted or inferred answer confirms it as the user's own, clearing it from Needs you (#386).
      if (row.drafted || row.chosen) {
        setRows((rs) => rs.map((r) => (r.id === id ? { ...r, result: nextVal || r.result, drafted: undefined, chosen: undefined } : r)));
      }
      const prevVal = (row.result || row.value).trim();
      if (nextVal === prevVal) return;
      // Their own answer changed again is no correction of Wera's (#447).
      if (!row.byPerson) changedIds.current.add(id);
      // The panel shows what the page holds now; a field they emptied is open again, and stays theirs.
      setRows((rs) => rs.map((r) => (r.id !== id ? r : nextVal
        ? { ...r, result: nextVal, edited: true }
        : { ...r, status: undefined, result: undefined, current: '', checked: false, edited: true, drafted: undefined, chosen: undefined, note: 'you emptied it' })));
      if (!nextVal) return;
      if (row.group === 'questions' || row.group === 'other') {
        if (!settings.learn) return;
        const learned = answersToLearn([row], [{ id: row.id, label: row.label, purpose: row.purpose, kind: row.kind, value: nextVal }], [], posting.company);
        if (!learned.length) return;
        const item = learned[0]!;
        setRows((rs) => rs.map((r) => (r.id === id ? { ...r, result: nextVal } : r)));
        const k = answerKey(item.question);
        bank.current = [...bank.current.filter((a) => answerKey(a.question) !== k), { question: item.question, answer: item.answer, company: item.company, at: Date.now() }];
        void api.saveAnswers(learned).then(() => {
          void clearProfileCache();
          log.info('autofill', `remembered correction for "${item.question}"`);
        }).catch((e: unknown) => log.warn('autofill', 'saving corrected answer failed', e));
        return;
      }
      if ((row.group === 'details' || row.group === 'self_id') && applicant.current) {
        const diff = detailCorrection(applicant.current, row.purpose, nextVal, row.label, jobPlace);
        if (!diff) return;
        setCorrections((prev) => [...prev.filter((c) => c.key !== diff.key), { id, key: diff.key, label: rowLabel(row), from: diff.from, to: diff.to }]);
      }
    };
    chrome.runtime.onMessage.addListener(onMessage);
    return () => chrome.runtime.onMessage.removeListener(onMessage);
  }, [api, posting.company, settings.learn, jobPlace]);

  /** Saves a corrected detail to the person's Wera profile. */
  const acceptCorrection = useCallback(async (c: DetailCorrection) => {
    if (!applicant.current) return;
    const updated = { ...applicant.current, [c.key]: c.to };
    try {
      await api.saveApplicant(updated);
      applicant.current = updated;
      void clearProfileCache();
      setCorrections((prev) => prev.filter((x) => x.key !== c.key));
      setNotice(`Updated ${c.label} in your Wera details.`);
    } catch (e) {
      setError(describeError(e, `Couldn't update ${c.label}`));
    }
  }, [api]);

  /** Dismisses an offered detail update for this page. */
  const dismissCorrection = useCallback((key: ApplicantKey) => {
    setCorrections((prev) => prev.filter((x) => x.key !== key));
  }, []);

  // After Continue: a page that loaded anew fills itself (when the user asked for that); a step shown in place too.
  const started = useRef(false);
  useEffect(() => {
    if (started.current || tabId == null || page.loading || !page.info?.hasForm) return;
    started.current = true;
    void (async () => {
      const f = await loadFlow(tabId, host).catch(() => null);
      setFlow(f);
      // "Apply with Wera" on the posting: this is the application it asked for.
      const applying = await takeApplying(tabId).catch(() => false);
      if (f?.continuing) await saveFlow(tabId, { ...f, continuing: false }).catch(() => {});
      if (applying || (f?.continuing && settings.autoContinue)) {
        // On a pre-form gate (consent, location, account), keep the wish alive so the form after it fills too.
        if (applying && page.info?.gate) await markApplying(tabId).catch(() => {});
        await autofill();
      }
    })();
  }, [tabId, page.loading, page.info?.hasForm, page.info?.gate, host, settings.autoContinue, autofill]);
  // A new step: after Continue, or the site's own Next once Wera has filled this application.
  const started2 = phase === 'continuing' || ((phase === 'filled' || phase === 'final') && !!plan);
  useEffect(() => {
    if (started2 && page.newStep > 0 && settings.autoContinue) {
      counted.current = false;
      reported.current = false;
      // A step the page rendered on its own (an external change): fill it now.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      void autofill();
    }
  }, [started2, page.newStep, settings.autoContinue, autofill]);
  // Still on the same step a while after Next: the site probably flagged something.
  useEffect(() => {
    if (phase !== 'continuing') return;
    const t = window.setTimeout(() => {
      setError('The page did not move on. It may want a field fixed (look for red marks), then press Continue again.');
      setPhase('filled');
    }, 10000);
    return () => window.clearTimeout(t);
  }, [phase]);

  /** Scans the page for document slots alone without filling other fields or invoking AI. */
  const scanDocRows = useCallback(async (purpose: 'cover_letter' | 'resume'): Promise<Row[]> => {
    const existing = latest.current.filter((r) => r.purpose === purpose && (r.kind === 'file' || (purpose === 'cover_letter' && (r.kind === 'textarea' || r.kind === 'text'))));
    if (existing.length) return existing;
    try {
      const p = applicant.current ?? (await loadProfileCache(api.dashboardUrl('')))?.view.applicant ?? (await api.applicant()).applicant;
      const scanned = await frames('scan', { profile: p, answers: bank.current, resumeName: files.current.resume?.name, coverLetter: !!files.current.letter, company: posting.company, jobLocation: jobPlace });
      const found = rowsFor(scanned, sources.current, payFromText(posting.description))
        .filter((r) => r.purpose === purpose && (r.kind === 'file' || (purpose === 'cover_letter' && (r.kind === 'textarea' || r.kind === 'text'))));
      return found;
    } catch (e) {
      if (isSignedOut(e)) throw e;
      return [];
    }
  }, [api, posting.company, posting.description, jobPlace]);

  /** Inserts ONLY the cover letter into the page's cover letter upload/textarea without running full Autofill (#362). */
  const insertLetter = useCallback(async (): Promise<boolean> => {
    setError('');
    setSignedOut(false);
    const body = files.current.letter;
    if (!body) {
      setError('Write a cover letter first, then insert it.');
      return false;
    }
    try {
      const spots = await scanDocRows('cover_letter');
      if (!spots.length) {
        await navigator.clipboard?.writeText(body).catch(() => {});
        setNotice('No cover letter field found on this page. Copied your cover letter to the clipboard.');
        return false;
      }
      const target = spots.map((r): Row => ({ ...r, value: LETTER, source: 'ai', note: 'Wera put your cover letter here', checked: true, drafted: true }));
      if (latest.current.length) merge(target);
      const res = await fill(target);
      const ok = res.some((x) => x.status === 'filled' || x.status === 'already');
      if (ok) {
        const isFile = target.some((r) => r.kind === 'file');
        setNotice(isFile ? 'Attached your cover letter PDF.' : 'Inserted your cover letter into the form.');
      } else {
        setError(res.find((x) => x.note)?.note ?? "Couldn't insert the cover letter into this form.");
      }
      return ok;
    } catch (e) {
      if (isSignedOut(e)) setSignedOut(true);
      setError(describeError(e, "Couldn't insert the cover letter"));
      return false;
    }
  }, [fill, merge, scanDocRows]);

  /** Inserts ONLY the selected/main resume into the page's resume upload without running full Autofill (#363). */
  const insertResume = useCallback(async (): Promise<boolean> => {
    setError('');
    setSignedOut(false);
    try {
      let file = files.current.resume;
      if (!file) {
        file = await api.resumeFile(jobId, picked.current);
        if (file) {
          files.current = { ...files.current, resume: file };
          setResume(file);
        }
      }
      if (!file) {
        setError('Upload a resume in your Wera profile first.');
        return false;
      }
      const spots = await scanDocRows('resume');
      if (!spots.length) {
        setNotice('No resume upload field found on this page.');
        return false;
      }
      const target = spots.map((r): Row => ({ ...r, value: RESUME, source: 'resume', checked: true }));
      if (latest.current.length) merge(target);
      const res = await fill(target);
      const ok = res.some((x) => x.status === 'filled' || x.status === 'already');
      if (ok) setNotice(`Attached ${file.name}.`);
      else setError(res.find((x) => x.note)?.note ?? "Couldn't attach the resume to this form.");
      return ok;
    } catch (e) {
      if (isSignedOut(e)) setSignedOut(true);
      setError(describeError(e, "Couldn't attach the resume"));
      return false;
    }
  }, [api, fill, jobId, merge, scanDocRows]);

  /** Writes the cover letter (for a form that asks for one) and fills it. */
  const writeLetter = useCallback(async (steer?: LetterSteer): Promise<boolean> => {
    setError('');
    setSignedOut(false);
    const forJob = await ensureJob();
    if (forJob == null) {
      setError("Wera couldn't tell which job this is, so it can't write the letter. Save the job from its posting first.");
      return false;
    }
    try {
      const l = await api.writeCoverLetter(forJob, undefined, steer);
      if (!l?.body) return false;
      files.current = { ...files.current, letter: l.body };
      setLetter(l.body);
      // Into the form at once: the letter's box or upload, empty or holding Wera's earlier letter.
      const spots = latest.current.filter((r) => r.purpose === 'cover_letter' && (r.kind === 'file' || r.kind === 'textarea')
        && (r.current === '' || r.value === LETTER || r.status === 'filled'));
      if (spots.length) {
        const rows = spots.map((r): Row => ({ ...r, value: LETTER, source: 'ai', note: 'Wera wrote this letter for this job: read it', checked: true, drafted: true }));
        merge(rows);
        await fill(rows);
      } else if (!latest.current.length) {
        await insertLetter();
      }
      return true;
    } catch (e) {
      if (isSignedOut(e)) setSignedOut(true);
      setError(describeError(e, "Couldn't write the cover letter"));
      return false;
    }
  }, [api, ensureJob, fill, insertLetter, merge]);

  /** Saves the user's own edit of the letter, and puts that in the form. */
  const saveLetter = useCallback(async (body: string): Promise<boolean> => {
    const forJob = await ensureJob();
    if (forJob == null) return false;
    try {
      const l = await api.writeCoverLetter(forJob, body);
      if (!l?.body) return false;
      files.current = { ...files.current, letter: l.body };
      setLetter(l.body);
      const spots = latest.current.filter((r) => r.purpose === 'cover_letter' && (r.value === LETTER || r.status === 'filled'));
      if (spots.length) await fill(spots.map((r) => ({ ...r, value: LETTER, checked: true })));
      return true;
    } catch (e) {
      if (isSignedOut(e)) setSignedOut(true);
      setError(describeError(e, "Couldn't save the letter"));
      return false;
    }
  }, [api, ensureJob, fill]);

  // Load the user's resumes so they can pick which one to attach.
  useEffect(() => {
    let live = true;
    void api.listResumes().then((list) => {
      if (!live) return;
      setResumes(list);
      setResumesRead(true);
      setSelectedResumeId((cur) => cur ?? ((jobId != null ? list.find((r) => r.job_id === jobId) : null) ?? list.find((r) => r.job_id == null && r.is_default) ?? list.find((r) => r.job_id == null))?.id ?? null);
    }).catch(() => {});
    return () => {
      live = false;
    };
  }, [api, jobId]);

  /** Switches the resume to attach, re-attaching immediately if a resume field is already filled. */
  const selectResume = useCallback(async (id: number): Promise<boolean> => {
    const doc = resumes.find((r) => r.id === id);
    if (!doc) return false;
    setError('');
    try {
      const file = await api.resumeFileById(doc.id, doc.job_id == null ? 'base' : 'tailored');
      if (!file) {
        setError("Couldn't download that resume.");
        return false;
      }
      files.current = { ...files.current, resume: file };
      setResume(file);
      setSelectedResumeId(doc.id);
      picked.current = doc.id;
      resumeCache.current = null;
      const attached = latest.current.find((r) => r.purpose === 'resume' && r.kind === 'file');
      if (attached) {
        await fill([{ ...attached, value: RESUME, checked: true }]);
        setNotice(`Attached ${doc.title || file.name}.`);
      } else {
        await insertResume();
      }
      return true;
    } catch (e) {
      if (isSignedOut(e)) setSignedOut(true);
      setError(describeError(e, "Couldn't switch resumes"));
      return false;
    }
  }, [api, fill, insertResume, resumes]);

  /** Writes a resume for this job, and puts it in the form if Wera already attached the other. */
  const tailor = useCallback(async (): Promise<boolean> => {
    setError('');
    const forJob = await ensureJob();
    if (forJob == null) {
      setError("Wera couldn't tell which job this is, so it can't tailor your resume. Save the job from its posting first.");
      return false;
    }
    try {
      // Written from the base resume the user picked, if they picked one.
      const base = resumes.find((r) => r.id === picked.current && r.job_id == null)?.id;
      await api.tailorResume(forJob, '', base);
      picked.current = null;
      resumeCache.current = null;
      const [file, list] = await Promise.all([api.resumeFile(forJob), api.listResumes().catch(() => resumes)]);
      files.current = { ...files.current, resume: file };
      setResume(file);
      setResumes(list);
      if (file?.id != null) setSelectedResumeId(file.id);
      const attached = latest.current.find((r) => r.purpose === 'resume' && r.kind === 'file');
      if (attached) await fill([{ ...attached, value: RESUME, checked: true }]);
      else await insertResume();
      return true;
    } catch (e) {
      if (isSignedOut(e)) setSignedOut(true);
      setError(describeError(e, "Couldn't tailor your resume"));
      return false;
    }
  }, [api, ensureJob, fill, insertResume, resumes]);

  const busy = phase === 'reading' || phase === 'filling' || phase === 'thinking' || phase === 'stopping' || phase === 'continuing';
  /** A fill or continue wait the user can stop. */
  const stoppable = phase === 'reading' || phase === 'filling' || phase === 'thinking' || phase === 'continuing';
  return { stop, stoppable, phase, plan, rows, error, signedOut, warnings, notice, resume, resumes, noResume: resumesRead && resumes.length === 0, selectedResumeId, selectResume, insertResume, letter, insertLetter, flow, thinking, busy, noAiHere: noAiHere && !draftAnyway, corrections, acceptCorrection, dismissCorrection, autofill, fillOne, acceptGuesses, continueOn, writeLetter, saveLetter, tailor, learn, setNotice, draftDespitePolicy, undo, setNever };
}
