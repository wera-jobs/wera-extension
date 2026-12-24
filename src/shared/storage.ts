import { keyStore } from './keyStore';
import { session } from './session';
import { readTab, writeTab } from './tabStore';
import type { JobDraft } from './types';
import type { WeraUser } from './api';

/** The sign-in: server and user in chrome.storage.local, the key in the key store. */
export interface Session {
  server: string;
  token: string;
  user: WeraUser;
}

const KEY = 'wera.session';

/** Where almost everyone's Wera is; before sign-in, the dashboard there can connect the extension. */
export const DEFAULT_SERVER = 'https://www.wera-jobs.com';

/**
 * The sign-in, key included: for the background and the extension's pages.
 * Content scripts read only loadServer(): the key is not where they can (#309).
 */
export async function loadSession(): Promise<Session | null> {
  const got = await chrome.storage.local.get(KEY);
  const s = got[KEY] as (Omit<Session, 'token'> & { token?: string }) | undefined;
  if (!s) return null;
  const keys = keyStore();
  if (!keys) return s.token ? (s as Session) : null;
  // A sign-in from before the key store: move its key there.
  if (s.token) {
    await keys.set(s.token);
    const { token, ...rest } = s;
    await chrome.storage.local.set({ [KEY]: rest });
    return { ...rest, token };
  }
  const token = await keys.get();
  return token ? { ...s, token } : null;
}

/** The server the user is signed in to, for content scripts: no key. */
export async function loadServer(): Promise<string | null> {
  const got = await chrome.storage.local.get(KEY);
  return (got[KEY] as { server?: string } | undefined)?.server ?? null;
}

export async function saveSession(s: Session | null): Promise<void> {
  const keys = keyStore();
  if (!s) {
    await chrome.storage.local.remove(KEY);
    await keys?.set(null);
    return;
  }
  if (!keys) {
    await chrome.storage.local.set({ [KEY]: s });
    return;
  }
  const { token, ...rest } = s;
  await keys.set(token);
  await chrome.storage.local.set({ [KEY]: rest });
}

const TAB_JOBS = 'wera.tabJobs';
const TAB_JOB_TTL = 15 * 60_000;

interface TabJobEntry {
  origin: string;
  jobId: number;
  at?: number;
}

/**
 * The job a tab was on, so moving from a posting to its application form
 * (often a different URL or external ATS) keeps the job. Session storage:
 * cleared when the browser closes.
 */
export async function rememberTabJob(tabId: number, origin: string, jobId: number): Promise<void> {
  await writeTab(TAB_JOBS, tabId, { origin, jobId, at: Date.now() } satisfies TabJobEntry);
}

/** The tab moved on to a job Wera does not know. */
export async function forgetTabJob(tabId: number): Promise<void> {
  await writeTab(TAB_JOBS, tabId, null);
}

export async function tabJob(tabId: number, origin: string): Promise<number | null> {
  const hit = await readTab<TabJobEntry>(TAB_JOBS, tabId);
  return hit && hit.origin === origin ? hit.jobId : null;
}

/** A recently remembered job on this tab across origins (e.g. careers page redirecting to Workday/Greenhouse). */
export async function recentTabJob(tabId: number, maxAgeMs = TAB_JOB_TTL): Promise<number | null> {
  const hit = await readTab<TabJobEntry>(TAB_JOBS, tabId);
  if (!hit) return null;
  if (hit.at != null && Date.now() - hit.at > maxAgeMs) return null;
  return hit.jobId;
}

/** Copies a tab's recent job to a new tab opened from it (e.g. clicking Apply that opens an ATS in a new tab). */
export async function passTabJob(fromTabId: number, toTabId: number): Promise<void> {
  const hit = await readTab<TabJobEntry>(TAB_JOBS, fromTabId);
  if (!hit || (hit.at != null && Date.now() - hit.at > TAB_JOB_TTL)) return;
  await writeTab(TAB_JOBS, toTabId, { ...hit, at: Date.now() });
}

/** "http://192.168.4.68:3000/" -> "http://192.168.4.68:3000"; null when not http(s). */
export function normalizeServer(raw: string): string | null {
  const text = raw.trim();
  // An address is one word: "not a url at all" is none (#400).
  if (!text || /\s/.test(text)) return null;
  try {
    const u = new URL(text.includes('://') ? text : `https://${text}`);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    // A host name with a dot, localhost, or an address: "wera" alone or "%20" is no server.
    const host = u.hostname;
    if (!/^[a-z0-9.-]+$/i.test(host) && !/^\[[0-9a-f:.]+\]$/i.test(host)) return null;
    if (!host.includes('.') && host !== 'localhost' && !host.startsWith('[')) return null;
    return u.origin;
  } catch {
    return null;
  }
}

const TAB_PAGES = 'wera.tabPages';

/** What the page script saw in a tab: when it last showed a form, and the posting it last showed. */
export interface TabPage {
  formAt?: number;
  /** The site (top frame's host) the form was on: a confirmation counts only there. */
  formHost?: string;
  /** When the user last clicked the form's Submit. */
  sentAt?: number;
  draft?: JobDraft;
  at: number;
}

export async function tabPage(tabId: number): Promise<TabPage | undefined> {
  return readTab<TabPage>(TAB_PAGES, tabId);
}

// One tab's frames can report at once: their notes go in one at a time, so none is lost.
let noting: Promise<unknown> = Promise.resolve();

export function notePage(tabId: number, patch: Partial<TabPage>): Promise<TabPage> {
  const next = noting.then(async () => {
    const page = { ...(await tabPage(tabId)), ...patch, at: Date.now() };
    await writeTab(TAB_PAGES, tabId, page);
    return page;
  });
  noting = next.catch(() => {});
  return next;
}

const PENDING_SERVER = 'wera.pendingServer';

/** The other Wera server the user is connecting through (signed out), for an hour. */
export async function pendingServer(): Promise<string | null> {
  const got: Record<string, unknown> = await session().get(PENDING_SERVER).catch(() => ({}));
  const p = got[PENDING_SERVER] as { server: string; at: number } | undefined;
  return p && Date.now() - p.at < 3_600_000 ? p.server : null;
}

export async function setPendingServer(server: string | null): Promise<void> {
  if (server) await session().set({ [PENDING_SERVER]: { server, at: Date.now() } });
  else await session().remove(PENDING_SERVER);
}
