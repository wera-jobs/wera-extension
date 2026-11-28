// chrome.storage.session, wherever Wera runs. Chrome lets content scripts
// use it (the background opens it to them); Firefox does not (#266), so
// there the page's panel asks the background, which keeps it.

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

/** The session area: the browser's own where this context has it, else the background's. */
export function session(): SessionArea {
  const own = (globalThis as { chrome?: { storage?: { session?: SessionArea } } }).chrome?.storage?.session;
  return own?.get ? own : relayed;
}

/** Only Wera's own keys pass through the background. */
const mine = (k: string) => k.startsWith('wera.');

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
