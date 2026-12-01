// What tailoring the resume did for a job: the fit score before and with
// the tailored resume, and the share of the job's keywords it shows.
import { useEffect, useState } from 'react';
import { ArrowRight, ChevronDown, Eye } from 'lucide-react';
import type { ResumeDoc, WeraApi } from '../shared/api';
import { log } from '../shared/log';

export interface TailoredScore {
  fit: { before: number; after: number } | null;
  keywords: { before: number | null; after: number } | null;
  /** The job's keywords the tailored resume shows that the main one didn't, and those still missing (#275). */
  added: string[];
  missing: string[];
  /** What tailoring changed, in Wera's words. */
  notes: string[];
  doc: ResumeDoc;
}

/** The job's tailored resume scores, read again whenever `version` changes; null when there is no tailored resume. */
export function useTailoredScore(api: WeraApi, jobId: number | null | undefined, version: number): TailoredScore | null {
  const [score, setScore] = useState<TailoredScore | null>(null);
  useEffect(() => {
    if (jobId == null) return;
    let live = true;
    Promise.all([api.jobResume(jobId), api.jobKeywords(jobId).catch(() => null)]).then(([doc, kw]) => {
      if (!live) return;
      const before = new Set((kw?.coverage?.matched ?? []).map((k) => k.toLowerCase()));
      setScore(doc ? {
        fit: doc.fit_score ?? null,
        keywords: doc.coverage ? { before: kw?.coverage?.percent ?? null, after: doc.coverage.percent } : null,
        added: kw?.coverage ? (doc.coverage?.matched ?? []).filter((k) => !before.has(k.toLowerCase())) : [],
        missing: doc.coverage?.missing ?? [],
        notes: doc.notes ?? [],
        doc,
      } : null);
    }, (e: unknown) => log.warn('tailor', "reading the tailored resume's score failed", e));
    return () => {
      live = false;
    };
  }, [api, jobId, version]);
  return score;
}

function Change({ label, before, after, unit = '' }: { label: string; before: number | null; after: number; unit?: string }) {
  const up = before != null && after > before;
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap">
      <span className="text-faint">{label}</span>
      {before != null && before !== after && (
        <><span className="font-mono text-muted">{before}{unit}</span><ArrowRight className="size-3 text-faint" /></>
      )}
      <span className={`font-mono font-semibold ${up ? 'text-good' : 'text-text'}`}>{after}{unit}</span>
    </span>
  );
}

const chips = (list: string[], tone: string) => (
  <span className="flex flex-wrap gap-1">{list.slice(0, 24).map((k) => <span key={k} className={`rounded px-1.5 py-0.5 text-[10px] ${tone}`}>{k}</span>)}</span>
);

/**
 * "Fit 72 → 78 · Keywords 55% → 82%", and under "What changed" (#275): the keywords tailoring added,
 * those still missing, what it changed, and a preview of the pages before they are attached.
 */
export function TailoredLine({ score, api }: { score: TailoredScore | null; api?: WeraApi }) {
  const [open, setOpen] = useState(false);
  const [previewState, setPreviewState] = useState<{ doc: unknown; pages: string[] } | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [failed, setFailed] = useState('');
  if (!score || (!score.fit && !score.keywords)) return null;
  const pages = previewState?.doc === score.doc ? previewState.pages : null;
  const more = score.added.length > 0 || score.missing.length > 0 || score.notes.length > 0 || !!api;
  const preview = async () => {
    if (!api) return;
    setPreviewing(true);
    setFailed('');
    try {
      setPreviewState({ doc: score.doc, pages: (await api.previewResume(score.doc)).pages });
    } catch (e) {
      log.warn('tailor', 'previewing the tailored resume failed', e);
      setFailed("Couldn't show the preview. Open it in Wera instead.");
    } finally {
      setPreviewing(false);
    }
  };
  return (
    <div className="mt-0.5 space-y-1.5">
      <p className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px]" aria-label="What the tailored resume scores">
        {score.fit && <Change label="Fit" before={score.fit.before} after={score.fit.after} />}
        {score.keywords && <Change label="Keywords" before={score.keywords.before} after={score.keywords.after} unit="%" />}
        {more && (
          <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="inline-flex items-center gap-0.5 text-faint hover:text-text">
            What changed <ChevronDown className={`size-3 transition-transform ${open ? 'rotate-180' : ''}`} />
          </button>
        )}
      </p>
      {open && (
        <div className="space-y-1.5 text-[11px]" aria-label="What tailoring changed">
          {score.added.length > 0 && <div><p className="text-faint">Added keywords</p>{chips(score.added, 'bg-good/10 text-good')}</div>}
          {score.missing.length > 0 && <div><p className="text-faint">Still missing</p>{chips(score.missing, 'bg-surface-2 text-muted')}</div>}
          {score.notes.length > 0 && <ul className="list-disc space-y-0.5 pl-4 text-muted">{score.notes.slice(0, 6).map((n) => <li key={n}>{n}</li>)}</ul>}
          {api && !pages && (
            <button type="button" onClick={() => void preview()} disabled={previewing} className="inline-flex items-center gap-1 font-medium text-accent hover:underline disabled:opacity-60">
              <Eye className="size-3" /> {previewing ? 'Rendering…' : 'Preview the pages'}
            </button>
          )}
          {failed && <p className="text-bad">{failed}</p>}
          {pages && (
            <div className="space-y-1.5" aria-label="Tailored resume preview">
              {/* As images: nothing in a rendered page can run inside the job site. */}
              {pages.map((svg, i) => (
                <img key={i} alt={`Page ${i + 1} of the tailored resume`} className="w-full rounded border border-border bg-white"
                  src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`} />
              ))}
              <p className="text-faint">{pages.length} page{pages.length === 1 ? '' : 's'}{score.doc.fit?.one_page === false ? ': longer than one page' : ''}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
