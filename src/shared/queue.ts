// The application queue (#150): jobs the person lined up to apply to.
// Wera opens each in a background tab, two at a time, and fills it; the
// person reviews each one and presses Submit themselves. Wera never
// submits. Kept in chrome.storage.local so every view can read it, but
// only the background changes it (background/queue.ts), one change at a
// time (#270): panels and pages ask it with a message.

export const QUEUE_KEY = 'wera.queue';
/** At most this many applications fill at once (each is a tab with a form). */
export const QUEUE_AT_ONCE = 2;
/** A fill that has not reported back by then is given up on. */
export const QUEUE_FILL_MS = 4 * 60_000;
export const QUEUE_MAX_ITEMS = 30;

export type QueueStatus = 'waiting' | 'filling' | 'ready' | 'needs' | 'submitted' | 'failed';

export interface QueueItem {
  id: string;
  url: string;
  title: string;
  company: string;
  jobId?: number;
  tabId?: number;
  status: QueueStatus;
  /** Fields Wera filled, and the ones left for the person. */
  filled?: number;
  needs?: number;
  /** When it last changed state. */
  at: number;
}

/** What a panel or page may ask the background to do with the queue. */
export type QueueOp =
  | { op: 'remove'; id: string }
  | { op: 'retry'; id: string }
  | { op: 'clear-done' }
  /** How this tab's application came out (the sender's tab: a page can only report its own). */
  | { op: 'report'; status: QueueStatus; filled?: number; needs?: number }
  /** Whether the sender's tab is a queued application still filling. */
  | { op: 'mine' };

export async function loadQueue(): Promise<QueueItem[]> {
  const got = await chrome.storage.local.get(QUEUE_KEY);
  return Array.isArray(got[QUEUE_KEY]) ? (got[QUEUE_KEY] as QueueItem[]) : [];
}

/** Asks the background to change the queue. */
export async function queueOp<T = unknown>(op: QueueOp): Promise<T | null> {
  try {
    return ((await chrome.runtime.sendMessage({ type: 'wera:queue', ...op })) as T | undefined) ?? null;
  } catch {
    return null;
  }
}

/** Whether this tab is one the queue opened, still filling (asked of the background, which knows the tab). */
export async function queuedHere(): Promise<boolean> {
  return (await queueOp<boolean>({ op: 'mine' })) === true;
}

/** What this tab's application came to, for the queue's list. */
export async function reportQueue(status: QueueStatus, counts: { filled?: number; needs?: number } = {}): Promise<void> {
  await queueOp({ op: 'report', status, ...counts });
}

/**
 * The queue's next moves: items to open now, and fills given up on. Pure,
 * so the background's runner is easy to test.
 */
export function queuePlan(items: QueueItem[], now = Date.now()): { open: QueueItem[]; stale: QueueItem[] } {
  const stale = items.filter((i) => i.status === 'filling' && now - i.at > QUEUE_FILL_MS);
  const busy = items.filter((i) => i.status === 'filling').length - stale.length;
  const open = items.filter((i) => i.status === 'waiting').slice(0, Math.max(0, QUEUE_AT_ONCE - busy));
  return { open, stale };
}
