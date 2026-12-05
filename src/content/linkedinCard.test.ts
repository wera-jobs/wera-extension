import { JSDOM } from 'jsdom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { watchLinkedInCard } from './linkedinCard';

// The LinkedIn job detail pane, enough for readLinkedInJob.
function linkedInPage(title = 'Backend Engineer', company = 'Acme') {
  const dom = new JSDOM(`<!doctype html><body>
    <div class="jobs-search__job-details--wrapper">
      <div class="job-details-jobs-unified-top-card__container--two-pane">
        <h1 class="job-details-jobs-unified-top-card__job-title">${title}</h1>
        <div class="job-details-jobs-unified-top-card__company-name">${company}</div>
      </div>
      <div id="job-details">Build Go services on Postgres.</div>
    </div></body>`, { url: 'https://www.linkedin.com/jobs/view/4242/' });
  return dom.window.document;
}

const card = (doc: Document) => doc.querySelector<HTMLElement>('[data-wera-li-card]');

describe('the LinkedIn inline card (#302)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows the score from the background's badge list", async () => {
    const sendMessage = vi.fn(async () => [{ key: 'k', score: 84, source: 'wera' }]);
    vi.stubGlobal('chrome', { runtime: { id: 'x', sendMessage } });
    const doc = linkedInPage();
    const stop = watchLinkedInCard(doc);
    await vi.waitFor(() => expect(card(doc)?.textContent).toContain('Wera 84% Match'));
    expect(sendMessage).toHaveBeenCalledWith(expect.objectContaining({ type: 'wera:job-badges' }));
    stop();
  });

  it('Save shows Saved and stays disabled when the background returns the saved job', async () => {
    const sendMessage = vi.fn(async (m: { type: string }) => (m.type === 'wera:job-board-save' ? { key: 'k', score: null, source: 'wera', status: 'saved' } : [{ key: 'k', score: null, source: 'keywords' }]));
    vi.stubGlobal('chrome', { runtime: { id: 'x', sendMessage } });
    const doc = linkedInPage();
    const stop = watchLinkedInCard(doc);
    const save = await vi.waitFor(() => {
      const b = [...doc.querySelectorAll('button')].find((x) => x.textContent === 'Save to Wera');
      expect(b).toBeTruthy();
      return b!;
    });
    save.click();
    await vi.waitFor(() => expect(save.textContent).toBe('Saved'));
    expect(save.disabled).toBe(true);
    stop();
  });

  it('Save offers itself again when the background could not save', async () => {
    const sendMessage = vi.fn(async (m: { type: string }) => (m.type === 'wera:job-board-save' ? null : []));
    vi.stubGlobal('chrome', { runtime: { id: 'x', sendMessage } });
    const doc = linkedInPage();
    const stop = watchLinkedInCard(doc);
    const save = await vi.waitFor(() => {
      const b = [...doc.querySelectorAll('button')].find((x) => x.textContent === 'Save to Wera');
      expect(b).toBeTruthy();
      return b!;
    });
    save.click();
    await vi.waitFor(() => expect(save.disabled).toBe(false));
    expect(save.textContent).toBe('Save to Wera');
    stop();
  });

  it('a malformed apply link does not break the card', async () => {
    vi.stubGlobal('chrome', { runtime: { id: 'x', sendMessage: vi.fn(async () => [{ key: 'k', score: 70, source: 'wera', applyUrl: 'not a url' }]) } });
    const doc = linkedInPage();
    const stop = watchLinkedInCard(doc);
    await vi.waitFor(() => expect(card(doc)?.textContent).toContain('Wera 70% Match'));
    expect(card(doc)?.querySelector('a')).toBeNull();
    stop();
  });

  it('ignores a late reply for the job shown before', async () => {
    let answer: (v: unknown) => void = () => {};
    const sendMessage = vi.fn(() => new Promise((r) => (answer = r)));
    vi.stubGlobal('chrome', { runtime: { id: 'x', sendMessage } });
    const doc = linkedInPage();
    const stop = watchLinkedInCard(doc);
    await vi.waitFor(() => expect(sendMessage).toHaveBeenCalledTimes(1));
    const first = answer;
    // The pane now shows another job.
    doc.querySelector('h1')!.textContent = 'Platform Engineer';
    await vi.waitFor(() => expect(sendMessage).toHaveBeenCalledTimes(2));
    answer([{ key: 'k2', score: 61, source: 'wera' }]);
    await vi.waitFor(() => expect(card(doc)?.textContent).toContain('Wera 61% Match'));
    first([{ key: 'k1', score: 99, source: 'wera' }]);
    await new Promise((r) => setTimeout(r, 20));
    expect(card(doc)?.textContent).toContain('Wera 61% Match');
    stop();
  });
});
