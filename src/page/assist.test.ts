import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { collectFields } from '../content/fields';
import { insertAtCursor, isOpenQuestion, lookedLately, quickInsertItems, rankItems, startAssist, wordsFor } from './assist';

const FORM = `<form>
  <label for="fn">First name</label><input id="fn">
  <label for="em">Email</label><input id="em" type="email">
  <label for="ph">Phone</label><input id="ph" type="tel">
  <label for="why">Tell us about a time you fixed something under pressure.</label><textarea id="why" maxlength="650"></textarea>
  <label for="cl">Cover letter</label><textarea id="cl"></textarea>
  <label for="nt">Notes</label><input id="nt">
</form>`;

describe('which boxes get the Wera button', () => {
  beforeEach(() => {
    document.body.innerHTML = FORM;
  });

  it('open questions and cover letter boxes, never names or emails', () => {
    const got = collectFields(document).filter(isOpenQuestion).map((f) => f.el.id);
    expect(got).toEqual(['why', 'cl']);
  });

  it('answers fit the box: its character limit, else a short answer for a one-line box', () => {
    const [why] = collectFields(document).filter((f) => f.el.id === 'why');
    expect(wordsFor(why!)).toBe(100);
  });
});

describe('the Wera button', () => {
  let stop: () => void;
  const calls: { method: string; args: unknown[] }[] = [];
  beforeEach(() => {
    calls.length = 0;
    document.body.innerHTML = FORM;
    window.__weraPage = { kind: 'form', title: 'SRE', company: 'Acme', draft: null, submitted: null, canApply: false, subscribe: () => () => {} };
    vi.stubGlobal('chrome', {
      runtime: {
        id: 'x', getURL: (p: string) => p,
        sendMessage: vi.fn(async (m: { type: string; method?: string; args?: unknown[] }) => {
          if (m.type === 'wera:job-context') return { jobId: 7, posting: null };
          if (m.type !== 'wera:api') return null;
          calls.push({ method: m.method!, args: m.args! });
          if (m.method === 'answers') return { ok: true, value: [] };
          const rework = m.args![4] as { instructions?: string } | undefined;
          return { ok: true, value: { answer: rework?.instructions ? 'One sentence about the outage.' : 'When the payments queue stalled, I traced it to a lock and shipped a fix in an hour.' } };
        }),
      },
      storage: {
        local: { get: vi.fn(async (k: string) => (k === 'wera.session' ? { 'wera.session': { server: 'https://wera.example' } } : { 'wera.settings': {} })) },
        onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
      },
    });
    stop = startAssist(document);
  });
  afterEach(() => {
    stop();
    delete window.__weraPage;
    vi.unstubAllGlobals();
  });

  const shadow = () => document.querySelector('wera-assist')?.shadowRoot ?? null;
  const button = (name: string) => [...(shadow()?.querySelectorAll<HTMLButtonElement>('button') ?? [])].find((b) => (b.getAttribute('aria-label') ?? b.textContent ?? '').includes(name));

  it('shows on an open question, drafts from the profile, reworks on request, and inserts', async () => {
    const why = document.querySelector<HTMLTextAreaElement>('#why')!;
    why.focus();
    await vi.waitFor(() => expect(button('Draft this answer with Wera')).toBeTruthy());
    button('Draft this answer with Wera')!.click();
    await vi.waitFor(() => expect(shadow()!.querySelector('.draft')!.textContent).toMatch(/payments queue/));
    expect(calls.find((c) => c.method === 'answer')!.args.slice(0, 3)).toEqual(['Tell us about a time you fixed something under pressure.', 7, 100]);

    const steer = shadow()!.querySelector<HTMLInputElement>('input')!;
    steer.value = 'one sentence';
    steer.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await vi.waitFor(() => expect(shadow()!.querySelector('.draft')!.textContent).toBe('One sentence about the outage.'));
    expect(calls.filter((c) => c.method === 'answer').at(-1)!.args[4]).toEqual({ draft: expect.stringMatching(/payments queue/), instructions: 'one sentence' });

    button('Insert')!.click();
    expect(why.value).toBe('One sentence about the outage.');
    expect(shadow()!.querySelector('.pop')).toBeNull();
  });

  it('puts an earlier answer to the same question first, and drafts only when asked', async () => {
    const saved = 'At Globex I traced a stalled payments queue to a lock and shipped the fix within the hour.';
    const send = chrome.runtime.sendMessage as unknown as { mockImplementation: (f: (m: { type: string; method?: string; args?: unknown[] }) => Promise<unknown>) => void };
    send.mockImplementation((m: { type: string; method?: string; args?: unknown[] }) => {
      if (m.type === 'wera:job-context') return Promise.resolve({ jobId: 7, posting: null });
      if (m.type !== 'wera:api') return Promise.resolve(null);
      calls.push({ method: m.method!, args: m.args! });
      if (m.method === 'answers') return Promise.resolve({ ok: true, value: [{ id: 1, question: 'Tell us about a time you fixed something under pressure.', answer: saved, company: '', at: Date.now() }] });
      return Promise.resolve({ ok: true, value: { answer: 'A fresh draft about the outage.' } });
    });
    document.querySelector<HTMLTextAreaElement>('#why')!.focus();
    await vi.waitFor(() => expect(button('Draft this answer with Wera')).toBeTruthy());
    button('Draft this answer with Wera')!.click();
    await vi.waitFor(() => expect(shadow()!.querySelector('.draft')!.textContent).toBe(saved));
    expect(calls.some((c) => c.method === 'answer')).toBe(false);
    button('Draft a new one')!.click();
    await vi.waitFor(() => expect(shadow()!.querySelector('.draft')!.textContent).toBe('A fresh draft about the outage.'));
  });

  it('still shows when the box was focused a moment before (as Autofill does)', async () => {
    const why = document.querySelector<HTMLTextAreaElement>('#why')!;
    const fn = document.querySelector<HTMLInputElement>('#fn')!;
    why.focus();
    fn.focus();
    await new Promise((r) => setTimeout(r, 300));
    expect(button('Draft this answer with Wera')).toBeUndefined();
    why.focus();
    await vi.waitFor(() => expect(button('Draft this answer with Wera')).toBeTruthy(), { timeout: 3000 });
  });

  it('never shows on a name box', async () => {
    document.querySelector<HTMLInputElement>('#fn')!.focus();
    await new Promise((r) => setTimeout(r, 50));
    expect(button('Draft this answer with Wera')).toBeUndefined();
  });

  it('stays off pages that are not applications', async () => {
    window.__weraPage!.kind = null;
    document.body.innerHTML = '<label for="c">Comment</label><textarea id="c"></textarea>';
    document.querySelector<HTMLTextAreaElement>('#c')!.focus();
    await new Promise((r) => setTimeout(r, 50));
    expect(button('Draft this answer with Wera')).toBeUndefined();
  });

  it('does not stamp data-wera-id on passive focus and refreshes job context on SPA URL change', async () => {
    let ctxCalls = 0;
    const send = chrome.runtime.sendMessage as unknown as ReturnType<typeof vi.fn<(m: { type: string; method?: string; args?: unknown[] }) => Promise<unknown>>>;
    send.mockImplementation(async (m) => {
      if (m.type === 'wera:job-context') {
        ctxCalls++;
        return { jobId: ctxCalls === 1 ? 7 : 8, posting: null };
      }
      if (m.type !== 'wera:api') return null;
      calls.push({ method: m.method!, args: m.args! });
      if (m.method === 'answers') return { ok: true, value: [] };
      return { ok: true, value: { answer: `Draft for job ${ctxCalls}` } };
    });
    const why = document.querySelector<HTMLTextAreaElement>('#why')!;
    why.focus();
    await vi.waitFor(() => expect(button('Draft this answer with Wera')).toBeTruthy());
    expect(why.hasAttribute('data-wera-id')).toBe(false);
    button('Draft this answer with Wera')!.click();
    await vi.waitFor(() => expect(shadow()!.querySelector('.draft')!.textContent).toBe('Draft for job 1'));

    history.pushState({}, '', '/jobs/job-b');
    button('Again')!.click();
    await vi.waitFor(() => expect(shadow()!.querySelector('.draft')!.textContent).toBe('Draft for job 2'));
    expect(ctxCalls).toBe(2);
  });

  it('offers one-click inline quick-fill on empty profile fields without drafting', async () => {
    const send = chrome.runtime.sendMessage as unknown as ReturnType<typeof vi.fn<(m: { type: string; method?: string; args?: unknown[] }) => Promise<unknown>>>;
    send.mockImplementation(async (m) => {
      if (m.type === 'wera:api' && m.method === 'applicant') {
        return {
          ok: true,
          value: {
            applicant: { first_name: 'Ada', last_name: 'Lovelace', email: 'ada@example.com', phone: '512-555-0142', linkedin: 'https://linkedin.com/in/ada' },
            saved: true,
            sources: {},
            experience: [],
            education: [],
            skills: [],
          },
        };
      }
      return null;
    });
    const email = document.querySelector<HTMLInputElement>('#em')!;
    email.focus();
    await vi.waitFor(() => expect(button('Fill from your Wera profile')).toBeTruthy());
    button('Fill from your Wera profile')!.click();
    await vi.waitFor(() => expect(shadow()!.querySelector('.qf-row.best')).toBeTruthy());
    const best = shadow()!.querySelector<HTMLButtonElement>('.qf-row.best')!;
    expect(best.textContent).toContain('ada@example.com');
    best.click();
    expect(email.value).toBe('ada@example.com');
    expect(shadow()!.querySelector('.pop')).toBeNull();
  });

  it('Alt+Shift+I in an open question opens the picker; arrows and Enter type at the cursor', async () => {
    const send = chrome.runtime.sendMessage as unknown as ReturnType<typeof vi.fn<(m: { type: string; method?: string; args?: unknown[] }) => Promise<unknown>>>;
    send.mockImplementation(async (m) => {
      if (m.type === 'wera:api' && m.method === 'applicant') {
        return { ok: true, value: { applicant: { first_name: 'Ada' }, saved: true, sources: {}, experience: [{ title: 'Data Analyst', company: 'Globex', current: true }], education: [], skills: ['Python'] } };
      }
      if (m.type === 'wera:api' && m.method === 'answers') return { ok: true, value: [] };
      return null;
    });
    const why = document.querySelector<HTMLTextAreaElement>('#why')!;
    why.focus();
    why.value = 'At ';
    why.setSelectionRange(3, 3);
    why.dispatchEvent(new KeyboardEvent('keydown', { key: 'I', code: 'KeyI', altKey: true, shiftKey: true, bubbles: true }));
    await vi.waitFor(() => expect(shadow()!.querySelector('.qf-row')).toBeTruthy());
    const filter = shadow()!.querySelector<HTMLInputElement>('[aria-label="Filter your details"]')!;
    filter.value = 'globex';
    filter.dispatchEvent(new Event('input'));
    filter.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    filter.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(why.value).toBe('At Globex');
  });

  it('/wera typed in a rich-text box opens the picker and goes away (#427)', async () => {
    const send = chrome.runtime.sendMessage as unknown as ReturnType<typeof vi.fn<(m: { type: string; method?: string; args?: unknown[] }) => Promise<unknown>>>;
    send.mockImplementation(async (m) => {
      if (m.type === 'wera:api' && m.method === 'applicant') return { ok: true, value: { applicant: { first_name: 'Ada' }, saved: true, sources: {}, experience: [], education: [], skills: [] } };
      if (m.type === 'wera:api' && m.method === 'answers') return { ok: true, value: [] };
      return null;
    });
    const box = document.createElement('div');
    box.setAttribute('contenteditable', 'true');
    box.setAttribute('aria-label', 'Why do you want to work here?');
    box.className = 'ql-editor';
    box.textContent = 'At /wera';
    document.querySelector('form')!.append(box);
    box.focus();
    const range = document.createRange();
    range.setStart(box.firstChild!, 8);
    range.collapse(true);
    document.getSelection()!.removeAllRanges();
    document.getSelection()!.addRange(range);
    box.dispatchEvent(new Event('input', { bubbles: true }));
    await vi.waitFor(() => expect(shadow()!.querySelector('.qf-row')).toBeTruthy());
    expect(box.textContent).toBe('At ');
  });

  it('leaves /wera untouched inside password fields (#283)', () => {
    document.body.innerHTML = '<form><label for="pw">Password</label><input id="pw" type="password"></form>';
    const pw = document.querySelector<HTMLInputElement>('#pw')!;
    pw.value = 'mysecret/wera';
    pw.dispatchEvent(new Event('input', { bubbles: true }));
    expect(pw.value).toBe('mysecret/wera');
  });
});

describe('quick insert from the keyboard (#276)', () => {
  it('offers past jobs, schools, skills and saved answers, found by any word', () => {
    const items = quickInsertItems({
      applicant: { first_name: 'Ada', email: 'ada@example.com' } as never,
      experience: [{ title: 'Data Analyst', company: 'Globex', start: '2022-01', current: true, description: 'Built the delay model.' }],
      education: [{ school: 'Example State University', degree: 'M.S.', major: 'Computer Science' }],
      skills: ['Python', 'SQL'],
    }, [{ question: 'Why do you want to work here?', answer: 'Because the work matters.' }]);
    expect(items.map((i) => i.label)).toEqual(expect.arrayContaining(['Job: Data Analyst, Globex', 'Dates: Data Analyst, Globex', 'School', 'Skills', 'Skill', 'Saved: Why do you want to work here?']));
    expect(items.find((i) => i.label === 'Dates: Data Analyst, Globex')?.value).toBe('2022-01 to present');
    expect(rankItems(items, 'globex work')[0]?.value).toBe('Built the delay model.');
    expect(rankItems(items, 'why')[0]?.value).toBe('Because the work matters.');
  });

  it('puts text at the cursor, replacing a selection', () => {
    document.body.innerHTML = '<textarea id="t">I led the X team.</textarea>';
    const t = document.querySelector<HTMLTextAreaElement>('#t')!;
    t.setSelectionRange(10, 11);
    insertAtCursor(t, 'data');
    expect(t.value).toBe('I led the data team.');
  });

});

describe('looking at a focused box', () => {
  it('reads a box once however often the page focuses it', () => {
    let t = 0;
    const looked = lookedLately(1500, () => t);
    const box = document.createElement('input');
    expect(looked(box)).toBe(false);
    for (let i = 0; i < 300; i++) {
      t += 5;
      if (t < 1500) expect(looked(box)).toBe(true);
    }
  });

  it('reads it again later, and another box at once', () => {
    let t = 0;
    const looked = lookedLately(1500, () => t);
    const box = document.createElement('input');
    expect(looked(box)).toBe(false);
    expect(looked(document.createElement('textarea'))).toBe(false);
    t = 1600;
    expect(looked(box)).toBe(false);
  });
});
