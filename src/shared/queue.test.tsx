// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addToQueue, handleQueueOp, mutate, passQueueTab, pumpQueue, queueSubmitted, queueTabClosed } from '../background/queue';
import { QueueCard } from '../panel/QueueCard';
import { loadQueue, queuePlan, QUEUE_FILL_MS, type QueueItem } from './queue';

let local: Record<string, unknown>;
let session: Record<string, unknown>;
let nextTab: number;
const sent: unknown[] = [];
const area = (data: () => Record<string, unknown>) => ({
  // A little latency, so overlapping read-modify-writes would interleave if nothing serialized them.
  get: async (k: string | string[]) => {
    await new Promise((r) => setTimeout(r, 1));
    return Object.fromEntries((Array.isArray(k) ? k : [k]).filter((x) => x in data()).map((x) => [x, structuredClone(data()[x])]));
  },
  set: async (o: Record<string, unknown>) => {
    await new Promise((r) => setTimeout(r, 1));
    Object.assign(data(), structuredClone(o));
  },
});

beforeEach(() => {
  local = {};
  session = {};
  nextTab = 100;
  sent.length = 0;
  vi.stubGlobal('chrome', {
    storage: { local: area(() => local), session: area(() => session), onChanged: { addListener: () => {}, removeListener: () => {} } },
    tabs: { create: vi.fn(async () => ({ id: nextTab++ })) },
    alarms: { create: vi.fn(), clear: vi.fn(async () => true), onAlarm: { addListener: () => {} } },
    runtime: { sendMessage: vi.fn(async (m: { type: string }) => {
      sent.push(m);
      return m.type === 'wera:queue' ? handleQueueOp(m as never, 7) : undefined;
    }) },
  });
});

const item = (n: number, patch: Partial<QueueItem> = {}): QueueItem => ({ id: `q${n}`, url: `https://jobs.example/${n}`, title: `Role ${n}`, company: 'Acme', status: 'waiting', at: 0, ...patch });

describe('application queue (#150)', () => {
  it('opens two at a time, and gives up on a fill that never reported back', () => {
    const now = 10 * QUEUE_FILL_MS;
    expect(queuePlan([item(1), item(2), item(3)], now).open.map((i) => i.id)).toEqual(['q1', 'q2']);
    expect(queuePlan([item(1, { status: 'filling', at: now }), item(2), item(3)], now).open.map((i) => i.id)).toEqual(['q2']);
    const plan = queuePlan([item(1, { status: 'filling', at: 0 }), item(2, { status: 'filling', at: now }), item(3)], now);
    expect(plan.stale.map((i) => i.id)).toEqual(['q1']);
    expect(plan.open.map((i) => i.id)).toEqual(['q3']);
  });

  it('adds a job once, opens it in a background tab marked to fill, and sets a timer for a silent fill', async () => {
    expect(await addToQueue({ url: 'https://jobs.example/1', title: 'Data Analyst', company: 'Globex' })).toBe(true);
    expect(await addToQueue({ url: 'https://jobs.example/1', title: 'Data Analyst', company: 'Globex' })).toBe(true);
    await pumpQueue();
    expect(chrome.tabs.create).toHaveBeenCalledTimes(1);
    expect(chrome.tabs.create).toHaveBeenCalledWith({ url: 'https://jobs.example/1', active: false });
    expect(await loadQueue()).toMatchObject([{ status: 'filling', tabId: 100 }]);
    expect(Object.keys(session).filter((k) => k.startsWith('wera.applying'))).toEqual(['wera.applying.100']);
    expect(chrome.alarms.create).toHaveBeenCalledWith('wera-queue', expect.objectContaining({ when: expect.any(Number) }));
  });

  it('follows the application into the tab Apply opened, hears how it came out, and marks it submitted (#264)', async () => {
    local['wera.queue'] = [item(1, { status: 'filling', tabId: 5, at: Date.now() })];
    await passQueueTab(5, 6);
    expect(await handleQueueOp({ op: 'report', status: 'needs', filled: 14, needs: 2 }, 6)).toBe(true);
    expect((await loadQueue())[0]).toMatchObject({ tabId: 6, status: 'needs', filled: 14, needs: 2 });
    await queueSubmitted(6);
    expect((await loadQueue())[0]).toMatchObject({ status: 'submitted' });
    await queueTabClosed(6);
    expect((await loadQueue())[0]).toMatchObject({ status: 'submitted', tabId: undefined });
  });

  it('a page reports only on its own tab, and asks whether it is queued (#263)', async () => {
    local['wera.queue'] = [item(1, { status: 'filling', tabId: 5, at: Date.now() })];
    expect(await handleQueueOp({ op: 'mine' }, 5)).toBe(true);
    expect(await handleQueueOp({ op: 'mine' }, 9)).toBe(false);
    await handleQueueOp({ op: 'report', status: 'ready' }, 9);
    expect((await loadQueue())[0]).toMatchObject({ status: 'filling' });
  });

  it('changes at once never overwrite each other or open a job twice (#270)', async () => {
    local['wera.queue'] = [item(1), item(2), item(3, { status: 'ready', tabId: 50 })];
    await Promise.all([
      pumpQueue(), pumpQueue(),
      handleQueueOp({ op: 'report', status: 'needs', filled: 3, needs: 1 }, 50),
      handleQueueOp({ op: 'remove', id: 'q3' }, null),
      addToQueue({ url: 'https://jobs.example/4', title: 'Role 4', company: 'Acme' }),
      mutate((items) => items),
    ]);
    await pumpQueue();
    const q = await loadQueue();
    expect(q).toHaveLength(3);
    expect(q.map((i) => i.id)).toEqual(expect.arrayContaining(['q1', 'q2']));
    expect(q.find((i) => i.url === 'https://jobs.example/4')).toBeTruthy();
    expect(q.find((i) => i.id === 'q3')).toBeUndefined();
    // Two at a time, and no job opened twice.
    const urls = (chrome.tabs.create as ReturnType<typeof vi.fn>).mock.calls.map((c) => (c[0] as { url: string }).url);
    expect(new Set(urls).size).toBe(urls.length);
    expect(q.filter((i) => i.status === 'filling')).toHaveLength(2);
  });

  it('the panel lists the queue; Review brings the tab forward; Remove asks the background; Wera never submits', async () => {
    local['wera.queue'] = [
      item(1, { status: 'ready', tabId: 11, filled: 18 }),
      item(2, { status: 'needs', tabId: 12, needs: 3 }),
      item(3, { status: 'submitted' }),
    ];
    render(<QueueCard tabId={null} />);
    expect(await screen.findByText('Ready to review: 18 filled')).toBeTruthy();
    expect(screen.getByText('Needs you: 3 to check')).toBeTruthy();
    expect(screen.getByText('1 submitted')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /submit/i })).toBeNull();
    await userEvent.click(screen.getAllByRole('button', { name: 'Review' })[0]!);
    expect(sent).toContainEqual({ type: 'wera:queue-focus', tabId: 11 });
    await userEvent.click(screen.getByRole('button', { name: 'Remove Role 2 from the queue' }));
    expect(sent).toContainEqual({ type: 'wera:queue', op: 'remove', id: 'q2' });
  });
});
