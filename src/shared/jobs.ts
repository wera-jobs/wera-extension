// What the page script and the Wera panel (both inside the job page) ask
// the background about the page's job. The page reads itself; the
// background holds the sign-in and talks to Wera.
import type { WeraJob } from './api';
import type { LearnedAnswer } from './learn';
import type { FieldPurpose, JobDraft } from './types';

/** A job as the panel's confirmation shows it. */
export interface JobBrief {
  id: number;
  title: string;
  company: string;
  status: string | null;
}

export function briefOf(j: WeraJob): JobBrief {
  return { id: j.id, title: j.title, company: j.company, status: j.application_status };
}

export interface JobContext {
  jobId: number | null;
  posting: { company: string; title: string; description: string } | null;
}

/**
 * What the background did when the page said "thank you for applying".
 * `close`: the user sent the application moments ago and wants the tab
 * closed once Wera has said so (the panel shows the alert, then closes it).
 */
export type SubmitReply =
  /** Moved to Applied; `added`: the job was not in Wera, so it was added from the posting. */
  | { state: 'marked'; job: JobBrief; previous: string | null; added?: boolean; close?: boolean }
  | { state: 'already'; job: JobBrief; close?: boolean }
  /** Not in Wera: the posting this tab showed earlier, if any, can be added as applied. */
  | { state: 'unknown'; draft: { title: string; company: string } | null; close?: boolean }
  | { state: 'off' };

/** One job card on a job-board search list (LinkedIn, Indeed, Glassdoor). */
export interface BadgeQuery {
  key: string;
  url: string;
  title: string;
  company: string;
  text: string;
}

/** Wera's fit badge for one search-list card. */
export interface BadgeResult {
  key: string;
  score: number | null;
  source: 'wera' | 'keywords' | null;
  /** Direct company application URL when Wera knows a non-board link for this job. */
  applyUrl?: string;
  /** What the user's tracker says, when the job is on it. */
  status?: string | null;
  /** The posting offers visa sponsorship. */
  sponsors?: boolean;
  /** Posted in the last three days. */
  early?: boolean;
  /** The posting has come down. */
  closed?: boolean;
  /** The person applied to this role at this company lately, on another address (a repost: #274). */
  repost?: boolean;
  /** How many of the person's recent applications are at this company (#274). */
  companyApplied?: number;
}

export type JobRequest =
  /** The page script found a job page: the tab showed a form now, or this posting. */
  | { type: 'wera:job-seen'; kind: 'form' | 'posting'; draft: JobDraft | null }
  | { type: 'wera:job-submitted'; url: string }
  /** The user clicked the form's Submit (or sent it with Enter): a confirmation that follows is theirs. */
  | { type: 'wera:job-sending' }
  /** The tab's submit event name, from the page's watcher (#309). */
  | { type: 'wera:submit-name' }
  /** The user clicked the site's own Next / Save and Continue button on a form. */
  | { type: 'wera:job-continuing' }
  /** Which job the tab's application is for, and its posting: what drafted answers are written for. */
  | { type: 'wera:job-context' }
  /** The job the tab is on, as Wera has it (the panel's job card); null when not in Wera or signed out. */
  /** posting: the title is the page's own posting's, not a form step's heading. */
  | { type: 'wera:job-resolve'; url: string; title: string; referrer?: string; company?: string; posting?: boolean }
  /** The panel saved or found the tab's job: remember it for the tab's next pages (the application after its posting). */
  | { type: 'wera:job-remember'; jobId: number }
  /** What the user left in a form when moving it on (Next, Submit): its details, and its answers to remember. */
  | { type: 'wera:job-learn'; entries: { purpose: FieldPurpose; value: string; question?: string }[]; answers?: LearnedAnswer[] }
  /** Batch fit lookup for cards on a job-board search list. */
  | { type: 'wera:job-badges'; items: BadgeQuery[] }
  /** Save a card's job to Wera from the search list. */
  | { type: 'wera:job-board-save'; item: BadgeQuery }
  /** Line a card's job up in the application queue (saving it first). */
  | { type: 'wera:job-board-queue'; item: BadgeQuery & { applyUrl?: string } }
  /** The skills a posting asks for that the main resume has and lacks (LinkedIn's inline card). */
  | { type: 'wera:job-skills'; title: string; description: string };

/** A posting's skills against the main resume: null when signed out or without a resume. */
export interface SkillsMatch {
  matched: string[];
  missing: string[];
  percent: number;
}

export const isJobRequest = (m: unknown): m is JobRequest =>
  !!m && typeof m === 'object' && typeof (m as { type?: unknown }).type === 'string' && (m as { type: string }).type.startsWith('wera:job-')
  && (m as { type: string }).type !== 'wera:job-changed' && (m as { type: string }).type !== 'wera:job-confirmed';

/** The background tells the top frame's page script about a confirmation an embedded form showed. */
export interface JobConfirmed {
  type: 'wera:job-confirmed';
  reply: SubmitReply;
}

/** Statuses past applying: a confirmation page never moves a job back to Applied. */
export const PAST_APPLIED = new Set(['applied', 'interviewing', 'offer', 'rejected']);

// Why a job is ruled out, in the dashboard's words (wera-frontend src/lib/format.ts prettyReason).
const REASONS: Record<string, string> = {
  'title:no_category': 'Not one of your roles',
  'title:senior': 'Senior title',
  'title:sr': 'Senior title',
  'title:staff': 'Staff title',
  'title:principal': 'Principal title',
  'title:lead': 'Lead title',
  'title:manager': 'Manager title',
  'title:director': 'Director title',
  'title:head_of': 'Head of … title',
  'title:vp': 'VP title',
  'title:intern': 'Internship',
  'title:internship': 'Internship',
  'title:iii': 'Level III title',
  'location:non_us': 'Non-US location',
  'sponsorship:explicit_no': 'Sponsorship explicitly refused',
  'llm:sponsorship_no': 'No sponsorship (AI read)',
  'llm:senior': 'Senior role (AI read)',
  'llm:non_us': 'Outside the US (AI read)',
};

/** A rule's name as a person would say it. */
export function prettyReason(reason: string): string {
  if (reason.startsWith('llm:years>')) return `Needs more than ${reason.slice('llm:years>'.length)} years`;
  if (REASONS[reason]) return REASONS[reason];
  // Any other seniority word the title filter matched, e.g. title:engineering_manager.
  if (reason.startsWith('title:')) {
    const words = reason.slice(6).replace(/_/g, ' ');
    return `${words.charAt(0).toUpperCase()}${words.slice(1)} title`;
  }
  return reason;
}
