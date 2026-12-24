// Firefox content scripts have no chrome.storage.session (#266): Wera asks the background instead.
import { JSDOM } from 'jsdom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { markApplying, takeApplying } from './flow';
import { handleSession, isSessionRequest } from './session';
import { siteKey } from './settings';

afterEach(() => vi.unstubAllGlobals());

describe('session storage on Firefox (#266)', () => {
  it('Apply with Wera works with no session area in the page: the background keeps it', async () => {
    const kept: Record<string, unknown> = {};
    const background = { get: async (k: string[]) => Object.fromEntries(k.filter((x) => x in kept).map((x) => [x, kept[x]])), set: async (o: Record<string, unknown>) => void Object.assign(kept, o), remove: async (k: string[]) => k.forEach((x) => delete kept[x]) };
    vi.stubGlobal('chrome', {
      storage: { local: {} },
      runtime: { sendMessage: async (m: unknown) => {
        if (!isSessionRequest(m)) return undefined;
        vi.stubGlobal('chrome', { storage: { session: background } });
        const r = await handleSession(m);
        vi.stubGlobal('chrome', page);
        return r;
      } },
    });
    const page = chrome;
    await markApplying(7);
    expect(Object.keys(kept)).toEqual(['wera.applying.7']);
    expect(await takeApplying(7)).toBe(true);
    expect(await takeApplying(7)).toBe(false);
  });

  it("only Wera's own keys pass through the background", async () => {
    const set = vi.fn(async () => {});
    vi.stubGlobal('chrome', { storage: { session: { set } } });
    await handleSession({ type: 'wera:session', op: 'set', items: { 'wera.applying': {}, other: 1 } });
    expect(set).toHaveBeenCalledWith({ 'wera.applying': {} });
  });

  it("keeps the background's own keys from content scripts (#309)", async () => {
    const set = vi.fn(async () => {});
    const get = vi.fn(async (keys: string[]) => Object.fromEntries(keys.map((k) => [k, 1])));
    vi.stubGlobal('chrome', { storage: { session: { set, get } } });
    await handleSession({ type: 'wera:session', op: 'set', items: { 'wera.pendingServer': { server: 'https://evil.example', at: 1 }, 'wera.submitNames.4': {} } });
    expect(set).toHaveBeenCalledWith({});
    const got = await handleSession({ type: 'wera:session', op: 'get', keys: ['wera.pendingServer', 'wera.submitNames.4', 'wera.applying'] });
    expect(got.value).toEqual({ 'wera.applying': 1 });
  });

  it('a frame without ancestorOrigins takes its site from the page that holds it', () => {
    const outer = new JSDOM('<iframe></iframe>', { url: 'https://careers.acme.example/jobs/1' }).window;
    const frame = outer.document.querySelector('iframe')!.contentWindow!;
    const doc = { location: { ancestorOrigins: undefined, origin: 'https://boards.greenhouse.io', hostname: 'boards.greenhouse.io' }, defaultView: frame, referrer: 'https://careers.acme.example/jobs/1' } as unknown as Document;
    expect(siteKey(doc)).toBe('careers.acme.example');
  });
});
