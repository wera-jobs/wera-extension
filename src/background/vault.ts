// Passwords for the accounts job sites ask for (Workday wants one per
// company). They never leave this browser and are never sent to Wera:
// kept in chrome.storage.local encrypted with AES-GCM, under a key the
// browser made and will not export, kept in the extension's own IndexedDB.
// One per site (#265), so a breach at one employer's site gives away no
// other; an older single password still serves sites without their own.

const DB = 'wera-vault';
const STORE = 'keys';
const KEY_ID = 'job-site';
const VAULT = 'wera.jobSitePasswords';
/** The single password older versions kept. */
const OLD_BLOB = 'wera.jobSitePassword';

type Blob = { iv: string; data: string };
interface Vault { fallback?: Blob; sites: Record<string, Blob> }

let dbOpen: Promise<IDBDatabase> | null = null;

/** One connection for the worker's life (#265: they were opened per call and never closed). */
function openDb(): Promise<IDBDatabase> {
  dbOpen ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => {
      const db = req.result;
      db.onclose = () => (dbOpen = null);
      db.onversionchange = () => {
        db.close();
        dbOpen = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      dbOpen = null;
      reject(req.error ?? new Error('could not open the vault'));
    };
  });
  return dbOpen;
}

async function key(create: boolean): Promise<CryptoKey | null> {
  const db = await openDb();
  const got = await new Promise<CryptoKey | undefined>((resolve, reject) => {
    const r = db.transaction(STORE).objectStore(STORE).get(KEY_ID);
    r.onsuccess = () => resolve(r.result as CryptoKey | undefined);
    r.onerror = () => reject(r.error ?? new Error('could not read the vault'));
  });
  if (got || !create) return got ?? null;
  const k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(k, KEY_ID);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('could not write the vault'));
  });
  return k;
}

const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function load(): Promise<Vault> {
  const got = await chrome.storage.local.get([VAULT, OLD_BLOB]);
  const v = (got[VAULT] as Vault | undefined) ?? { sites: {} };
  const old = got[OLD_BLOB] as Blob | undefined;
  if (old && !v.fallback) v.fallback = old;
  return { fallback: v.fallback, sites: { ...v.sites } };
}

async function save(v: Vault): Promise<void> {
  await chrome.storage.local.set({ [VAULT]: v });
  await chrome.storage.local.remove(OLD_BLOB);
}

async function seal(password: string): Promise<Blob> {
  const k = (await key(true))!;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(password)));
  return { iv: b64(iv), data: b64(data) };
}

async function open(blob: Blob | undefined): Promise<string> {
  if (!blob) return '';
  const k = await key(false);
  if (!k) return '';
  try {
    return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(blob.iv) }, k, unb64(blob.data)));
  } catch {
    return '';
  }
}

/** The site a password is for: the host (each Workday company has its own). */
export const siteOf = (host: string) => host.toLowerCase().replace(/^www\./, '');

/** Keeps a site's password (or forgets it, for ''). */
export async function setJobSitePassword(host: string, password: string): Promise<void> {
  const v = await load();
  const site = siteOf(host);
  if (password) v.sites[site] = await seal(password);
  else delete v.sites[site];
  await save(v);
}

/** The site's password, else the older single one, or '' when there is none. */
export async function jobSitePassword(host: string): Promise<string> {
  const v = await load();
  return open(v.sites[siteOf(host)] ?? v.fallback);
}

/** Which sites have their own password, and whether an older single one is kept. */
export async function jobSitePasswords(): Promise<{ sites: string[]; fallback: boolean }> {
  const v = await load();
  return { sites: Object.keys(v.sites).sort(), fallback: !!v.fallback };
}

/** Forgets one site's password, the older single one ('*'), or all (null). */
export async function forgetJobSitePasswords(site: string | null): Promise<void> {
  if (site == null) {
    await chrome.storage.local.remove([VAULT, OLD_BLOB]);
    return;
  }
  const v = await load();
  if (site === '*') v.fallback = undefined;
  else delete v.sites[siteOf(site)];
  await save(v);
}

/** A strong password job sites accept: 16 characters with upper and lower case, a digit and a symbol. */
export function strongPassword(): string {
  const sets = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnopqrstuvwxyz', '23456789', '!@#$%&*?'];
  const all = sets.join('');
  const pick = (s: string) => s[crypto.getRandomValues(new Uint32Array(1))[0]! % s.length]!;
  const chars = [...sets.map(pick), ...Array.from({ length: 12 }, () => pick(all))];
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.getRandomValues(new Uint32Array(1))[0]! % (i + 1);
    [chars[i], chars[j]] = [chars[j]!, chars[i]!];
  }
  return chars.join('');
}
