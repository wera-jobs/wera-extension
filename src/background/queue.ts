// Runs the application queue (see shared/queue). Every change goes through
// one promise chain here (#270), so a report, a pump and a Remove pressed
// at once never overwrite each other or open a job twice.
import { markApplying } from '../shared/flow';
import { loadQueue, queuePlan, QUEUE_FILL_MS, QUEUE_KEY, QUEUE_MAX_ITEMS, type QueueItem, type QueueOp } from '../shared/queue';
import { rememberTabJob } from '../shared/storage';

let chain: Promise<unknown> = Promise.resolve();

/** Runs fn on the queue as it is now and keeps what it returns; one at a time. */
export function mutate<T = void>(fn: (items: QueueItem[]) => { items: QueueItem[]; result?: T } | QueueItem[]): Promise<T | undefined> {
  const run = chain.then(async () => {
    const before = await loadQueue();
    const out = fn(before);
    const { items, result } = Array.isArray(out) ? { items: out, result: undefined } : out;
    // Nothing changed (the same list back): no write, so a storage listener never sees a change that isn't one.
    if (items !== before) await chrome.storage.local.set({ [QUEUE_KEY]: items });
    return result;
  });
  chain = run.catch(() => {});
  return run;
}

/** Lines a job up (once per address). Returns false when the queue is full. */
export function addToQueue(job: { url: string; title: string; company: string; jobId?: number }): Promise<boolean | undefined> {
  return mutate<boolean>((items) => {
    if (items.some((i) => i.url === job.url && i.status !== 'submitted' && i.status !== 'failed')) return { items, result: true };
    const kept = items.filter((i) => i.url !== job.url);
    if (kept.filter((i) => i.status !== 'submitted').length >= QUEUE_MAX_ITEMS) return { items, result: false };
    const id = `q${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    return { items: [...kept, { ...job, id, status: 'waiting', at: Date.now() }], result: true };
  }).then((added) => {
    void pumpQueue();
    return added;
  });
}

let pumping: Promise<void> = Promise.resolve();

/** Opens what may open now and gives up on silent fills. One pass at a time. */
export function pumpQueue(): Promise<void> {
  pumping = pumping.then(pass).catch(() => {});
  return pumping;
}

async function pass(): Promise<void> {
  // Claim the items first, inside the chain: a report racing this pass can no longer undo "filling".
  const claimed = (await mutate<QueueItem[]>((items) => {
    const now = Date.now();
    const { open, stale } = queuePlan(items, now);
    if (!open.length && !stale.length) return { items, result: [] };
    const ids = new Set(open.map((i) => i.id));
    const gone = new Set(stale.map((i) => i.id));
    return {
      items: items.map((i) => (gone.has(i.id) ? { ...i, status: 'failed', at: now } : ids.has(i.id) ? { ...i, status: 'filling', tabId: undefined, at: now } : i)),
      result: open,
    };
  })) ?? [];
  for (const item of claimed) {
    let tabId: number | undefined;
    try {
      const tab = await chrome.tabs.create({ url: item.url, active: false });
      tabId = tab.id;
    } catch {
      tabId = undefined;
    }
    if (tabId == null) {
      await mutate((items) => items.map((i) => (i.id === item.id ? { ...i, status: 'failed', at: Date.now() } : i)));
      continue;
    }
    await markApplying(tabId);
    if (item.jobId) await rememberTabJob(tabId, new URL(item.url).origin, item.jobId).catch(() => {});
    const id = tabId;
    await mutate((items) => items.map((i) => (i.id === item.id ? { ...i, tabId: id } : i)));
  }
  armTimer(await loadQueue());
}

/** A queued tab the person closed: its application is out of the queue's hands. */
export function queueTabClosed(tabId: number): Promise<void> {
  return mutate((items) => {
    if (!items.some((i) => i.tabId === tabId)) return items;
    return items.map((i) => (i.tabId === tabId ? { ...i, tabId: undefined, status: i.status === 'filling' ? 'failed' : i.status, at: Date.now() } : i));
  }).then(() => pumpQueue());
}

/**
 * The browser started again (or Wera was installed or updated): no tab the
 * queue knew is open, and tab ids start over, so a remembered one could
 * name an unrelated tab (#310). Forget every tab; a fill that was under way
 * did not finish, so it shows as failed, ready to retry.
 */
export function queueBrowserRestarted(): Promise<void> {
  return mutate((items) => {
    if (!items.some((i) => i.tabId != null || i.status === 'filling')) return items;
    const now = Date.now();
    return items.map((i) => {
      if (i.tabId == null && i.status !== 'filling') return i;
      const { tabId: _gone, ...rest } = i;
      return i.status === 'filling' ? { ...rest, status: 'failed', at: now } : rest;
    });
  }).then(() => undefined);
}

/** The queued application moved to a tab its page opened (Apply opens a new tab). */
export function passQueueTab(fromTabId: number, toTabId: number): Promise<void> {
  return mutate((items) => {
    if (!items.some((i) => i.tabId === fromTabId && i.status === 'filling')) return items;
    return items.map((i) => (i.tabId === fromTabId && i.status === 'filling' ? { ...i, tabId: toTabId, at: Date.now() } : i));
  }).then(() => undefined);
}

/** The site confirmed the application in this tab (from background/jobs, whether or not a panel is up: #264). */
export function queueSubmitted(tabId: number): Promise<void> {
  return mutate((items) => {
    if (!items.some((i) => i.tabId === tabId && i.status !== 'submitted')) return items;
    return items.map((i) => (i.tabId === tabId && i.status !== 'submitted' ? { ...i, status: 'submitted', at: Date.now() } : i));
  }).then(() => pumpQueue());
}

/** A panel's or page's request; tabId is the sender's tab, so a page only reports on its own application. */
export async function handleQueueOp(op: QueueOp, tabId: number | null): Promise<unknown> {
  switch (op.op) {
    case 'mine':
      return tabId != null && (await loadQueue()).some((i) => i.tabId === tabId && i.status === 'filling');
    case 'report':
      if (tabId == null || !['ready', 'needs', 'failed', 'submitted'].includes(op.status)) return false;
      await mutate((items) => items.map((i) => (i.tabId === tabId && i.status !== 'submitted'
        ? { ...i, status: op.status, ...(op.filled != null ? { filled: op.filled } : {}), ...(op.needs != null ? { needs: op.needs } : {}), at: Date.now() } : i)));
      void pumpQueue();
      return true;
    case 'remove':
      await mutate((items) => items.filter((i) => i.id !== op.id));
      void pumpQueue();
      return true;
    case 'retry':
      await mutate((items) => items.map((i) => (i.id === op.id && (i.status === 'failed' || ((i.status === 'ready' || i.status === 'needs') && i.tabId == null)) ? { ...i, status: 'waiting', tabId: undefined, at: Date.now() } : i)));
      void pumpQueue();
      return true;
    case 'clear-done':
      await mutate((items) => items.filter((i) => i.status !== 'submitted' && i.status !== 'failed'));
      return true;
  }
  return false;
}

const ALARM = 'wera-queue';

/** While something fills, look again shortly after its time is up: a silent fill must not stay "Filling…". */
function armTimer(items: QueueItem[]) {
  const filling = items.filter((i) => i.status === 'filling');
  if (!filling.length) {
    void chrome.alarms?.clear?.(ALARM);
    return;
  }
  const due = Math.min(...filling.map((i) => i.at + QUEUE_FILL_MS)) + 1000;
  void chrome.alarms?.create?.(ALARM, { when: Math.max(due, Date.now() + 30_000) });
}

export function watchQueue(): void {
  // Items lined up some other way (an older version's queue, another window): a pass picks them up.
  // A pass that opens nothing writes nothing, so this never loops.
  chrome.storage.onChanged.addListener((changes, area) => {
    const now = changes[QUEUE_KEY]?.newValue as QueueItem[] | undefined;
    if (area === 'local' && now?.some((i) => i.status === 'waiting')) void pumpQueue();
  });
  chrome.alarms?.onAlarm?.addListener((a) => {
    if (a.name === ALARM) void pumpQueue();
  });
}
