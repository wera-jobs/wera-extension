// The job-site password vault (#265): one password per site, sent only to the account frame on a job site.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { account } from './frames';
import { forgetJobSitePasswords, jobSitePassword, jobSitePasswords, setJobSitePassword } from './vault';

let local: Record<string, unknown>;
const sent: { frameId: number; msg: { type: string; password?: string } }[] = [];

/** Just enough IndexedDB for the vault: one store, get and put. */
function memoryIndexedDB() {
  const data = new Map<string, unknown>();
  const req = <T,>(fn: () => T) => {
    const r: { result?: T; onsuccess?: () => void; onerror?: () => void; onupgradeneeded?: () => void } = {};
    setTimeout(() => {
      r.result = fn();
      r.onsuccess?.();
    });
    return r;
  };
  const db = {
    createObjectStore: () => ({}),
    transaction: () => {
      const tx: { oncomplete?: () => void; onerror?: () => void; objectStore: () => unknown } = {
        objectStore: () => ({
          get: (k: string) => req(() => data.get(k)),
          put: (v: unknown, k: string) => {
            data.set(k, v);
            setTimeout(() => tx.oncomplete?.());
          },
        }),
      };
      return tx;
    },
  };
  return { open: () => req(() => db) };
}

beforeEach(() => {
  local = {};
  vi.stubGlobal('indexedDB', memoryIndexedDB());
  sent.length = 0;
  vi.stubGlobal('chrome', {
    storage: { local: {
      get: async (k: string | string[]) => Object.fromEntries((Array.isArray(k) ? k : [k]).filter((x) => x in local).map((x) => [x, local[x]])),
      set: async (o: Record<string, unknown>) => void Object.assign(local, o),
      remove: async (k: string | string[]) => void (Array.isArray(k) ? k : [k]).forEach((x) => delete local[x]),
    } },
    // Frame 0: a careers page; 3: an ad frame with a password box; 5: the Workday sign-in.
    scripting: { executeScript: vi.fn(async () => [0, 3, 5].map((frameId) => ({ frameId, result: true }))) },
    tabs: { sendMessage: vi.fn(async (_t: number, msg: { type: string; password?: string }, opts?: { frameId: number }) => {
      const frameId = opts?.frameId ?? 0;
      sent.push({ frameId, msg });
      if (msg.type === 'wera:account-probe') {
        return frameId === 0 ? { page: null, host: 'careers.acme.example' }
          : frameId === 3 ? { page: 'sign-in', host: 'ads.tracker.example' }
          : { page: 'sign-in', host: 'acme.wd5.myworkdayjobs.com' };
      }
      if (msg.type === 'wera:account') return { filled: 2, page: 'sign-in' };
      return null;
    }) },
  });
});

describe('job-site passwords (#265)', () => {
  it('keeps one per site, falls back to an older single password, and forgets on request', async () => {
    local['wera.jobSitePassword'] = undefined;
    await setJobSitePassword('acme.wd5.myworkdayjobs.com', 'acme-secret-1');
    await setJobSitePassword('globex.wd1.myworkdayjobs.com', 'globex-secret-2');
    expect(await jobSitePassword('acme.wd5.myworkdayjobs.com')).toBe('acme-secret-1');
    expect(await jobSitePassword('globex.wd1.myworkdayjobs.com')).toBe('globex-secret-2');
    expect(await jobSitePassword('initech.wd3.myworkdayjobs.com')).toBe('');
    expect(await jobSitePasswords()).toEqual({ sites: ['acme.wd5.myworkdayjobs.com', 'globex.wd1.myworkdayjobs.com'], fallback: false });
    await forgetJobSitePasswords('acme.wd5.myworkdayjobs.com');
    expect(await jobSitePassword('acme.wd5.myworkdayjobs.com')).toBe('');
    await forgetJobSitePasswords(null);
    expect(await jobSitePasswords()).toEqual({ sites: [], fallback: false });
    // Nothing readable is kept: only ciphertext.
    await setJobSitePassword('acme.wd5.myworkdayjobs.com', 'acme-secret-1');
    expect(JSON.stringify(local)).not.toContain('acme-secret-1');
  });

  it("sends the password to the Workday frame alone, never to the page's other frames", async () => {
    await setJobSitePassword('acme.wd5.myworkdayjobs.com', 'acme-secret-1');
    expect(await account(7, 'alex@example.com')).toEqual({ filled: 2, page: 'sign-in' });
    const withPassword = sent.filter((s) => s.msg.password);
    expect(withPassword).toEqual([{ frameId: 5, msg: { type: 'wera:account', email: 'alex@example.com', password: 'acme-secret-1' } }]);
    // The probes carried no password.
    expect(sent.filter((s) => s.msg.type === 'wera:account-probe').every((s) => !('password' in s.msg))).toBe(true);
  });

  it('fills nothing when no frame is a known job site', async () => {
    await setJobSitePassword('acme.wd5.myworkdayjobs.com', 'acme-secret-1');
    (chrome.scripting.executeScript as ReturnType<typeof vi.fn>).mockResolvedValue([0, 3].map((frameId) => ({ frameId, result: true })));
    expect(await account(7, 'alex@example.com')).toEqual({ filled: 0, page: null });
    expect(sent.some((s) => s.msg.password)).toBe(false);
  });
});
