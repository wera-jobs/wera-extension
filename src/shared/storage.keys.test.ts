import { afterEach, describe, expect, it, vi } from 'vitest';
import { type KeyStore, setKeyStore } from './keyStore';
import { loadServer, loadSession, saveSession } from './storage';

/** chrome.storage.local, and a key store standing in for the background's IndexedDB. */
function setup(local: Record<string, unknown> = {}) {
  vi.stubGlobal('chrome', {
    storage: {
      local: {
        get: vi.fn(async (k: string) => (k in local ? { [k]: local[k] } : {})),
        set: vi.fn(async (o: Record<string, unknown>) => void Object.assign(local, o)),
        remove: vi.fn(async (k: string) => void delete local[k]),
      },
    },
  });
  let token: string | null = null;
  const keys: KeyStore = { get: async () => token, set: async (t) => void (token = t) };
  setKeyStore(keys);
  return { local, key: () => token };
}

const user = { id: 1, email: 'a@example.com', name: 'A', is_admin: false };

describe('the API key, out of reach of content scripts (#309)', () => {
  afterEach(() => setKeyStore(null));

  it('keeps the key in the key store and only the server and user in shared storage', async () => {
    const { local, key } = setup();
    await saveSession({ server: 'https://w.example', token: 'wera_ext_secret', user });
    expect(local['wera.session']).toEqual({ server: 'https://w.example', user });
    expect(key()).toBe('wera_ext_secret');
    expect(await loadSession()).toEqual({ server: 'https://w.example', token: 'wera_ext_secret', user });
    expect(await loadServer()).toBe('https://w.example');
  });

  it("moves an older sign-in's key out of shared storage", async () => {
    const { local, key } = setup({ 'wera.session': { server: 'https://w.example', token: 'wera_ext_old', user } });
    expect(await loadSession()).toMatchObject({ token: 'wera_ext_old' });
    expect(local['wera.session']).toEqual({ server: 'https://w.example', user });
    expect(key()).toBe('wera_ext_old');
  });

  it('forgets both on sign-out, and is signed out without a key', async () => {
    const { local, key } = setup();
    await saveSession({ server: 'https://w.example', token: 't', user });
    await saveSession(null);
    expect(local['wera.session']).toBeUndefined();
    expect(key()).toBeNull();
    local['wera.session'] = { server: 'https://w.example', user };
    expect(await loadSession()).toBeNull();
  });
});
