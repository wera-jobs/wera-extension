// chrome.storage.session, wherever Wera runs. Only the extension's own
// contexts (the background, its pages) open it directly; content scripts
// ask the background, which keeps it and passes only what they may use
// (#266 for Firefox, #309: a page's frame must not reach the sign-in).

export interface SessionArea {
  get(keys: string | string[]): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(keys: string | string[]): Promise<void>;
}

type SessionOp = { op: 'get'; keys: string | string[] } | { op: 'set'; items: Record<string, unknown> } | { op: 'remove'; keys: string | string[] };
type SessionRequest = { type: 'wera:session' } & SessionOp;

const ask = async <T>(req: SessionOp): Promise<T> => {
  const r = await chrome.runtime.sendMessage<{ type: 'wera:session' } & SessionOp, { ok: boolean; value?: T; error?: string } | undefined>({ type: 'wera:session', ...req });
  if (!r?.ok) throw new Error(r?.error ?? 'session storage is unavailable');
  return r.value as T;
};

const relayed: SessionArea = {
  get: (keys) => ask<Record<string, unknown>>({ op: 'get', keys }),
  set: (items) => ask<void>({ op: 'set', items }),
  remove: (keys) => ask<void>({ op: 'remove', keys }),
};

// Whether this context may open the browser's session area: Chrome gives
// content scripts the object but refuses its calls while it is closed to
// them, as Wera keeps it (#309); Firefox leaves it out (#266).
let ownWorks: boolean | null = null;

const own = () => (globalThis as { chrome?: { storage?: { session?: SessionArea } } }).chrome?.storage?.session;

async function viaOwnOrRelay<T>(op: (a: SessionArea) => Promise<T>): Promise<T> {
  const area = own();
  if (area?.get && ownWorks !== false) {
    try {
      const out = await op(area);
      ownWorks = true;
      return out;
    } catch (e) {
      if (ownWorks === true || !/not allowed|access/i.test(e instanceof Error ? e.message : String(e))) throw e;
      ownWorks = false;
    }
  }
  return op(relayed);
}

const either: SessionArea = {
  get: (keys) => viaOwnOrRelay((a) => a.get(keys)),
  set: (items) => viaOwnOrRelay((a) => a.set(items)),
  remove: (keys) => viaOwnOrRelay((a) => a.remove(keys)),
};

/** The session area: the browser's own where this context may open it, else the background's. */
export function session(): SessionArea {
  return own()?.get ? either : relayed;
}

// Keys content scripts never read or write: where a signed-out sign-in may come from.
const BACKGROUND_ONLY = new Set(['wera.pendingServer', 'wera.submitNames']);

/** Only Wera's own keys pass through the background, and not the background's own. */
const mine = (k: string) => k.startsWith('wera.') && !BACKGROUND_ONLY.has(k);

/** The background's side of the relay (for Firefox's content scripts). */
export async function handleSession(msg: SessionRequest): Promise<{ ok: boolean; value?: unknown; error?: string }> {
  const area = chrome.storage.session;
  try {
    if (msg.op === 'get') {
      const keys = (Array.isArray(msg.keys) ? msg.keys : [msg.keys]).filter(mine);
      return { ok: true, value: keys.length ? await area.get(keys) : {} };
    }
    if (msg.op === 'set') {
      const items = Object.fromEntries(Object.entries(msg.items ?? {}).filter(([k]) => mine(k)));
      await area.set(items);
      return { ok: true };
    }
    await area.remove((Array.isArray(msg.keys) ? msg.keys : [msg.keys]).filter(mine));
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

export const isSessionRequest = (m: unknown): m is SessionRequest => !!m && typeof m === 'object' && (m as { type?: unknown }).type === 'wera:session';
