import { JSDOM } from 'jsdom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { linkedInBrowsing, watchLinkedInCard } from './linkedinCard';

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

// The card lives in its host's shadow root.
const card = (doc: Document) => doc.querySelector<HTMLElement>('[data-wera-li-card]')?.shadowRoot ?? null;
const buttons = (doc: Document) => [...(card(doc)?.querySelectorAll('button') ?? [])];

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
      const b = buttons(doc).find((x) => x.textContent === 'Save to Wera');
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
      const b = buttons(doc).find((x) => x.textContent === 'Save to Wera');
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

  it('keeps LinkedIn\'s styles out with a shadow root', async () => {
    vi.stubGlobal('chrome', { runtime: { id: 'x', sendMessage: vi.fn(async () => []) } });
    const doc = linkedInPage();
    const stop = watchLinkedInCard(doc);
    await vi.waitFor(() => expect(card(doc)).not.toBeNull());
    expect(doc.querySelector('[data-wera-li-card]')!.children).toHaveLength(0);
    expect(card(doc)!.querySelector('style')?.textContent).toContain(':host');
    stop();
  });

  it('opens a skills list read from the posting, once per job (#301)', async () => {
    const sendMessage = vi.fn(async (m: { type: string }) => (m.type === 'wera:job-skills' ? { matched: ['Go', 'Postgres'], missing: ['Kafka'], percent: 67 } : []));
    vi.stubGlobal('chrome', { runtime: { id: 'x', sendMessage } });
    const doc = linkedInPage();
    const stop = watchLinkedInCard(doc);
    const toggle = await vi.waitFor(() => {
      const b = buttons(doc).find((x) => x.textContent?.startsWith('Skills'));
      expect(b).toBeTruthy();
      return b!;
    });
    expect(card(doc)!.querySelector<HTMLElement>('.skills')!.hidden).toBe(true);
    toggle.click();
    await vi.waitFor(() => expect(card(doc)!.querySelector('.skills')!.textContent).toContain('Your resume lacks (1)'));
    expect(card(doc)!.querySelector('.skills')!.textContent).toContain('Postgres');
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(sendMessage).toHaveBeenCalledWith(expect.objectContaining({ type: 'wera:job-skills', title: 'Backend Engineer', description: expect.stringContaining('Postgres') }));
    toggle.click();
    toggle.click();
    await vi.waitFor(() => expect(card(doc)!.querySelector('.skills')!.textContent).toContain('Kafka'));
    expect(sendMessage.mock.calls.filter(([m]) => (m).type === 'wera:job-skills')).toHaveLength(1);
    stop();
  });

  it('says how to see skills when there is no resume', async () => {
    vi.stubGlobal('chrome', { runtime: { id: 'x', sendMessage: vi.fn(async () => null) } });
    const doc = linkedInPage('SRE', 'Nowhere Inc');
    const stop = watchLinkedInCard(doc);
    const toggle = await vi.waitFor(() => {
      const b = buttons(doc).find((x) => x.textContent?.startsWith('Skills'));
      expect(b).toBeTruthy();
      return b!;
    });
    toggle.click();
    await vi.waitFor(() => expect(card(doc)!.querySelector('.skills')!.textContent).toContain('Add a resume'));
    stop();
  });

  it('Tailor resume opens the panel on the job', async () => {
    const sendMessage = vi.fn(async () => []);
    vi.stubGlobal('chrome', { runtime: { id: 'x', sendMessage } });
    const doc = linkedInPage();
    const stop = watchLinkedInCard(doc);
    const tailor = await vi.waitFor(() => {
      const b = buttons(doc).find((x) => x.textContent === 'Tailor resume');
      expect(b).toBeTruthy();
      return b!;
    });
    tailor.click();
    expect(sendMessage).toHaveBeenCalledWith({ type: 'wera:panel-ensure', open: true, action: 'tailor' });
    stop();
  });
});

describe('linkedInBrowsing', () => {
  it('is LinkedIn job searches, collections and postings only', () => {
    expect(linkedInBrowsing('https://www.linkedin.com/jobs/view/4242/')).toBe(true);
    expect(linkedInBrowsing('https://www.linkedin.com/jobs/search/?keywords=sre')).toBe(true);
    expect(linkedInBrowsing('https://www.linkedin.com/jobs/collections/recommended/')).toBe(true);
    expect(linkedInBrowsing('https://www.linkedin.com/feed/')).toBe(false);
    expect(linkedInBrowsing('https://jobs.lever.co/acme/1')).toBe(false);
    expect(linkedInBrowsing('not a url')).toBe(false);
  });
});
