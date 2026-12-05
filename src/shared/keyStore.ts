// The extension's API key, where only the extension's own pages and its
// background can read it (#309). chrome.storage.local is readable by
// content scripts, which run in every frame of every page; the extension
// origin's IndexedDB is not. Where IndexedDB is missing (unit tests), the
// key stays in local storage with the rest of the sign-in, as before.

export interface KeyStore {
  get(): Promise<string | null>;
  set(token: string | null): Promise<void>;
}

const DB = 'wera';
const STORE = 'secrets';
const TOKEN = 'token';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB is unavailable'));
  });
}

async function run<T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = work(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result as T);
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB failed'));
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB aborted'));
    });
  } finally {
    db.close();
  }
}

const idb: KeyStore = {
  get: async () => (await run<string | undefined>('readonly', (s) => s.get(TOKEN))) ?? null,
  set: async (token) => {
    await run('readwrite', (s) => (token ? s.put(token, TOKEN) : s.delete(TOKEN)));
  },
};

let store: KeyStore | null | undefined;

/** The key store, or null where there is none and the key lives in local storage. */
export function keyStore(): KeyStore | null {
  if (store === undefined) store = typeof indexedDB !== 'undefined' && /^(chrome|moz)-extension:$/.test(globalThis.location?.protocol ?? '') ? idb : null;
  return store;
}

/** For tests: a store of their own, or null for local storage. */
export function setKeyStore(s: KeyStore | null): void {
  store = s;
}
