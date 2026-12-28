import { act, cleanup, configure, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PageHandle } from '../page';
import type { WeraJob } from '../shared/api';
import type { ApplyRequest, FieldPlan, FillItem, FillResult, JobDraft, PageInfo, PagePlan } from '../shared/types';
import { App, type Show } from './index';

// A fill reads the page again as it settles.
configure({ asyncUtilTimeout: 5000 });
vi.setConfig({ testTimeout: 20_000 });

const draft: JobDraft = { url: 'https://jobs.example/acme/1', company: 'Acme', title: 'SRE', location: 'Austin, TX', work_mode: '', employment_type: '',
  department: '', salary: '', industry: '', description: 'Keep things up.', source: 'page-data' };
const job: WeraJob = {
  id: 9, company: 'Acme', title: 'SRE', url: draft.url, location_raw: 'Austin, TX', location_summary: null, stage: 'scored', fit_score: 81,
  estimated_score: null, verdict: 'strong', reason: '', sponsorship: 'yes', skills_matched: [], skills_missing: [], application_status: 'saved', source: 'manual',
};
const field = (id: string, label: string, over: Partial<FieldPlan> = {}): FieldPlan => ({
  id, label, purpose: null, kind: 'text', options: [], required: false, current: '', value: '', source: null, group: 'other', ...over,
});

type Fn = (...a: never[]) => unknown;

/** A form that keeps what goes into it, and shows it the next time it is read. */
function formPage(plan: PagePlan, onApply: (req: ApplyRequest) => void = () => {}) {
  const shows = new Map<string, string>();
  return {
    shows,
    scan: () => ({ ...plan, fields: plan.fields.map((f) => ({ ...f, current: shows.get(f.id) ?? f.current })) }),
    apply: (req: ApplyRequest) => {
      onApply(req);
      req.items.forEach((i) => shows.set(i.id, i.value));
      return req.items.map((i): FillResult => ({ id: i.id, label: '', purpose: null, status: 'filled', value: i.value, required: false }));
    },
  };
}

/** A fill has finished: a test that ends sooner leaves it running into the next test's page. */
const finished = () => screen.findByRole('button', { name: /Fill again/ });

/** Just the frames' side of formPage. */
function formPageFrames(plan: PagePlan, onApply?: (req: ApplyRequest) => void): Record<string, Fn> {
  const { scan, apply } = formPage(plan, onApply);
  return { scan, apply };
}

/** The background as the panel talks to it: Wera's API and the page's frames, faked. */
function fakeBackground(opts: { signedIn?: boolean; job?: WeraJob | null; info?: Partial<PageInfo>; api?: Record<string, Fn>; frames?: Record<string, Fn> } = {}) {
  const store: Record<string, unknown> = opts.signedIn === false ? {} : { 'wera.session': { server: 'https://wera.example', token: 't', user: { id: 1 } } };
  const session: Record<string, unknown> = {};
  const changed = new Set<(c: Record<string, chrome.storage.StorageChange>, area: string) => void>();
  const listeners = new Set<(m: unknown) => void>();
  const calls: { kind: string; name: string; args: unknown[] }[] = [];
  const api: Record<string, Fn> = {
    applicant: () => ({ applicant: { first_name: 'Ada' }, saved: true, sources: {}, experience: [], education: [], skills: [] }),
    answers: () => [], resumeFile: () => ({ name: 'Ada.pdf', base64: 'JVBERi0=', kind: 'base' }), coverLetter: () => null,
    addJob: () => job, saveAnswers: () => ({ answers: [] }), saveApplicant: () => ({}), startRun: () => ({ id: 3 }), addRunPage: () => ({ id: 3 }),
    ...opts.api,
  };
  const frames: Record<string, Fn> = {
    read: () => ({ url: draft.url, title: 'SRE at Acme', text: 'About the role', draft, hasForm: false, ...opts.info }),
    snapshot: () => [], highlight: () => null,
    ...opts.frames,
  };
  const reply = async (fn: Fn | undefined, name: string, args: unknown[]) => {
    if (!fn) return { ok: false, status: 501, error: `no ${name}` };
    try {
      return { ok: true, value: await fn(...(args as never[])) };
    } catch (e) {
      return { ok: false, status: 500, error: String(e) };
    }
  };
  vi.stubGlobal('chrome', {
    runtime: {
      id: 'x', getURL: (p: string) => p,
      sendMessage: vi.fn(async (m: { type: string; method?: string; op?: string; args?: unknown[]; server?: string }) => {
        if (m.type === 'wera:api') {
          calls.push({ kind: 'api', name: m.method!, args: m.args! });
          return reply(api[m.method!], m.method!, m.args!);
        }
        if (m.type === 'wera:frames') {
          calls.push({ kind: 'frames', name: m.op!, args: m.args! });
          return reply(frames[m.op!], m.op!, m.args!);
        }
        if (m.type === 'wera:job-resolve') return opts.job ?? null;
        if (m.type === 'wera:sign-in') {
          store['wera.session'] = { server: m.server, token: 't', user: { id: 1 } };
          changed.forEach((f) => f({ 'wera.session': { newValue: store['wera.session'] } }, 'local'));
          return { ok: true, value: {} };
        }
        if (m.type === 'wera:sign-out') {
          delete store['wera.session'];
          changed.forEach((f) => f({ 'wera.session': { newValue: undefined } }, 'local'));
          return { ok: true, value: null };
        }
        return null;
      }),
      onMessage: { addListener: (f: (m: unknown) => void) => listeners.add(f), removeListener: (f: (m: unknown) => void) => listeners.delete(f) },
    },
    storage: {
      local: {
        get: vi.fn(async (k: string | string[]) => Object.fromEntries((Array.isArray(k) ? k : [k]).filter((x) => x in store).map((x) => [x, store[x]]))),
        set: vi.fn(async (o: Record<string, unknown>) => void Object.assign(store, o)),
      },
      session: {
        get: vi.fn(async (k: string) => (k in session ? { [k]: session[k] } : {})),
        set: vi.fn(async (o: Record<string, unknown>) => void Object.assign(session, o)),
        remove: vi.fn(async (k: string | string[]) => [k].flat().forEach((x) => delete session[x])),
      },
      onChanged: { addListener: (f: never) => changed.add(f), removeListener: (f: never) => changed.delete(f) },
    },
  });
  /** A message from the background to the panel (a frame's event, a job change). */
  const emit = (m: unknown) => act(() => listeners.forEach((f) => f(m)));
  return { calls, store, session, emit };
}

const handle = (kind: 'form' | 'posting' | null): PageHandle => ({ kind, title: 'SRE', company: 'Acme', draft, submitted: null, canApply: false, subscribe: () => () => {} });
const show = (over: Partial<Show> = {}): Show => ({ tabId: 5, initial: true, collapsedHere: false, opens: 0, toggles: 0, fills: 0, tailors: 0, adds: 0, formFrames: 0, ...over });

afterEach(() => {
  cleanup(); // before the fake chrome goes: unmounting unhooks its listeners
  vi.unstubAllGlobals();
});

describe('the Wera panel', () => {
  it('signs in from the page, then offers to save the posting', async () => {
    const { calls } = fakeBackground({ signedIn: false });
    render(<App handle={handle('posting')} show={show()} />);
    // Connecting from the dashboard is the main way in; a password still works.
    expect(await screen.findByRole('link', { name: 'Connect with Wera' })).toHaveAttribute('href', 'https://www.wera-jobs.com/connect-extension');
    await userEvent.click(screen.getByRole('button', { name: /sign in here with your password/ }));
    await userEvent.type(await screen.findByLabelText('Email'), 'ada@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'secret password');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await userEvent.click(await screen.findByRole('button', { name: /Save to Wera/ }));
    await screen.findByText('Open in Wera');
    expect(calls.find((c) => c.name === 'addJob')?.args[0]).toMatchObject({ company: 'Acme', title: 'SRE' });
  });

  it('collapses to a tab with Wera\'s mark (no score), and opens again', async () => {
    fakeBackground({ job });
    render(<App handle={handle('posting')} show={show({ initial: false })} />);
    const tab = await screen.findByRole('button', { name: 'Show the Wera panel' });
    expect(tab.querySelector('svg')).toHaveAttribute('width', '32');
    expect(tab).toHaveTextContent('');
    await userEvent.click(tab);
    expect(await screen.findByRole('dialog', { name: 'Wera' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Collapse the Wera panel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('opens when an application loads after the page, unless collapsed on this site before', async () => {
    fakeBackground({ job, info: { hasForm: true } });
    const { unmount } = render(<App handle={handle('posting')} show={show({ initial: false })} />);
    expect(await screen.findByRole('dialog', { name: 'Wera' })).toBeInTheDocument();
    unmount();
    render(<App handle={handle('posting')} show={show({ initial: false, collapsedHere: true })} />);
    expect(await screen.findByRole('button', { name: 'Show the Wera panel' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('stays when a frame holds the form, even if it answered after the page was read', async () => {
    let hasForm = false;
    const { calls } = fakeBackground({ frames: { read: () => ({ url: draft.url, title: 'Careers', text: '', draft: null, hasForm }) } });
    const { rerender } = render(<App handle={handle(null)} show={show({ formFrames: 1 })} />);
    expect(await screen.findByRole('dialog', { name: 'Wera' })).toBeInTheDocument();
    hasForm = true;
    const reads = calls.filter((c) => c.name === 'read').length;
    rerender(<App handle={handle(null)} show={show({ formFrames: 2 })} />);
    await waitFor(() => expect(calls.filter((c) => c.name === 'read').length).toBeGreaterThan(reads));
    await screen.findByRole('button', { name: /^Autofill$/ });
  });

  it('reports how the page fared on Continue: purposes, filled and changed, never values', async () => {
    const plan: PagePlan = {
      fields: [
        field('w1', 'First name', { purpose: 'first_name', value: 'Ada', source: 'details', group: 'details' }),
        field('w2', 'Phone', { purpose: 'phone', value: '4695550101', source: 'details', group: 'details' }),
        field('w3', 'City', { purpose: 'city', group: 'details' }),
      ],
      next: { id: 'n1', label: 'Next', final: false }, errors: 0, site: 'Workday',
    };
    const { emit, calls } = fakeBackground({ job, info: { hasForm: true }, frames: { ...formPageFrames(plan), next: () => ({ ok: true, label: 'Next' }) } });
    render(<App handle={handle('form')} show={show()} />);
    await userEvent.click(await screen.findByRole('button', { name: /^Autofill$/ }));
    await finished();
    emit({ type: 'wera:frame-event', frameId: 0, event: { type: 'wera:field-changed', id: 'w2', value: '214 555 0199' } });
    emit({ type: 'wera:frame-event', frameId: 0, event: { type: 'wera:field-changed', id: 'w3', value: 'Dallas' } });
    emit({ type: 'wera:frame-event', frameId: 0, event: { type: 'wera:field-changed', id: 'w3', value: 'Plano' } });
    await userEvent.click(screen.getByRole('button', { name: /Continue to the next page/ }));
    await waitFor(() => expect(calls.find((c) => c.name === 'addRunFields')).toBeTruthy());
    const [runId, system, fields] = calls.find((c) => c.name === 'addRunFields')!.args as [number, string, unknown[]];
    expect(runId).toBe(3);
    expect(system).toBe('Workday');
    expect(fields).toEqual([{ purpose: 'first_name', kind: 'text', filled: true, changed: false }, { purpose: 'phone', kind: 'text', filled: true, changed: true },
      // Left for the person, who answered it and then changed their mind: neither Wera's fill nor a correction of it (#447).
      { purpose: 'city', kind: 'text', filled: false, changed: false }]);
    expect(JSON.stringify(fields)).not.toContain('555');
  });

  it('reports the last page when the site confirms, though the Applied card replaces the panel (#264)', async () => {
    const plan: PagePlan = { fields: [field('w1', 'First name', { purpose: 'first_name', value: 'Ada', source: 'details', group: 'details' })], next: null, errors: 0, site: 'Greenhouse' };
    const { calls } = fakeBackground({ job, info: { hasForm: true }, frames: formPageFrames(plan) });
    const subs = new Set<(h: PageHandle) => void>();
    const live: PageHandle = { ...handle('form'), subscribe: (fn) => (subs.add(fn), () => subs.delete(fn)) };
    render(<App handle={live} show={show()} />);
    await userEvent.click(await screen.findByRole('button', { name: /^Autofill$/ }));
    await finished();
    await waitFor(() => expect(calls.find((c) => c.name === 'startRun')).toBeTruthy());
    live.submitted = { state: 'marked', job: { id: job.id, title: 'SRE', company: 'Acme', status: 'applied' }, previous: 'saved' };
    act(() => subs.forEach((fn) => fn(live)));
    expect(await screen.findByRole('status', { name: 'Job applied' })).toBeTruthy();
    await waitFor(() => expect(calls.find((c) => c.name === 'addRunFields')?.args.slice(1)).toEqual(['Greenhouse', [{ purpose: 'first_name', kind: 'text', filled: true, changed: false }]]));
  });

  it('Undo puts the fill back; a field marked never-fill here is left alone next time (#271)', async () => {
    const plan: PagePlan = {
      fields: [
        field('w1', 'First name', { purpose: 'first_name', value: 'Ada', source: 'details', group: 'details', required: true }),
        field('w2', 'Pronouns', { purpose: 'pronouns', value: 'she/her', source: 'details', group: 'details', required: true }),
      ],
      next: null, errors: 0,
    };
    const applied: ApplyRequest[] = [];
    const reverted: unknown[] = [];
    const { calls } = fakeBackground({ job, info: { hasForm: true }, frames: {
      ...formPageFrames(plan, (req) => applied.push(req)),
      revert: (ids?: string[]) => (reverted.push(ids ?? 'all'), (ids ?? ['w1', 'w2']).map((id) => ({ id, ok: true }))),
    } });
    render(<App handle={handle('form')} show={show()} />);
    await userEvent.click(await screen.findByRole('button', { name: /^Autofill$/ }));
    await finished();
    // Where each value came from.
    expect(screen.getAllByTitle('From: Details').length).toBe(2);
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(reverted).toEqual(['all']));
    expect(await screen.findByText('Put 2 fields back as they were.')).toBeInTheDocument();
    // Never fill Pronouns here: the next fill leaves it.
    await userEvent.click(screen.getByRole('button', { name: 'Never fill Pronouns on this site' }));
    applied.length = 0;
    await userEvent.click(screen.getByRole('button', { name: /^(Fill again|Autofill)$/ }));
    await finished();
    expect(applied.flatMap((r) => r.items.map((i) => i.id))).not.toContain('w2');
    expect(screen.getByRole('button', { name: 'Fill Pronouns again on this site' })).toBeInTheDocument();
    expect(screen.getAllByText('never').length).toBeGreaterThan(0);
    expect(calls.length).toBeGreaterThan(0);
  });

  it('shows fields the site read from the resume differently, and fixes them from Wera (#272)', async () => {
    const plan: PagePlan = {
      fields: [
        field('t1', 'Job Title', { purpose: 'exp_title', value: 'Data Analyst', current: 'Data Analyst Globex Corporation', source: 'resume', group: 'details', entry: 0 }),
        field('t2', 'Company', { purpose: 'exp_company', value: 'Globex', current: 'Globex', source: 'resume', group: 'details', entry: 0 }),
      ],
      next: null, errors: 0,
    };
    const applied: ApplyRequest[] = [];
    fakeBackground({ job, info: { hasForm: true }, frames: formPageFrames(plan, (req) => applied.push(req)) });
    render(<App handle={handle('form')} show={show()} />);
    await userEvent.click(await screen.findByRole('button', { name: /^Autofill$/ }));
    await finished();
    const card = await screen.findByRole('region', { name: 'Read differently' });
    expect(card).toHaveTextContent('differently in 1 field');
    expect(card).toHaveTextContent('Data Analyst Globex Corporation');
    applied.length = 0;
    await userEvent.click(within(card).getByRole('button', { name: 'Fix all from Wera' }));
    await waitFor(() => expect(applied.flatMap((r) => r.items)).toEqual([expect.objectContaining({ id: 't1', value: 'Data Analyst' })]));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Read differently' })).toBeNull());
  });

  it('shows what rules the person out at the top, before any filling, on an unsaved posting (#273)', async () => {
    fakeBackground({
      job: null,
      info: { text: 'Senior Data Engineer. We are unable to sponsor employment visas for this role. This position is fully on-site in Austin.' },
      api: { applicant: () => ({ applicant: { first_name: 'Ada', needs_sponsorship: 'yes', work_preference: 'remote' }, saved: true, sources: {}, experience: [], education: [], skills: [] }) },
    });
    render(<App handle={handle('posting')} show={show()} />);
    const banner = await screen.findByRole('region', { name: 'Before you apply' });
    expect(banner).toHaveTextContent("It doesn't sponsor visas, and you need sponsorship.");
    expect(banner).toHaveTextContent('We are unable to sponsor employment visas for this role.');
    expect(banner).toHaveTextContent('It is on-site, and you want remote work.');
  });

  it('warns before applying again to a role already applied to under another address (#274)', async () => {
    const { calls } = fakeBackground({
      job: null, info: { text: 'Data Analyst at Acme.' },
      api: { jobHistory: () => [{ job_id: 41, title: 'Data Analyst - Austin, TX', status: 'applied', applied_at: '2026-11-03T12:00:00Z', url: '', same_role: true }] },
    });
    render(<App handle={{ ...handle('posting'), company: 'Acme', title: 'Data Analyst (Remote)' }} show={show()} />);
    const warn = await screen.findByRole('region', { name: 'Applied here before' });
    expect(warn).toHaveTextContent('You applied to this role at Acme on Nov 3, under another address (applied). It looks like a repost.');
    expect(within(warn).getByRole('link', { name: 'Data Analyst - Austin, TX' })).toHaveAttribute('href', 'https://wera.example/jobs/41');
    expect(calls.find((c) => c.name === 'jobHistory')?.args).toEqual(['Acme', 'Data Analyst (Remote)', null]);
  });

  it('steps through the fields that need the person, by button and by Alt+Shift+J (#276)', async () => {
    const plan: PagePlan = {
      fields: [
        field('q1', 'Expected salary', { purpose: 'salary_expectation', required: true }),
        field('q2', 'Relocation notes', { purpose: null, required: true, group: 'other' }),
      ],
      next: null, errors: 0,
    };
    const lit: string[] = [];
    fakeBackground({ job, info: { hasForm: true }, frames: { ...formPageFrames(plan), highlight: (id: string) => (lit.push(id), null) } });
    render(<App handle={handle('form')} show={show()} />);
    await userEvent.click(await screen.findByRole('button', { name: /^Autofill$/ }));
    await finished();
    await userEvent.click(await screen.findByRole('button', { name: 'Next field that needs you' }));
    expect(screen.getByLabelText('Step through the fields that need you')).toHaveTextContent('1/2');
    act(() => void window.dispatchEvent(new CustomEvent('wera:step')));
    await waitFor(() => expect(lit).toEqual(['q1', 'q2']));
    expect(screen.getByLabelText('Step through the fields that need you')).toHaveTextContent('2/2');
  });

  it('fetches the resume file once, however often Autofill is pressed', async () => {
    const plan: PagePlan = { fields: [field('w1', 'First name', { purpose: 'first_name', value: 'Ada', source: 'details', group: 'details' })], next: null, errors: 0 };
    const { calls } = fakeBackground({ job, info: { hasForm: true }, frames: formPageFrames(plan) });
    render(<App handle={handle('form')} show={show()} />);
    await userEvent.click(await screen.findByRole('button', { name: /^Autofill$/ }));
    await userEvent.click(await finished());
    await finished();
    // Loaded once for this job (perhaps also before the job was known), never again per press.
    expect(calls.filter((c) => c.name === 'resumeFile' && c.args[0] === job.id)).toHaveLength(1);
  });

  it('presses a section\'s Add once per form, however often the form is read again', async () => {
    const plan: PagePlan = {
      fields: [field('w1', 'First name', { purpose: 'first_name', value: 'Ada', source: 'details', group: 'details', required: true })],
      next: null, errors: 0, adders: [{ section: 'experience', missing: 2 }],
    };
    const { scan, apply } = formPage(plan);
    let adds = 0;
    const { emit } = fakeBackground({ job, info: { hasForm: true }, frames: { scan, apply, 'add-entries': () => { adds++; return 2; } } });
    render(<App handle={handle('form')} show={show()} />);
    await userEvent.click(await screen.findByRole('button', { name: /^Autofill$/ }));
    await finished();
    // A dialog opening, or blocks Wera can't read, look like a new step: Wera fills again, but never adds again.
    let reads = 0;
    for (let i = 0; i < 3; i++) {
      emit({ type: 'wera:frame-event', frameId: 0, event: { type: 'wera:form-changed', fields: 1, step: true } });
      await finished();
      reads++;
    }
    await userEvent.click(await finished());
    await finished();
    expect(reads).toBe(3);
    expect(adds).toBe(1);
  });

  it('goes with one click on the tab\'s ×, stays gone when a frame announces its form, and comes back from the toolbar', async () => {
    const { store } = fakeBackground({ job });
    const { rerender } = render(<App handle={handle('posting')} show={show({ initial: false })} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Hide Wera' }));
    expect(screen.queryByRole('button', { name: 'Show the Wera panel' })).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('Wera is hidden on this page.');
    // An embedded form re-announcing itself is not the user asking for Wera.
    rerender(<App handle={handle('posting')} show={show({ initial: false, formFrames: 3 })} />);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Show the Wera panel' })).toBeNull();
    // The note's longer way: hidden on this site, remembered.
    await userEvent.click(screen.getByRole('button', { name: 'Hide on this site' }));
    expect(screen.queryByRole('status')).toBeNull();
    await waitFor(() => expect(store['wera.hiddenSites']).toHaveProperty(location.hostname));
    rerender(<App handle={handle('posting')} show={show({ initial: false, formFrames: 3, toggles: 1 })} />);
    expect(await screen.findByRole('dialog', { name: 'Wera' })).toBeInTheDocument();
  });

  it('undoes a hide from the note', async () => {
    fakeBackground({ job });
    render(<App handle={handle('posting')} show={show({ initial: false })} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Hide Wera' }));
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(await screen.findByRole('button', { name: 'Show the Wera panel' })).toBeInTheDocument();
  });

  it('closes all the way from the toolbar icon when open, and opens again from it', async () => {
    fakeBackground({ job });
    const { rerender } = render(<App handle={handle('posting')} show={show()} />);
    await screen.findByRole('dialog', { name: 'Wera' });
    rerender(<App handle={handle('posting')} show={show({ toggles: 1 })} />);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByRole('button', { name: 'Show the Wera panel' })).toBeNull();
    rerender(<App handle={handle('posting')} show={show({ toggles: 2 })} />);
    expect(await screen.findByRole('dialog', { name: 'Wera' })).toBeInTheDocument();
  });

  it('goes at once when the user turns Wera off on this site, and comes back from the toolbar', async () => {
    const { store } = fakeBackground({ job });
    const { rerender } = render(<App handle={handle('posting')} show={show()} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Settings' }));
    await userEvent.click(await screen.findByRole('switch', { name: new RegExp(`On ${location.hostname}`) }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(store['wera.hiddenSites']).toHaveProperty(location.hostname));
    rerender(<App handle={handle('posting')} show={show({ toggles: 1 })} />);
    expect(await screen.findByRole('dialog', { name: 'Wera' })).toBeInTheDocument();
  });

  it('autofills: what Wera knows at once, then the AI\'s sure answers and drafts, and lists only what needs the user', async () => {
    const plan: PagePlan = {
      fields: [
        field('w1', 'First name', { purpose: 'first_name', value: 'Ada', source: 'details', group: 'details', required: true }),
        field('w2', 'Years of Python', { group: 'other' }),
        field('w3', 'Clearance level', { group: 'other', kind: 'select', options: ['None', 'Secret'] }),
        field('w4', 'Why do you want to join Acme?', { purpose: 'question', kind: 'textarea', group: 'questions', required: true }),
        field('w5', 'I agree to the privacy policy', { purpose: 'consent', kind: 'checkbox', group: 'consent', required: true }),
      ],
      next: { id: 'n1', label: 'Submit application', final: true }, errors: 0, site: 'Greenhouse',
    };
    const applied: FillItem[][] = [];
    const { scan, apply } = formPage(plan, ({ items }) => applied.push(items.map(({ id, value }) => ({ id, value }))));
    const { calls } = fakeBackground({
      job, info: { hasForm: true },
      frames: { scan, apply },
      api: {
        suggest: () => ({ answers: [{ id: 'w2', value: '4', confidence: 'high', why: 'resume' }, { id: 'w3', value: 'None', confidence: 'low', why: 'a guess' }] }),
        answer: () => ({ answer: 'Because Acme keeps robots running.' }),
      },
    });
    render(<App handle={handle('form')} show={show()} />);
    await userEvent.click(await screen.findByRole('button', { name: /^Autofill$/ }));
    await screen.findByText(/Needs you \(3\)/);
    // First what Wera knew, then the AI's sure answer and the drafted question; the guess waits for the user.
    expect(applied[0]).toEqual([{ id: 'w1', value: 'Ada' }]);
    expect(applied.flat()).toEqual(expect.arrayContaining([{ id: 'w2', value: '4' }, { id: 'w4', value: 'Because Acme keeps robots running.' }]));
    expect(applied.flat().some((i) => i.id === 'w3' || i.id === 'w5')).toBe(false);
    expect(calls.filter((c) => c.name === 'suggest')).toHaveLength(1);
    expect(screen.getByText("Wera's guess: None")).toBeInTheDocument();
    // Completion: the required fields first, each with its state; the optional ones folded.
    const required = await screen.findByRole('region', { name: 'Required fields' });
    expect(within(required).getByRole('heading')).toHaveTextContent('Required (2/3)');
    expect(within(required).getByLabelText('not filled')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Optional \(1\/2\)/ })).toBeInTheDocument();
    expect(screen.getByText(/Wera drafted this answer/)).toBeInTheDocument();
    expect(screen.getByText('agree yourself after reading it')).toBeInTheDocument();
    expect(screen.getByText(/press/)).toHaveTextContent('Submit application');
    expect(screen.getByText('Application · Greenhouse')).toBeInTheDocument();
    // One click uses the guess: each of the few choices is a button, Wera's first.
    const choices = within(screen.getByRole('group', { name: /Clearance level/ })).getAllByRole('button');
    expect(choices.map((b) => b.textContent)).toEqual(['None', 'Secret']);
    await userEvent.click(choices[0]!);
    await waitFor(() => expect(applied.at(-1)).toEqual([{ id: 'w3', value: 'None' }]));
    // The application is counted in Wera.
    expect(calls.some((c) => c.name === 'startRun')).toBe(true);
  });

  it('writes a letter from the panel straight into the form, shows it, and rewrites it in another tone', async () => {
    const plan: PagePlan = {
      fields: [field('c1', 'Additional information', { purpose: 'cover_letter', kind: 'textarea', group: 'documents' })],
      next: null, errors: 0,
    };
    const applied: ApplyRequest[] = [];
    let n = 0;
    const { calls } = fakeBackground({
      job, info: { hasForm: true },
      frames: { ...formPageFrames(plan, (req) => applied.push(req)) },
      api: { writeCoverLetter: () => ({ body: ++n === 1 ? 'Dear Acme, I keep robots running.' : 'Dear Acme, briefly: robots.' }) },
    });
    render(<App handle={handle('form')} show={show()} />);
    await userEvent.click(await screen.findByRole('button', { name: /^Autofill$/ }));
    await finished();
    // An optional letter box: Autofill writes none, the user asks for one.
    expect(calls.some((c) => c.name === 'writeCoverLetter')).toBe(false);
    await userEvent.click(screen.getByRole('button', { name: /^Write$/ }));
    await waitFor(() => expect(applied.some((r) => r.items.some((i) => i.id === 'c1'))).toBe(true));
    expect(applied.at(-1)!.coverLetter).toBe('Dear Acme, I keep robots running.');
    expect(await screen.findByText('Dear Acme, I keep robots running.')).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText('Tone'), 'concise');
    await userEvent.selectOptions(screen.getByLabelText('Length'), 'short');
    await userEvent.click(screen.getByRole('button', { name: /Write again/ }));
    expect(await screen.findByText('Dear Acme, briefly: robots.')).toBeInTheDocument();
    expect(calls.filter((c) => c.name === 'writeCoverLetter').at(-1)!.args[2]).toEqual({ tone: 'concise', length: 'short' });
    expect(applied.at(-1)!.coverLetter).toBe('Dear Acme, briefly: robots.');
  });

  it('writes a cover letter for this job when the form asks for one, attaches it, and asks the user to read it', async () => {
    const plan: PagePlan = {
      fields: [field('c1', 'Cover Letter', { purpose: 'cover_letter', kind: 'file', group: 'documents', required: true, note: 'no cover letter for this job yet' })],
      next: null, errors: 0,
    };
    const applied: ApplyRequest[] = [];
    const { calls } = fakeBackground({
      job, info: { hasForm: true },
      frames: { ...formPageFrames(plan, (req) => applied.push(req)) },
      api: {
        writeCoverLetter: () => ({ body: 'Dear Acme, I keep robots running.' }),
        coverLetterPdf: () => ({ name: 'Cover_Letter.pdf', base64: 'JVBERi0=' }),
      },
    });
    render(<App handle={handle('form')} show={show()} />);
    await userEvent.click(await screen.findByRole('button', { name: /^Autofill$/ }));
    await waitFor(() => expect(applied.some((r) => r.items.some((i) => i.id === 'c1'))).toBe(true));
    expect(calls.find((c) => c.name === 'writeCoverLetter')?.args[0]).toBe(job.id);
    expect(applied.find((r) => r.items.some((i) => i.id === 'c1'))?.letterFile).toMatchObject({ name: 'Cover_Letter.pdf' });
    expect(await screen.findByText(/Wera wrote this letter for this job/)).toBeInTheDocument();
    await finished();
  });

  it('attaches the files first: many systems read a resume and fill the form themselves', async () => {
    const plan: PagePlan = {
      fields: [
        field('n', 'Full name', { purpose: 'full_name', value: 'Ada Byrne', source: 'details', group: 'details' }),
        field('r', 'Resume', { purpose: 'resume', kind: 'file', value: '__resume__', source: 'resume', group: 'documents' }),
      ],
      next: null, errors: 0,
    };
    const applied: string[] = [];
    const { calls } = fakeBackground({ job, info: { hasForm: true }, frames: formPageFrames(plan, ({ items }) => applied.push(...items.map((i) => i.id))) });
    render(<App handle={handle('form')} show={show()} />);
    await userEvent.click(await screen.findByRole('button', { name: /^Autofill$/ }));
    await waitFor(() => expect(applied).toEqual(['r', 'n']));
    await finished();
    // The tracker learns which resume went with the application.
    await waitFor(() => expect(calls.find((c) => c.name === 'startRun')?.args[4]).toEqual({ resume: { kind: 'base', name: 'Ada.pdf' }, letter: false }));
  });

  it('fills again what the page emptied, and says so when it will not stay', async () => {
    const plan: PagePlan = {
      fields: [
        field('a', 'Phone', { purpose: 'phone', value: '512 555 0142', source: 'details', group: 'details' }),
        field('b', 'City', { purpose: 'city', value: 'Austin', source: 'details', group: 'details' }),
      ],
      next: null, errors: 0,
    };
    const applied: string[] = [];
    const form = formPage(plan, ({ items }) => applied.push(...items.map((i) => i.id)));
    // A page that re-renders: the phone is emptied once, the city every time.
    let wipes = 0;
    const scan = () => {
      if (applied.length) form.shows.set('b', '');
      if (applied.length && wipes++ === 0) form.shows.set('a', '');
      return form.scan();
    };
    fakeBackground({ job, info: { hasForm: true }, frames: { scan, apply: form.apply } });
    render(<App handle={handle('form')} show={show()} />);
    await userEvent.click(await screen.findByRole('button', { name: /^Autofill$/ }));
    expect(await screen.findByText(/the page keeps clearing this/)).toBeInTheDocument();
    expect(applied.filter((i) => i === 'b')).toHaveLength(2);
    expect(screen.getByRole('button', { name: /City/ })).toBeInTheDocument();
  });

  it('fills a question that appears only once the AI has answered another', async () => {
    const first = field('w8', 'Do you have a favorite language?', { group: 'other', kind: 'select', options: ['Yes', 'No'] });
    const follow = field('w9', 'Which language do you prefer?', { group: 'other' });
    const plan: PagePlan = { fields: [first], next: null, errors: 0 };
    const form = formPage(plan);
    const { calls } = fakeBackground({
      job, info: { hasForm: true },
      frames: { apply: form.apply, scan: () => (form.shows.has('w8') ? { ...form.scan(), fields: [...form.scan().fields, follow] } : form.scan()) },
      api: {
        suggest: (fields: { id: string }[]) => ({ answers: fields.map((f) => ({ id: f.id, value: f.id === 'w8' ? 'Yes' : 'Go', confidence: 'high', why: 'resume' })) }),
      },
    });
    render(<App handle={handle('form')} show={show()} />);
    await userEvent.click(await screen.findByRole('button', { name: /^Autofill$/ }));
    await waitFor(() => expect(form.shows.get('w9')).toBe('Go'));
    expect(calls.filter((c) => c.name === 'suggest')).toHaveLength(2);
    await finished();
  });

  it('saves a job from a page with no job data, to write its letter', async () => {
    const plan: PagePlan = {
      fields: [field('c1', 'Cover Letter', { purpose: 'cover_letter', kind: 'file', group: 'documents', required: true, note: 'no cover letter for this job yet' })],
      next: null, errors: 0,
    };
    const text = 'About the role. '.repeat(20);
    const { calls } = fakeBackground({
      info: { hasForm: true, draft: null, text },
      frames: formPageFrames(plan),
      api: {
        extract: () => ({ ...draft, is_job_posting: true, title: 'Staff SRE', company: 'Globex' }),
        writeCoverLetter: () => ({ body: 'Dear Globex, I keep robots running.' }),
        coverLetterPdf: () => ({ name: 'Cover_Letter.pdf', base64: 'JVBERi0=' }),
      },
    });
    render(<App handle={{ ...handle('form'), draft: null }} show={show()} />);
    await userEvent.click(await screen.findByRole('button', { name: /^Autofill$/ }));
    await waitFor(() => expect(calls.find((c) => c.name === 'addJob')?.args[0]).toMatchObject({ title: 'Staff SRE', company: 'Globex' }));
    await waitFor(() => expect(calls.some((c) => c.name === 'writeCoverLetter')).toBe(true));
    await finished();
  });

  it('lets the user check a job the AI read before saving it', async () => {
    const { calls } = fakeBackground({
      info: { hasForm: false, draft: null, text: 'About the role. '.repeat(20) },
      api: { extract: () => ({ ...draft, source: 'ai', is_job_posting: true, title: 'Staff SRE', company: 'Globx' }) },
    });
    render(<App handle={{ ...handle('posting'), draft: null }} show={show()} />);
    await userEvent.click(await screen.findByRole('button', { name: /Save to Wera/ }));
    const form = await screen.findByRole('form', { name: 'Check the job before saving' });
    const company = within(form).getByLabelText('Company');
    expect(company).toHaveValue('Globx');
    await userEvent.clear(company);
    await userEvent.type(company, 'Globex');
    expect(calls.some((c) => c.name === 'addJob')).toBe(false);
    await userEvent.click(within(form).getByRole('button', { name: /Save to Wera/ }));
    await waitFor(() => expect(calls.find((c) => c.name === 'addJob')?.args[0]).toMatchObject({ title: 'Staff SRE', company: 'Globex', source: 'manual' }));
  });

  it('keeps filling when the site\'s own Next shows another step', async () => {
    const one: PagePlan = { fields: [field('w1', 'First name', { purpose: 'first_name', value: 'Ada', source: 'details', group: 'details' })], next: { id: 'n1', label: 'Next', final: false }, errors: 0 };
    const two: PagePlan = { fields: [field('w2', 'City', { purpose: 'city', value: 'Austin', source: 'details', group: 'details' })], next: { id: 'n2', label: 'Submit', final: true }, errors: 0 };
    let step = one;
    const applied: string[] = [];
    const { emit } = fakeBackground({
      job, info: { hasForm: true },
      frames: {
        scan: () => ({ ...step, fields: step.fields.map((f) => ({ ...f, current: applied.includes(f.id) ? f.value : '' })) }),
        apply: ({ items }: ApplyRequest) => {
          applied.push(...items.map((i) => i.id));
          return items.map((i): FillResult => ({ id: i.id, label: '', purpose: null, status: 'filled', value: i.value, required: false }));
        },
      },
    });
    render(<App handle={handle('form')} show={show()} />);
    await userEvent.click(await screen.findByRole('button', { name: /^Autofill$/ }));
    await screen.findByRole('button', { name: /Continue to the next page/ });
    // A choice revealing a few fields is the same step: nothing starts over.
    emit({ type: 'wera:frame-event', frameId: 0, event: { type: 'wera:form-changed', fields: 2, step: false } });
    await new Promise((r) => setTimeout(r, 50));
    expect(applied.filter((i) => i === 'w1')).toHaveLength(1);
    step = two;
    emit({ type: 'wera:frame-event', frameId: 0, event: { type: 'wera:form-changed', fields: 1, step: true } });
    await waitFor(() => expect(applied).toContain('w2'));
    await finished();
  });

  it('"Tailor resume" on the page saves the job and tailors at once (#446)', async () => {
    const { calls } = fakeBackground({ info: { hasForm: false }, api: { listResumes: () => [{ id: 1, title: 'Main', job_id: null, is_default: true }], tailorResume: () => ({ id: 2 }), jobResume: () => null } });
    render(<App handle={handle('posting')} show={show({ tailors: 1 })} />);
    await waitFor(() => expect(calls.filter((c) => c.name === 'tailorResume')).toHaveLength(1));
    expect(calls.findIndex((c) => c.name === 'addJob')).toBeLessThan(calls.findIndex((c) => c.name === 'tailorResume'));
  });

  it('applies from the posting: saves the job, presses Apply, and fills what opens', async () => {
    const { calls, session } = fakeBackground({ info: { hasForm: false, apply: 'Apply now' }, frames: { 'press-apply': () => ({ ok: true }) } });
    render(<App handle={handle('posting')} show={show()} />);
    await userEvent.click(await screen.findByRole('button', { name: /Apply with Wera/ }));
    await screen.findByText(/Opening the application/);
    expect(calls.some((c) => c.name === 'addJob')).toBe(true);
    expect(calls.some((c) => c.name === 'press-apply')).toBe(true);
    expect(session['wera.applying.5']).toEqual(expect.any(Number));
  });

  it('fills on arrival when the user asked from the posting, once', async () => {
    const plan: PagePlan = { fields: [field('w1', 'First name', { purpose: 'first_name', value: 'Ada', source: 'details', group: 'details' })], next: null, errors: 0 };
    const applied: string[] = [];
    const { session } = fakeBackground({ job, info: { hasForm: true }, frames: formPageFrames(plan, ({ items }) => applied.push(...items.map((i) => i.id))) });
    session['wera.applying.5'] = Date.now();
    render(<App handle={handle('form')} show={show()} />);
    await waitFor(() => expect(applied).toEqual(['w1']));
    await finished();
    expect(session).not.toHaveProperty(['wera.applying.5']);
  });

  it('says so when the application does not open, even after the site reloads the posting', async () => {
    // The 19 Nov live test (bunq): the press "worked" and nothing opened, for minutes, with no word.
    const { session } = fakeBackground({ job, info: { hasForm: false, apply: 'Apply' } });
    session['wera.applying.5'] = Date.now() - 11_000;
    render(<App handle={handle('posting')} show={show()} />);
    expect(await screen.findByText(/The application didn't open\. Press the site's own Apply button/)).toBeInTheDocument();
  });

  it('keeps quiet while the application may still be opening, or once it opened elsewhere', async () => {
    const { session } = fakeBackground({ job, info: { hasForm: false, apply: 'Apply' } });
    session['wera.applying.5'] = Date.now() - 2_000;
    const { unmount } = render(<App handle={handle('posting')} show={show()} />);
    await screen.findByRole('button', { name: /Apply with Wera/ });
    expect(screen.queryByText(/didn't open/)).toBeNull();
    unmount();
    // A new tab took the press (passApplying): this tab has nothing waiting.
    delete session['wera.applying.5'];
    render(<App handle={handle('posting')} show={show()} />);
    await screen.findByRole('button', { name: /Apply with Wera/ });
    expect(screen.queryByText(/didn't open/)).toBeNull();
  });

  it('says plainly when it cannot press Apply', async () => {
    fakeBackground({ job, info: { hasForm: false, apply: 'Apply' }, frames: { 'press-apply': () => ({ ok: false }) } });
    render(<App handle={handle('posting')} show={show()} />);
    await userEvent.click(await screen.findByRole('button', { name: /Apply with Wera/ }));
    expect(await screen.findByText(/Press it yourself/)).toBeInTheDocument();
  });

  it('shows why a job fits: the reason, the resume\'s keywords, sponsorship and H-1B filings', async () => {
    const scored = { ...job, reason: 'Strong SRE match, light on Terraform.', sponsorship: 'yes' as const, early: true, also_in: ['Austin, TX'],
      fit_parts: { role: 9, seniority: 7, skills: 6, domain: 8, location: 10, blocker: false } };
    const { calls } = fakeBackground({
      job: scored,
      api: {
        jobKeywords: () => ({ keywords: ['Go', 'Kubernetes', 'Terraform'], coverage: { matched: ['Go', 'Kubernetes'], missing: ['Terraform'], percent: 67 }, resume_id: 3 }),
        h1b: () => ({ matched: true, filings: 12, new_hires: 3, wage_median: null, similar: [], similar_low: null, similar_high: null, level: '' }),
        addSkill: () => ({ job: { ...scored, fit_score: 91 } }),
      },
    });
    render(<App handle={handle('posting')} show={show()} />);
    await userEvent.click(await screen.findByRole('button', { name: /has 2 of this job's 3 keywords/ }));
    expect(screen.getByText('Strong SRE match, light on Terraform.')).toBeInTheDocument();
    expect(screen.getByText(/offers visa sponsorship/)).toBeInTheDocument();
    expect(screen.getByText(/early applicant/)).toBeInTheDocument();
    expect(screen.getByText('Also posted in Austin, TX.')).toBeInTheDocument();
    expect(screen.getByText('Skills').nextElementSibling).toBeTruthy();
    expect(await screen.findByText(/filed 12 H-1B petitions/)).toBeInTheDocument();
    // "I have it": the skill goes on the profile and the job is scored again.
    await userEvent.click(screen.getByRole('button', { name: '+ Terraform' }));
    await waitFor(() => expect(calls.find((c) => c.name === 'addSkill')?.args).toEqual(['Terraform', scored.id]));
  });

  it('offers a practice application once, and takes feedback from the header', async () => {
    const { store, calls } = fakeBackground({ job, api: { reportProblem: () => ({ id: 1 }) } });
    render(<App handle={handle('posting')} show={show()} />);
    expect(await screen.findByRole('link', { name: 'Open the practice form' })).toHaveAttribute('href', 'https://wera.example/practice');
    await userEvent.click(screen.getByRole('button', { name: 'Not now' }));
    expect(screen.queryByText(/practice application/)).toBeNull();
    await waitFor(() => expect(store['wera.practiceSeen']).toBeTruthy());
    await userEvent.click(screen.getByRole('button', { name: 'Feedback' }));
    await userEvent.type(await screen.findByRole('textbox'), 'The school list was empty.');
    await userEvent.click(screen.getByRole('button', { name: /Send/ }));
    await waitFor(() => expect(calls.find((c) => c.name === 'reportProblem')?.args[0]).toMatchObject({ note: 'The school list was empty.' }));
  });

  it('changes the tracker status and follows the company from the job card', async () => {
    const tracked = { ...job, application_status: 'saved', company_id: 4, company_followed: false };
    const { calls } = fakeBackground({ job: tracked, api: { setStatus: () => ({ ...tracked, application_status: 'applied' }), followCompany: () => undefined } });
    render(<App handle={handle('posting')} show={show()} />);
    await userEvent.selectOptions(await screen.findByLabelText('Tracker status'), 'applied');
    await waitFor(() => expect(calls.find((c) => c.name === 'setStatus')?.args).toEqual([tracked.id, 'applied']));
    await userEvent.click(screen.getByRole('button', { name: 'Follow' }));
    expect(await screen.findByRole('button', { name: 'Following' })).toHaveAttribute('aria-pressed', 'true');
    expect(calls.find((c) => c.name === 'followCompany')?.args).toEqual([4, true]);
  });

  it("says why a job has no fit score when the user's own rules rule it out", async () => {
    fakeBackground({ job: { ...job, stage: 'excluded', fit_score: null, verdict: null, exclude_reason: 'llm:years>3', exclude_evidence: '8+ years of enterprise sales' } });
    render(<App handle={handle('posting')} show={show()} />);
    expect(await screen.findByText('Not a match for you, so it has no fit score')).toBeInTheDocument();
    expect(screen.getByText('Needs more than 3 years')).toBeInTheDocument();
    expect(screen.getByText('“8+ years of enterprise sales”')).toBeInTheDocument();
  });

  it('warns when the tracker says the job was applied to', async () => {
    fakeBackground({ job: { ...job, application_status: 'applied' }, info: { hasForm: true } });
    render(<App handle={handle('form')} show={show()} />);
    expect(await screen.findByText(/already applied to this job/)).toBeInTheDocument();
  });

  it('tailors the resume in one click, and swaps it into a filled form', async () => {
    const plan: PagePlan = { fields: [field('r', 'Resume', { purpose: 'resume', kind: 'file', value: '__resume__', source: 'resume', group: 'documents' })], next: null, errors: 0 };
    const sent: ApplyRequest[] = [];
    let tailored = false;
    const { calls } = fakeBackground({
      job, info: { hasForm: true },
      frames: formPageFrames(plan, (req) => sent.push(req)),
      api: {
        tailorResume: () => {
          tailored = true;
          return { resume: {}, coverage_before: {} };
        },
        resumeFile: () => (tailored ? { name: 'Ada_Tailored.pdf', base64: 'JVBERi0=', kind: 'tailored' } : { name: 'Ada.pdf', base64: 'JVBERi0=', kind: 'base' }),
      },
    });
    render(<App handle={handle('form')} show={show()} />);
    await userEvent.click(await screen.findByRole('button', { name: /^Autofill$/ }));
    await finished();
    await userEvent.click(screen.getByRole('button', { name: /Tailor/ }));
    await waitFor(() => expect(sent.at(-1)?.resume?.name).toBe('Ada_Tailored.pdf'));
    expect(calls.find((c) => c.name === 'tailorResume')?.args[0]).toBe(job.id);
    expect(await screen.findByText(/tailored for/)).toBeInTheDocument();
  });

  it('makes room on the page while open on an application, and gives it back', async () => {
    fakeBackground({ job, info: { hasForm: true } });
    render(<App handle={handle('form')} show={show()} />);
    await screen.findByRole('dialog', { name: 'Wera' });
    await waitFor(() => expect(document.documentElement.style.marginRight).toBe('384px'));
    await userEvent.click(screen.getByRole('button', { name: 'Collapse the Wera panel' }));
    await waitFor(() => expect(document.documentElement.style.marginRight).toBe(''));
  });

  it('moves a multi-page application on, and says what Workday wants first', async () => {
    const plan: PagePlan = { fields: [field('w1', 'First name', { purpose: 'first_name', value: 'Ada', group: 'details' })], next: { id: 'n1', label: 'Save and Continue', final: false }, errors: 0, site: 'Workday', step: { name: 'My Information', index: 1, total: 5 } };
    const { calls } = fakeBackground({
      job, info: { hasForm: true, gate: 'Sign in to your Workday account for this company, then press Autofill on the application.' },
      frames: { ...formPageFrames(plan), next: () => ({ ok: true }) },
      api: { suggest: () => ({ answers: [] }) },
    });
    render(<App handle={handle('form')} show={show()} />);
    expect(await screen.findByText(/Sign in to your Workday account/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /^Autofill$/ }));
    await userEvent.click(await screen.findByRole('button', { name: /Continue to the next page/ }));
    await waitFor(() => expect(calls.some((c) => c.name === 'next')).toBe(true));
    expect(screen.getByText('Step 1 of 5 · My Information')).toBeInTheDocument();
  });

  it('never calls an account step complete: its password is still to come (#423)', async () => {
    const plan: PagePlan = { fields: [field('w1', 'Email', { purpose: 'email', value: 'ada@example.com', source: 'details', group: 'details' })], next: null, errors: 0, site: 'Workday', gate: 'Create your Workday account for this company, then press Autofill on the application.' };
    fakeBackground({ job, info: { hasForm: true, gate: plan.gate }, frames: formPageFrames(plan), api: { suggest: () => ({ answers: [] }) } });
    render(<App handle={handle('form')} show={show()} />);
    await userEvent.click(await screen.findByRole('button', { name: /^Autofill$/ }));
    expect(await screen.findByRole('button', { name: /^Undo$/ })).toBeInTheDocument();
    expect(screen.queryByText(/Everything Wera can see is filled/)).not.toBeInTheDocument();
    expect(screen.queryByText('Completion')).not.toBeInTheDocument();
  });

  it('says what went wrong, and still fills what it can', async () => {
    const plan: PagePlan = {
      fields: [
        field('w1', 'First name', { purpose: 'first_name', value: 'Ada', source: 'details', group: 'details' }),
        // A question no other test asks: AI answers are kept for the page's life.
        field('w2', 'Years of Rust', { group: 'other' }),
      ],
      next: null, errors: 0,
    };
    const applied: FillItem[] = [];
    fakeBackground({
      job, info: { hasForm: true },
      frames: formPageFrames(plan, ({ items }) => applied.push(...items)),
      api: {
        resumeFile: () => {
          throw new Error('502 Bad Gateway');
        },
        suggest: () => {
          throw new Error('the AI service did not answer; try again');
        },
      },
    });
    render(<App handle={handle('form')} show={show()} />);
    await userEvent.click(await screen.findByRole('button', { name: /^Autofill$/ }));
    expect(await screen.findByText(/Couldn't load your resume, so Wera won't attach it/)).toBeInTheDocument();
    expect(await screen.findByText(/Wera's AI couldn't answer 1 field/, undefined, { timeout: 3000 })).toHaveTextContent(/did not answer/);
    expect(applied).toEqual([expect.objectContaining({ id: 'w1', value: 'Ada' })]);
  });

  it('fills when the toolbar shortcut asks', async () => {
    const { calls } = fakeBackground({
      job, info: { hasForm: true },
      frames: { scan: () => ({ fields: [], next: null, errors: 0 }), apply: () => [] },
    });
    const { rerender } = render(<App handle={handle('form')} show={show()} />);
    await screen.findByRole('button', { name: /^Autofill$/ });
    rerender(<App handle={handle('form')} show={show({ fills: 1 })} />);
    await waitFor(() => expect(calls.some((c) => c.name === 'scan')).toBe(true));
  });

  it('tailors the resume from a posting and shows the new fit score', async () => {
    let doc: unknown = null;
    const { calls } = fakeBackground({
      job,
      api: {
        jobResume: () => doc,
        jobKeywords: () => ({ keywords: [], coverage: { matched: [], missing: [], percent: 55 } }),
        tailorResume: () => {
          doc = { id: 2, job_id: job.id, coverage: { matched: [], missing: [], percent: 82 }, fit_score: { before: 70, after: 78 } };
          return { resume: doc, coverage_before: { matched: [], missing: [], percent: 55 } };
        },
      },
    });
    render(<App handle={handle('posting')} show={show()} />);
    await userEvent.click(await screen.findByRole('button', { name: /^Tailor$/ }));
    const line = await screen.findByLabelText('What the tailored resume scores');
    expect(line).toHaveTextContent('Fit7078');
    expect(line).toHaveTextContent('Keywords55%82%');
    expect(screen.getByText('Resume tailored for this job')).toBeInTheDocument();
    expect(calls.find((c) => c.name === 'tailorResume')?.args[0]).toBe(job.id);
  });

  it('shows what tailoring changed and previews the pages before they are attached (#275)', async () => {
    const doc = { id: 2, job_id: job.id, data: {}, layout: {}, fit: { one_page: true, summary: '' }, notes: ['Moved the Airflow pipeline work to the top'],
      coverage: { matched: ['python', 'airflow', 'sql'], missing: ['dbt'], percent: 75 }, fit_score: { before: 70, after: 78 } };
    const { calls } = fakeBackground({
      job,
      api: {
        jobResume: () => doc,
        jobKeywords: () => ({ keywords: [], coverage: { matched: ['python', 'sql'], missing: ['airflow', 'dbt'], percent: 50 } }),
        previewResume: () => ({ pages: ['<svg xmlns="http://www.w3.org/2000/svg"><text>Ada</text></svg>'], measure: { pages: 1, fill: 0.9 } }),
      },
    });
    render(<App handle={handle('posting')} show={show()} />);
    await userEvent.click(await screen.findByRole('button', { name: /What changed/ }));
    const changed = screen.getByLabelText('What tailoring changed');
    expect(changed).toHaveTextContent('Added keywordsairflow');
    expect(changed).toHaveTextContent('Still missingdbt');
    expect(changed).toHaveTextContent('Moved the Airflow pipeline work to the top');
    await userEvent.click(within(changed).getByRole('button', { name: /Preview the pages/ }));
    const page = await screen.findByRole('img', { name: 'Page 1 of the tailored resume' });
    expect(page.getAttribute('src')).toMatch(/^data:image\/svg\+xml;charset=utf-8,/);
    expect(calls.find((c) => c.name === 'previewResume')?.args[0]).toMatchObject({ id: 2 });
  });

  it('shows how the resume meets a job not in Wera yet, before it is saved', async () => {
    const { calls } = fakeBackground({
      job: null,
      info: { text: 'We run Go services on Kubernetes. '.repeat(10) },
      api: { postingKeywords: () => ({ keywords: ['go', 'kubernetes', 'rust'], coverage: { matched: ['go', 'kubernetes'], missing: ['rust'], percent: 67 } }) },
    });
    render(<App handle={handle('posting')} show={show()} />);
    await userEvent.click(await screen.findByRole('button', { name: /Quick look: your resume has 2 of the 3 skills named on this page/ }));
    expect(screen.getByRole('img', { name: '67% of the keywords' })).toBeInTheDocument();
    expect(screen.getByText('rust')).toBeInTheDocument();
    // A posting has Save for the fit score: no second button for it here.
    expect(screen.queryByRole('button', { name: /Get fit score/ })).toBeNull();
    expect(String(calls.find((c) => c.name === 'postingKeywords')?.args[0])).toContain('Kubernetes');
    expect(calls.some((c) => c.name === 'addJob')).toBe(false);
  });

  it('says a resume shows none of the keywords in words, not as a bare 0%', async () => {
    fakeBackground({
      job: null,
      info: { text: 'We sell design software to large companies. '.repeat(10) },
      api: { postingKeywords: () => ({ keywords: ['salesforce', 'negotiation', 'forecasting'], coverage: { matched: [], missing: ['salesforce', 'negotiation', 'forecasting'], percent: 0 } }) },
    });
    render(<App handle={handle('posting')} show={show()} />);
    expect(await screen.findByRole('button', { name: /Quick look: your resume shows none of the 3 skills named on this page yet/ })).toBeInTheDocument();
    expect(screen.queryByText(/0%/)).toBeNull();
  });

  it('gets the fit score from an application, where there is no Save button', async () => {
    const { calls } = fakeBackground({
      job: null,
      info: { hasForm: true, text: 'We run Go services on Kubernetes. '.repeat(10) },
      api: { postingKeywords: () => ({ keywords: ['go', 'kubernetes', 'rust'], coverage: { matched: ['go', 'kubernetes'], missing: ['rust'], percent: 67 } }) },
    });
    render(<App handle={handle('form')} show={show()} />);
    await userEvent.click(await screen.findByRole('button', { name: /Get fit score/ }));
    // Saved: the job's card shows its score and the way to it in Wera.
    expect(await screen.findByLabelText('fit 81')).toBeInTheDocument();
    expect(calls.find((c) => c.name === 'addJob')?.args[0]).toMatchObject({ company: 'Acme', title: 'SRE' });
    expect(screen.queryByRole('button', { name: /Get fit score/ })).toBeNull();
  });

  it('shows the job before sign-in: what it is and what it pays, then the way in', async () => {
    fakeBackground({ signedIn: false, info: { draft: { ...draft, salary: '$120,000 - $150,000 a year' } } });
    render(<App handle={handle('posting')} show={show()} />);
    expect(await screen.findByRole('heading', { name: 'SRE' })).toBeInTheDocument();
    expect(screen.getByText('Acme')).toBeInTheDocument();
    expect(await screen.findByTitle('The pay the posting states')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Sign in to see your fit and autofill' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Connect with Wera' })).toBeInTheDocument();
    // Nothing of an account's shows.
    expect(screen.queryByText('Open in Wera')).toBeNull();
    expect(screen.queryByRole('button', { name: /Autofill|Save to Wera/ })).toBeNull();
  });

  it('saves the pay the page states though its job data names none (#430)', async () => {
    const { calls } = fakeBackground({ job: null, info: { draft: { ...draft, salary: '', description: 'The annual base salary for this role is $235,000 - $376,000.' } } });
    render(<App handle={handle('posting')} show={show()} />);
    await userEvent.click(await screen.findByRole('button', { name: /Save to Wera/ }));
    await vi.waitFor(() => expect(calls.find((c) => c.name === 'addJob')).toBeTruthy());
    expect((calls.find((c) => c.name === 'addJob')!.args[0] as { salary: string }).salary).toMatch(/235/);
  });

  it('tells a new account with no resume where to add one, before Autofill (#395)', async () => {
    fakeBackground({ info: { hasForm: true }, api: { listResumes: () => [] } });
    render(<App handle={handle('form')} show={show()} />);
    expect(await screen.findByText(/None in your Wera yet/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Add your resume' })).toHaveAttribute('href', expect.stringMatching(/\/welcome$/));
  });

  it('says the server failed when Save fails there, rather than asking to type the job in (#426)', async () => {
    fakeBackground({ job: null, api: { addJob: () => { throw new Error('502 Bad Gateway'); } } });
    render(<App handle={handle('posting')} show={show()} />);
    await userEvent.click(await screen.findByRole('button', { name: /Save to Wera/ }));
    expect(await screen.findByText(/Couldn't save this job/)).toBeInTheDocument();
    expect(screen.queryByText(/couldn't read a job on this page/)).toBeNull();
    expect(screen.getByRole('button', { name: /Save to Wera/ })).toBeInTheDocument();
  });

  it('signed out on a page that holds no job, shows no job (#401)', async () => {
    fakeBackground({ signedIn: false, info: { draft: null, hasForm: false, jobLike: false } });
    render(<App handle={{ ...handle('posting'), kind: null, title: 'Example Domain', draft: null }} show={show({ opens: 1 })} />);
    expect(await screen.findByRole('heading', { name: 'Sign in to Wera' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Example Domain' })).toBeNull();
  });

  it('enters a pick the AI inferred from a list, marked to check, and keeps a yes or no for the user', async () => {
    const plan: PagePlan = {
      fields: [
        field('w1', 'How did you hear about us?', { kind: 'select', options: ['LinkedIn', 'Job board', 'Referral', 'Other'] }),
        field('w2', 'Do you have experience with Kotlin?', { kind: 'radio', options: ['Yes', 'No'] }),
        field('w3', 'Are you open to relocating?', { kind: 'select', options: ['Yes', 'No', 'Prefer not to say'] }),
      ],
      next: { id: 'n1', label: 'Submit', final: true }, errors: 0,
    };
    const applied: FillItem[] = [];
    const { scan, apply } = formPage(plan, ({ items }) => applied.push(...items));
    fakeBackground({
      job, info: { hasForm: true }, frames: { scan, apply },
      api: { suggest: () => ({ answers: [
        { id: 'w1', value: 'LinkedIn', confidence: 'low', why: 'the profile lists LinkedIn' },
        { id: 'w2', value: 'No', confidence: 'low', why: 'not on the resume' },
        { id: 'w3', value: 'Yes', confidence: 'low', why: 'a guess' },
      ] }) },
    });
    render(<App handle={handle('form')} show={show()} />);
    await userEvent.click(await screen.findByRole('button', { name: /^Autofill$/ }));
    await finished();
    // The list pick went in, flagged for the page to outline it; neither yes/no did.
    expect(applied).toEqual([expect.objectContaining({ id: 'w1', value: 'LinkedIn', check: true })]);
    expect(await screen.findByText('Wera chose "LinkedIn": check it')).toBeInTheDocument();
    expect(screen.getByText(/Needs you \(3\)/)).toBeInTheDocument();
    // The yes/no guesses are one click either way.
    await userEvent.click(within(screen.getByRole('group', { name: /Kotlin/ })).getByRole('button', { name: 'Yes' }));
    await waitFor(() => expect(applied.at(-1)).toMatchObject({ id: 'w2', value: 'Yes' }));
    expect(applied.at(-1)!.check).toBeUndefined();
  });

  it('stops a fill when asked: nothing more goes in, what went in stays, and Fill again carries on', async () => {
    const plan: PagePlan = {
      fields: [
        field('w1', 'First name', { purpose: 'first_name', value: 'Ada', source: 'details', group: 'details' }),
        field('w2', 'Years of Rust'),
      ],
      next: { id: 'n1', label: 'Submit', final: true }, errors: 0,
    };
    const applied: FillItem[] = [];
    const { scan, apply } = formPage(plan, ({ items }) => applied.push(...items));
    // The AI takes its time: the user stops while it thinks.
    let answer: (v: unknown) => void = () => {};
    const { calls } = fakeBackground({
      job, info: { hasForm: true }, frames: { scan, apply, stop: () => null },
      api: { suggest: () => new Promise((r) => { answer = r; }) },
    });
    render(<App handle={handle('form')} show={show()} />);
    await userEvent.click(await screen.findByRole('button', { name: /^Autofill$/ }));
    await screen.findByRole('button', { name: /Answering 1 question/ });
    await userEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(await screen.findByText(/^Stopped\./)).toBeInTheDocument();
    await finished();
    expect(screen.queryByRole('button', { name: 'Stop' })).toBeNull();
    expect(calls.some((c) => c.kind === 'frames' && c.name === 'stop')).toBe(true);
    // The answer that lands after Stop is not entered.
    await act(async () => answer({ answers: [{ id: 'w2', value: '4', confidence: 'high', why: 'resume' }] }));
    expect(applied.map((i) => i.id)).toEqual(['w1']);
    // Fill again carries on with what is left.
    await userEvent.click(screen.getByRole('button', { name: /Fill again/ }));
    await waitFor(() => expect(calls.filter((c) => c.name === 'suggest')).toHaveLength(2));
    await act(async () => answer({ answers: [{ id: 'w2', value: '4', confidence: 'high', why: 'resume' }] }));
    await waitFor(() => expect(applied.map((i) => i.id)).toEqual(['w1', 'w2']));
    await finished();
    expect(screen.queryByText(/^Stopped\./)).toBeNull();
  });

  it('ends its fill when the panel goes away, so it never fills the next form the page shows', async () => {
    const plan: PagePlan = { fields: [field('w1', 'Years of Elixir')], next: null, errors: 0 };
    const applied: FillItem[] = [];
    const { scan, apply } = formPage(plan, ({ items }) => applied.push(...items));
    let answer: (v: unknown) => void = () => {};
    fakeBackground({ job, info: { hasForm: true }, frames: { scan, apply, stop: () => null }, api: { suggest: () => new Promise((r) => { answer = r; }) } });
    const { unmount } = render(<App handle={handle('form')} show={show()} />);
    await userEvent.click(await screen.findByRole('button', { name: /^Autofill$/ }));
    await screen.findByRole('button', { name: /Answering 1 question/ });
    unmount();
    await act(async () => answer({ answers: [{ id: 'w1', value: '3', confidence: 'high', why: 'resume' }] }));
    await new Promise((r) => setTimeout(r, 50));
    expect(applied).toEqual([]);
  });

  it('settings: turns things off, and signs out', async () => {
    const { store } = fakeBackground({ job });
    render(<App handle={handle('posting')} show={show()} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Settings' }));
    await userEvent.click(screen.getByRole('switch', { name: /Draft open questions and cover letters/ }));
    await waitFor(() => expect(store['wera.settings']).toMatchObject({ aiQuestions: false }));
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(await screen.findByRole('link', { name: 'Connect with Wera' })).toBeInTheDocument();
  });

  it('switches to Autofill when a form appears on the same URL (wera:form-changed)', async () => {
    let hasForm = false;
    const { emit } = fakeBackground({ job, frames: { read: () => ({ url: draft.url, title: 'SRE at Acme', text: 'About', draft, hasForm }) } });
    render(<App handle={handle('posting')} show={show()} />);
    await screen.findByRole('button', { name: /Autofill this page/ });
    hasForm = true;
    emit({ type: 'wera:frame-event', frameId: 0, event: { type: 'wera:form-changed', fields: 4, step: true } });
    expect(await screen.findByRole('button', { name: /^Autofill$/ })).toBeInTheDocument();
  });

  it('lets the user open Autofill manually when form auto-detection misses a page', async () => {
    fakeBackground({ job, info: { hasForm: false } });
    render(<App handle={handle('posting')} show={show()} />);
    await userEvent.click(await screen.findByRole('button', { name: /Autofill this page/ }));
    expect(await screen.findByRole('button', { name: /^Autofill$/ })).toBeInTheDocument();
  });

  it('keeps Apply mounted across transient spinner refreshes and auto-continues on SPA navigation', async () => {
    let hasForm = true;
    let step = 1;
    const applied: string[] = [];
    const { emit } = fakeBackground({
      job,
      frames: {
        read: () => ({ url: draft.url, title: 'SRE at Acme', text: 'About', draft, hasForm }),
        scan: () => ({
          fields: [{ id: `f${step}`, label: `Email ${step}`, purpose: 'email', group: 'details', kind: 'text', required: true, options: [], current: applied.includes(`f${step}`) ? 'ada@example.com' : '', value: 'ada@example.com', source: 'details', note: '' }],
          next: { id: 'n1', label: 'Save and Continue', final: false },
          errors: 0,
          site: 'Workday',
        }),
        apply: ({ items }: ApplyRequest) => {
          applied.push(...items.map((i) => i.id));
          return items.map((i): FillResult => ({ id: i.id, label: '', purpose: null, status: 'filled', value: i.value, required: false }));
        },
      },
    });
    render(<App handle={handle('form')} show={show()} />);
    await userEvent.click(await screen.findByRole('button', { name: /^Autofill$/ }));
    expect(await screen.findByRole('button', { name: /Continue to the next page/ }, { timeout: 3000 })).toBeInTheDocument();
    expect(applied).toEqual(['f1']);
    // Workday navigates to the next step via SPA route change: auto-continue fills step 2 without unmounting Apply.
    step = 2;
    hasForm = true;
    emit({ type: 'wera:frame-event', frameId: 0, event: { type: 'wera:navigated', url: `${draft.url}/step-2` } });
    await waitFor(() => expect(applied).toContain('f2'), { timeout: 3000 });
  });

  it('remembers corrected question answers and offers to update changed details', async () => {
    const savedAnswers: unknown[] = [];
    const savedApplicant: unknown[] = [];
    const applied = new Map<string, string>();
    const { emit } = fakeBackground({
      job,
      api: {
        applicant: () => ({ applicant: { first_name: 'Ada', phone: '512 555 0100' }, saved: true, sources: {}, experience: [], education: [], skills: [] }),
        saveAnswers: (list: unknown) => {
          savedAnswers.push(list);
          return { saved: 1 };
        },
        saveApplicant: (a: unknown) => {
          savedApplicant.push(a);
          return { applicant: a, saved: true };
        },
      },
      frames: {
        scan: () => ({
          fields: [
            { id: 'f1', label: 'Phone', purpose: 'phone', group: 'details', kind: 'text', required: true, options: [], current: applied.get('f1') ?? '', value: '512 555 0100', source: 'details', note: '' },
            { id: 'f2', label: 'Favorite tool', purpose: 'question', group: 'questions', kind: 'text', required: false, options: [], current: applied.get('f2') ?? '', value: 'Docker', source: 'saved', note: '' },
          ],
          next: null,
          errors: 0,
        }),
        apply: ({ items }: ApplyRequest) => items.map((i): FillResult => {
          applied.set(i.id, i.value);
          return { id: i.id, label: i.label ?? '', purpose: null, status: 'filled', value: i.value, required: false };
        }),
      },
    });
    render(<App handle={handle('form')} show={show()} />);
    await userEvent.click(await screen.findByRole('button', { name: /^Autofill$/ }));
    await screen.findByRole('button', { name: /^Fill again$/ }, { timeout: 3000 });

    // Correct a question answer: saved automatically for next time.
    emit({ type: 'wera:frame-event', frameId: 0, event: { type: 'wera:field-changed', id: 'f2', value: 'Terraform' } });
    await waitFor(() => expect(savedAnswers).toContainEqual([expect.objectContaining({ question: 'Favorite tool', answer: 'Terraform' })]));

    // Correct a detail: offers to update Wera details, and updates when the user agrees.
    emit({ type: 'wera:frame-event', frameId: 0, event: { type: 'wera:field-changed', id: 'f1', value: '512 555 9999' } });
    expect(await screen.findByText(/Update your Wera details\?/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /^Update$/ }));
    await waitFor(() => expect(savedApplicant).toContainEqual(expect.objectContaining({ phone: '512 555 9999' })));
  });

  it('lets the user switch between resumes and re-attaches the chosen file', async () => {
    const attachedFiles: string[] = [];
    const applied = new Map<string, string>();
    fakeBackground({
      job,
      api: {
        listResumes: () => [
          { id: 1, title: 'Main Resume', job_id: null },
          { id: 2, title: 'Backend Resume', job_id: 42, fit_score: { before: 75, after: 88 } },
        ],
        resumeFile: () => ({ id: 1, name: 'main.pdf', base64: 'QQ==', kind: 'base' }),
        resumeFileById: (id: number) => ({ id, name: id === 2 ? 'backend.pdf' : 'main.pdf', base64: 'Qg==', kind: id === 2 ? 'tailored' : 'base' }),
      },
      frames: {
        scan: () => ({
          fields: [
            { id: 'r1', label: 'Resume', purpose: 'resume', group: 'documents', kind: 'file', required: true, options: [], current: applied.get('r1') ?? '', value: '__resume__', source: 'resume', note: 'main.pdf' },
          ],
          next: null,
          errors: 0,
        }),
        apply: ({ items, resume }: ApplyRequest) => {
          if (resume) attachedFiles.push(resume.name);
          return items.map((i): FillResult => {
            applied.set(i.id, resume?.name ?? i.value);
            return { id: i.id, label: 'Resume', purpose: 'resume', status: 'filled', value: resume?.name ?? '', required: true };
          });
        },
      },
    });
    render(<App handle={handle('form')} show={show()} />);
    await userEvent.click(await screen.findByRole('button', { name: /^Autofill$/ }));
    await screen.findByRole('button', { name: /^Fill again$/ }, { timeout: 3000 });
    expect(attachedFiles).toEqual(['main.pdf']);

    const picker = await screen.findByLabelText('Choose resume');
    await userEvent.selectOptions(picker, '2');
    await waitFor(() => expect(attachedFiles).toEqual(['main.pdf', 'backend.pdf']));
    expect(await screen.findByText('88')).toBeInTheDocument();
  });
});

describe('AI answers that cannot be right', () => {
  it('after the site confirms an application, says "Job applied", then leaves the page', async () => {
    fakeBackground();
    const sent = { state: 'marked' as const, job: { id: 9, title: 'SRE', company: 'Acme', status: 'applied' }, previous: 'saved' };
    const { container } = render(<App handle={{ ...handle('form'), submitted: sent }} show={show()} />);
    expect(await screen.findByRole('status', { name: 'Job applied' })).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Wera' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByRole('status', { name: 'Job applied' })).toBeNull();
    expect(container).toBeEmptyDOMElement();
  });

  it('undo after applying keeps Wera on the page, back to where the job was', async () => {
    const { calls } = fakeBackground({ job, api: { setStatus: (id: number, status: string) => ({ ...job, id, application_status: status }) } });
    const sent = { state: 'marked' as const, job: { id: job.id, title: 'SRE', company: 'Acme', status: 'applied' }, previous: 'saved' };
    render(<App handle={{ ...handle('form'), submitted: sent }} show={show()} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Undo' }));
    await userEvent.click(await screen.findByRole('button', { name: 'OK' }));
    expect(await screen.findByRole('dialog', { name: 'Wera' })).toBeInTheDocument();
    expect(calls.find((c) => c.name === 'setStatus')?.args).toEqual([job.id, 'saved']);
    expect(screen.queryByText(/Marked as applied/)).toBeNull();
  });

  it('a LinkedIn box only takes a LinkedIn address', async () => {
    const { fitsPurpose } = await import('./rows');
    expect(fitsPurpose('linkedin', 'https://rendercv.com')).toBe(false);
    expect(fitsPurpose('linkedin', 'https://www.linkedin.com/in/ada')).toBe(true);
    expect(fitsPurpose('github', 'https://github.com/ada')).toBe(true);
    expect(fitsPurpose('email', 'ada at example')).toBe(false);
    expect(fitsPurpose('phone', '555')).toBe(false);
    expect(fitsPurpose('question', 'anything')).toBe(true);
  });
});

describe('adding a job by hand (#316)', () => {
  const notAJob = (): PageHandle => ({ kind: null, title: '', company: '', draft: null, submitted: null, canApply: false, subscribe: () => () => {} });

  it('offers the form on a page that is not a posting, without asking the AI', async () => {
    const { calls } = fakeBackground({ info: { hasForm: false, draft: null, jobLike: false, text: 'Inbox. A recruiter wrote to you.' } });
    render(<App handle={notAJob()} show={show({ opens: 1 })} />);
    await userEvent.click(await screen.findByRole('button', { name: /Add a job by hand/ }));
    const form = await screen.findByRole('form', { name: 'Add a job' });
    expect(form).toHaveTextContent("Wera couldn't read a job on this page");
    expect(within(form).getByLabelText('Job title')).toHaveValue('');
    expect(within(form).getByLabelText('Description')).toHaveValue('');
    expect(form).toHaveTextContent("Wera can't score your fit without it");
    await userEvent.type(within(form).getByLabelText('Job title'), 'Charge Nurse');
    await userEvent.type(within(form).getByLabelText('Company'), 'Mercy Health');
    await userEvent.selectOptions(within(form).getByLabelText('Work mode'), 'onsite');
    await userEvent.selectOptions(within(form).getByLabelText('Type'), 'Part-time');
    await userEvent.type(within(form).getByLabelText('Description'), 'Night shifts on the cardiac floor.');
    await userEvent.click(within(form).getByRole('button', { name: /Save to Wera/ }));
    await waitFor(() => expect(calls.find((c) => c.name === 'addJob')?.args[0]).toMatchObject({
      title: 'Charge Nurse', company: 'Mercy Health', work_mode: 'onsite', employment_type: 'Part-time',
      description: 'Night shifts on the cardiac floor.', url: location.href, source: 'manual',
    }));
    expect(calls.some((c) => c.name === 'extract')).toBe(false);
  });

  it('opens from the right-click menu with the selected text and link', async () => {
    const { calls } = fakeBackground({ info: { hasForm: false, draft: null, jobLike: false, text: '' } });
    render(<App handle={notAJob()} show={show({ adds: 1, addText: 'We need a Data Engineer to build pipelines.', addUrl: 'https://careers.example.com/jobs/7' })} />);
    const form = await screen.findByRole('form', { name: 'Add a job' });
    expect(within(form).getByLabelText('Description')).toHaveValue('We need a Data Engineer to build pipelines.');
    expect(within(form).getByLabelText('Job link')).toHaveValue('https://careers.example.com/jobs/7');
    // A link that is not a web address is refused before anything is sent.
    await userEvent.clear(within(form).getByLabelText('Job link'));
    await userEvent.type(within(form).getByLabelText('Job link'), 'careers page');
    await userEvent.type(within(form).getByLabelText('Job title'), 'Data Engineer');
    await userEvent.type(within(form).getByLabelText('Company'), 'Orbital');
    await userEvent.click(within(form).getByRole('button', { name: /Save to Wera/ }));
    expect(await within(form).findByText(/Add the job's web address/)).toBeInTheDocument();
    expect(calls.some((c) => c.name === 'addJob')).toBe(false);
    await userEvent.click(within(form).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('form', { name: 'Add a job' })).toBeNull();
  });

  it("sends where the page's Apply button leads, to find the company's job board", async () => {
    const { calls } = fakeBackground({ info: { hasForm: false, draft, applyUrl: 'https://job-boards.greenhouse.io/acme/jobs/1' } });
    render(<App handle={handle('posting')} show={show()} />);
    await userEvent.click(await screen.findByRole('button', { name: /Save to Wera/ }));
    await waitFor(() => expect(calls.find((c) => c.name === 'addJob')?.args[0]).toMatchObject({ company: 'Acme', apply_url: 'https://job-boards.greenhouse.io/acme/jobs/1' }));
  });
});
