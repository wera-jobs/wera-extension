// A multi-page application in progress in one tab: which page Wera is on,
// the run it reports to Wera, and whether the user pressed Continue (so
// the panel fills the next page when it appears, even after a page load).
// Session storage: gone when the browser closes.
import { readTab, writeTab } from './tabStore';

export interface Flow {
  /** The autofill run in Wera (0 until the first page is filled). */
  runId: number;
  host: string;
  jobId: number | null;
  /** Pages filled so far. */
  pages: number;
  /** The user pressed Continue: fill the next page when it shows. */
  continuing: boolean;
  at: number;
}

const KEY = 'wera.flows';
const APPLYING = 'wera.applying';
/** How long "Apply with Wera" waits for its application to show: long enough to sign in or make an account. */
const APPLYING_TTL = 15 * 60_000;
const TTL = 3 * 3600_000;

/** The tab's application in progress, if it is recent and on the same site. */
export async function loadFlow(tabId: number, host: string): Promise<Flow | null> {
  const f = await readTab<Flow>(KEY, tabId);
  return f && f.host === host && Date.now() - f.at < TTL ? f : null;
}

export async function saveFlow(tabId: number, f: Flow | null): Promise<void> {
  await writeTab(KEY, tabId, f && { ...f, at: Date.now() });
}

/** The user pressed Apply with Wera on this tab: the application that shows next fills itself. */
export async function markApplying(tabId: number): Promise<void> {
  await writeTab(APPLYING, tabId, Date.now());
}

/** Whether the user pressed Apply with Wera on this tab moments ago; it counts once. */
export async function takeApplying(tabId: number): Promise<boolean> {
  const at = await readTab<number>(APPLYING, tabId);
  if (at == null) return false;
  await writeTab(APPLYING, tabId, null);
  return Date.now() - at < APPLYING_TTL;
}

/** When the user pressed Apply with Wera on this tab, if no application has taken it yet (it is still waiting). */
export async function applyingSince(tabId: number): Promise<number | null> {
  const at = await readTab<number>(APPLYING, tabId);
  return at != null && Date.now() - at < APPLYING_TTL ? at : null;
}

/** An Apply button often opens the application in a new tab: the wish goes with it. */
export async function passApplying(fromTab: number, toTab: number): Promise<void> {
  if (await takeApplying(fromTab)) await markApplying(toTab);
}
