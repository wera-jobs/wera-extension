// Fields the person told Wera never to fill on a site (#271): by what the
// field asks (its purpose), or by its label when Wera can't tell. Kept in
// this browser only.
const KEY = 'wera.neverFill';
type Store = Record<string, string[]>;

const norm = (s: string) => s.toLowerCase().replace(/[*:]/g, '').replace(/\s+/g, ' ').trim().slice(0, 120);

/** The key a field is remembered by. */
export function neverKey(r: { purpose?: string | null; label: string }): string {
  return r.purpose ? `p:${r.purpose}` : `l:${norm(r.label)}`;
}

export async function neverFill(site: string): Promise<Set<string>> {
  const got: Record<string, unknown> = await chrome.storage.local.get(KEY).catch(() => ({}));
  return new Set(((got[KEY] as Store | undefined) ?? {})[site] ?? []);
}

export async function setNeverFill(site: string, key: string, never: boolean): Promise<Set<string>> {
  const got = await chrome.storage.local.get(KEY);
  const all = { ...(got[KEY] as Store | undefined) };
  const keys = new Set(all[site] ?? []);
  if (never) keys.add(key);
  else keys.delete(key);
  if (keys.size) all[site] = [...keys].slice(-200);
  else delete all[site];
  await chrome.storage.local.set({ [KEY]: all });
  return keys;
}
