import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { markApplying, saveFlow, loadFlow } from './flow';
import { notePage, rememberTabJob, tabJob, tabPage } from './storage';
import { forgetTab } from './tabStore';

// Storage that takes a moment, as the browser's does: the gap two tabs used to race in.
const kept: Record<string, unknown> = {};
const tick = () => new Promise((r) => setTimeout(r, 1));

beforeEach(() => {
  for (const k of Object.keys(kept)) delete kept[k];
  vi.stubGlobal('chrome', { storage: { session: {
    get: async (k: string | string[]) => (await tick(), Object.fromEntries([k].flat().filter((x) => x in kept).map((x) => [x, kept[x]]))),
    set: async (o: Record<string, unknown>) => (await tick(), void Object.assign(kept, o)),
    remove: async (k: string | string[]) => (await tick(), [k].flat().forEach((x) => delete kept[x])),
  } } });
});
afterEach(() => vi.unstubAllGlobals());

describe('what Wera keeps per tab (#448)', () => {
  it('two tabs working at once both keep theirs, and a closed tab leaves nothing', async () => {
    const flow = { runId: 1, host: 'jobs.example', jobId: 9, pages: 1, continuing: false, at: 0 };
    await Promise.all([1, 2].flatMap((t) => [notePage(t, { formAt: t }), rememberTabJob(t, 'https://jobs.example', t), saveFlow(t, flow), markApplying(t)]));
    for (const t of [1, 2]) {
      expect(await tabPage(t)).toMatchObject({ formAt: t });
      expect(await tabJob(t, 'https://jobs.example')).toBe(t);
      expect(await loadFlow(t, 'jobs.example')).toMatchObject({ runId: 1 });
    }
    await forgetTab(1);
    expect(Object.keys(kept).filter((k) => k.endsWith('.1'))).toEqual([]);
    expect(await tabPage(2)).toMatchObject({ formAt: 2 });
  });

  it("notes from one tab's frames at the same moment all stay", async () => {
    await Promise.all([notePage(3, { formAt: 5 }), notePage(3, { sentAt: 6 })]);
    expect(await tabPage(3)).toMatchObject({ formAt: 5, sentAt: 6 });
  });
});
