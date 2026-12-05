import { describe, expect, it, vi } from 'vitest';
import { QUEUE_KEY, type QueueItem } from '../shared/queue';
import { queueBrowserRestarted } from './queue';

function setup(items: QueueItem[]) {
  const local: Record<string, unknown> = { [QUEUE_KEY]: items };
  vi.stubGlobal('chrome', {
    storage: {
      local: {
        get: vi.fn(async (k: string) => (k in local ? { [k]: local[k] } : {})),
        set: vi.fn(async (o: Record<string, unknown>) => void Object.assign(local, o)),
      },
    },
  });
  return local;
}

const item = (id: string, status: QueueItem['status'], tabId?: number): QueueItem => ({ id, url: `https://jobs.example/${id}`, title: 'SRE', company: 'Acme', status, at: 1, ...(tabId != null ? { tabId } : {}) });

describe('the queue after a browser restart (#310)', () => {
  it('forgets every tab and fails what was filling, so a new tab with an old id is no one', async () => {
    const local = setup([item('a', 'filling', 12), item('b', 'needs', 13), item('c', 'waiting'), item('d', 'submitted', 14)]);
    await queueBrowserRestarted();
    const after = local[QUEUE_KEY] as QueueItem[];
    expect(after.map((i) => [i.id, i.status, i.tabId])).toEqual([['a', 'failed', undefined], ['b', 'needs', undefined], ['c', 'waiting', undefined], ['d', 'submitted', undefined]]);
    expect(after.every((i) => !('tabId' in i))).toBe(true);
  });

  it('writes nothing when no tab is remembered', async () => {
    setup([item('c', 'waiting')]);
    await queueBrowserRestarted();
    expect((chrome.storage.local.set as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(0);
  });
});
