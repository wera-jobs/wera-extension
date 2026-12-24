import { afterEach, describe, expect, it, vi } from 'vitest';
import type { WeraJob } from '../shared/api';
import type { JobDraft } from '../shared/types';
import { handleJobRequest, signedInApi } from './jobs';

const base: WeraJob = {
  id: 9, company: 'Acme', title: 'SRE', url: 'https://jobs.example/acme/1', location_raw: null, location_summary: null, stage: 'scored',
  fit_score: 81, estimated_score: null, verdict: 'strong', reason: null, sponsorship: null, skills_matched: null, skills_missing: null,
  application_status: 'saved', source: 'greenhouse', autofilled_at: null,
};
const draft: JobDraft = { url: 'https://jobs.example/acme/2', company: 'Acme', title: 'Data Engineer', location: '', work_mode: '', employment_type: '', department: '', salary: '', industry: '', description: 'x', source: 'page-data' };

/** chrome.* for the background, and a fake Wera API behind fetch. */
function setup(opts: { signedIn?: boolean; found?: WeraJob | null; autoApplied?: boolean; closeTab?: boolean; settings?: Record<string, unknown> } = {}) {
  const local: Record<string, unknown> = opts.signedIn === false ? {} : { 'wera.session': { server: 'https://w.example', token: 't', user: { id: 1 } } };
  if (opts.settings) local['wera.settings'] = opts.settings;
  else if (opts.autoApplied === false || opts.closeTab) local['wera.settings'] = { autoApplied: opts.autoApplied ?? true, closeTabAfterApply: !!opts.closeTab };
  const session: Record<string, unknown> = {};
  const area = (data: Record<string, unknown>) => ({
    get: vi.fn(async (k: string | string[]) => Object.fromEntries((Array.isArray(k) ? k : [k]).filter((x) => x in data).map((x) => [x, data[x]]))),
    set: vi.fn(async (o: Record<string, unknown>) => void Object.assign(data, o)),
    remove: vi.fn(async (k: string) => void delete data[k]),
  });
  const broadcast = vi.fn(async () => {});
  const toTab = vi.fn(async () => {});
  vi.stubGlobal('chrome', {
    storage: { local: area(local), session: area(session) },
    runtime: { sendMessage: broadcast },
    tabs: { sendMessage: toTab, query: vi.fn(async () => []) },
  });
  let job = opts.found === undefined ? { ...base } : opts.found;
  const calls: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
    const path = url.replace('https://w.example', '');
    calls.push(`${init.method ?? 'GET'} ${path.replace(/\?.*/, '')}`);
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
    if (path === '/api/ext/jobs/lookup-batch') {
      const { urls } = JSON.parse(init.body as string) as { urls: string[] };
      return json({ jobs: urls.map((u) => (job && u === job.url ? job : null)) });
    }
    if (path.startsWith('/api/ext/jobs/lookup')) return json({ job });
    if (path === '/api/ext/jobs') {
      job = { ...base, id: 12, title: draft.title };
      return json(job, 201);
    }
    if (/^\/api\/jobs\/\d+\/application$/.test(path)) {
      const { status } = JSON.parse(init.body as string) as { status: string };
      job = { ...(job ?? base), application_status: status };
      return json(job);
    }
    if (/^\/api\/jobs\/\d+$/.test(path)) return job ? json(job) : json({ error: 'not found' }, 404);
    return json({ error: 'unexpected' }, 500);
  }));
  return { calls, broadcast, toTab, session };
}

afterEach(() => vi.unstubAllGlobals());

const TAB = 3;
const URL1 = 'https://jobs.example/acme/1';

describe('job requests in the background', () => {
  it('notes what the tab showed, without looking the job up (the panel does)', async () => {
    const { calls, session } = setup();
    expect(await handleJobRequest({ type: 'wera:job-seen', kind: 'form', draft: null }, TAB, URL1)).toBe(true);
    expect(calls).toEqual([]);
    expect(session['wera.tabPages']).toMatchObject({ [TAB]: { formAt: expect.any(Number) } });
  });

  it('marks an active autofill flow as continuing when the user clicks the site Next button', async () => {
    const { session } = setup();
    session['wera.flows'] = { [TAB]: { runId: 5, host: 'jobs.example', jobId: 9, pages: 1, continuing: false, at: Date.now() } };
    expect(await handleJobRequest({ type: 'wera:job-continuing' }, TAB, `${URL1}/apply`)).toBe(true);
    expect((session['wera.flows'] as Record<number, { continuing: boolean; pages: number }>)[TAB]).toMatchObject({ continuing: true, pages: 2 });
  });

  it('knows an application by the posting that led to it, and remembers the job a panel saved', async () => {
    setup();
    // Only the posting's address is in Wera: the form page finds its job through the page it came from.
    const lookups = fetch as unknown as ReturnType<typeof vi.fn<(url: string) => Promise<Response>>>;
    lookups.mockImplementation((url) => Promise.resolve(new Response(JSON.stringify(url.includes(encodeURIComponent(URL1)) ? { job: base } : { job: null }), { status: 200 })));
    const apply = 'https://jobs.example/acme/1/apply';
    expect(await handleJobRequest({ type: 'wera:job-resolve', url: apply, title: '', referrer: URL1 }, TAB, apply)).toMatchObject({ id: 9 });
    // A page from another site is no evidence.
    expect(await handleJobRequest({ type: 'wera:job-resolve', url: 'https://other.example/x', title: '', referrer: URL1 }, 4, 'https://other.example/x')).toBeNull();
    // The panel saved a job on tab 5: the tab's next page on that site is for it.
    await handleJobRequest({ type: 'wera:job-remember', jobId: 9 }, 5, 'https://jobs.example/acme/2');
    lookups.mockImplementation((url) => Promise.resolve(new Response(JSON.stringify(url.includes('/api/jobs/9') ? base : { job: null }), { status: 200 })));
    expect(await handleJobRequest({ type: 'wera:job-resolve', url: 'https://jobs.example/acme/2/apply', title: '' }, 5, 'https://jobs.example/acme/2/apply')).toMatchObject({ id: 9 });
  });

  it('never takes a second posting on the same site for the first one (#440)', async () => {
    const { calls } = setup();
    const known = 'https://boards.greenhouse.io/acme/jobs/1';
    const other = 'https://boards.greenhouse.io/acme/jobs/2';
    const jobA = { ...base, url: known, title: 'Backend Engineer' };
    const real = fetch;
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      if (url.includes('/lookup?')) return new Response(JSON.stringify({ job: url.includes(encodeURIComponent(known)) ? jobA : null }), { status: 200 });
      if (/\/api\/jobs\/9$/.test(url)) return new Response(JSON.stringify(jobA), { status: 200 });
      return real(url, init);
    }));
    const resolve = (url: string, title: string, posting = true) => handleJobRequest({ type: 'wera:job-resolve', url, title, posting }, TAB, url);
    expect(await resolve(known, 'Backend Engineer')).toMatchObject({ id: 9 });
    // A form step's heading is no other posting.
    expect(await resolve('https://boards.greenhouse.io/acme/apply', 'Work history', false)).toMatchObject({ id: 9 });
    expect(await resolve('https://boards.greenhouse.io/acme/roles/designer', 'Product Designer')).toBeNull();
    expect(await resolve(known, 'Backend Engineer')).toMatchObject({ id: 9 });
    expect(await resolve(other, 'Backend Engineer')).toBeNull();
    // Its confirmation adds or asks about the second job; the first stays as it was.
    await handleJobRequest({ type: 'wera:job-seen', kind: 'form', draft: null }, TAB, other);
    expect(await handleJobRequest({ type: 'wera:job-submitted', url: 'https://boards.greenhouse.io/acme/thanks' }, TAB, other)).toMatchObject({ state: 'unknown' });
    expect(calls.some((c) => c.startsWith('PUT'))).toBe(false);
  });

  it('marks the job applied when the site confirms an application it showed the form for', async () => {
    const { calls, toTab } = setup();
    await handleJobRequest({ type: 'wera:job-seen', kind: 'form', draft: null }, TAB, `${URL1}/apply`);
    const r = await handleJobRequest({ type: 'wera:job-submitted', url: `${URL1}/thanks` }, TAB, `${URL1}/thanks`);
    expect(r).toMatchObject({ state: 'marked', previous: 'saved', job: { id: 9, status: 'applied' } });
    expect(calls).toContain('PUT /api/jobs/9/application');
    // The tab's Wera panel hears it (in the top frame).
    expect(toTab).toHaveBeenCalledWith(TAB, expect.objectContaining({ type: 'wera:job-changed', applied: true }), { frameId: 0 });
    // Once is enough: the same confirmation again leaves it.
    expect(await handleJobRequest({ type: 'wera:job-submitted', url: `${URL1}/thanks` }, TAB, `${URL1}/thanks`)).toEqual({ state: 'off' });
  });

  it('leaves pages that merely say "thank you for applying", and jobs already further on', async () => {
    setup();
    expect(await handleJobRequest({ type: 'wera:job-submitted', url: URL1 }, TAB, URL1)).toEqual({ state: 'off' });
    setup({ found: { ...base, application_status: 'interviewing' } });
    await handleJobRequest({ type: 'wera:job-seen', kind: 'form', draft: null }, TAB, URL1);
    expect(await handleJobRequest({ type: 'wera:job-submitted', url: URL1 }, TAB, URL1)).toMatchObject({ state: 'already' });
    setup({ autoApplied: false });
    await handleJobRequest({ type: 'wera:job-seen', kind: 'form', draft: null }, TAB, URL1);
    expect(await handleJobRequest({ type: 'wera:job-submitted', url: URL1 }, TAB, URL1)).toEqual({ state: 'off' });
  });

  it('offers to add a job Wera does not have as applied, from the posting the tab showed', async () => {
    setup({ found: null });
    await handleJobRequest({ type: 'wera:job-seen', kind: 'posting', draft }, TAB, draft.url);
    await handleJobRequest({ type: 'wera:job-seen', kind: 'form', draft: null }, TAB, `${draft.url}/apply`);
    expect(await handleJobRequest({ type: 'wera:job-submitted', url: `${draft.url}/done` }, TAB, `${draft.url}/done`))
      .toEqual({ state: 'unknown', draft: { title: 'Data Engineer', company: 'Acme' }, close: false });
  });

  it('ignores "thank you for applying" on another site, such as a mail inbox', async () => {
    const { calls } = setup();
    await handleJobRequest({ type: 'wera:job-seen', kind: 'form', draft: null }, TAB, `${URL1}/apply`);
    const inbox = 'https://mail.google.com/mail/u/0/';
    expect(await handleJobRequest({ type: 'wera:job-submitted', url: inbox }, TAB, inbox)).toEqual({ state: 'off' });
    expect(calls).toEqual([]);
    // Another page of the same site (a subdomain) is the same application.
    const done = 'https://careers.jobs.example/done';
    expect(await handleJobRequest({ type: 'wera:job-submitted', url: done }, TAB, done)).toMatchObject({ state: 'marked' });
  });

  it('asks to close the tab when the user turned that on and just sent the application, adding a job Wera lacked', async () => {
    const { calls } = setup({ found: null, closeTab: true });
    await handleJobRequest({ type: 'wera:job-seen', kind: 'form', draft }, TAB, `${draft.url}/apply`);
    await handleJobRequest({ type: 'wera:job-sending' }, TAB, `${draft.url}/apply`);
    expect(await handleJobRequest({ type: 'wera:job-submitted', url: `${draft.url}/thanks` }, TAB, `${draft.url}/thanks`))
      .toMatchObject({ state: 'marked', added: true, previous: null, close: true, job: { id: 12, status: 'applied' } });
    expect(calls).toContain('POST /api/ext/jobs');
  });

  it('keeps the tab by default (even with the old setting that was on for everyone), or when the user did not just click Submit', async () => {
    setup({ settings: { autoApplied: true, closeAfterApply: true } });
    await handleJobRequest({ type: 'wera:job-seen', kind: 'form', draft: null }, TAB, `${URL1}/apply`);
    await handleJobRequest({ type: 'wera:job-sending' }, TAB, `${URL1}/apply`);
    expect(await handleJobRequest({ type: 'wera:job-submitted', url: `${URL1}/thanks` }, TAB, `${URL1}/thanks`)).toMatchObject({ state: 'marked', close: false });
    setup({ closeTab: true });
    await handleJobRequest({ type: 'wera:job-seen', kind: 'form', draft: null }, TAB, `${URL1}/apply`);
    expect(await handleJobRequest({ type: 'wera:job-submitted', url: `${URL1}/thanks` }, TAB, `${URL1}/thanks`)).toMatchObject({ state: 'marked', close: false });
  });

  it('tells the top frame when a form embedded from an ATS confirms', async () => {
    const { toTab } = setup();
    const page = 'https://acme.example/careers/sre';
    await handleJobRequest({ type: 'wera:job-seen', kind: 'form', draft: null }, TAB, page);
    const frame = 'https://boards.greenhouse.io/embed/job_app/confirmation';
    expect(await handleJobRequest({ type: 'wera:job-submitted', url: frame }, TAB, page, 2)).toMatchObject({ state: 'marked' });
    expect(toTab).toHaveBeenCalledWith(TAB, expect.objectContaining({ type: 'wera:job-confirmed', reply: expect.objectContaining({ state: 'marked' }) }), { frameId: 0 });
  });

  it('remembers answers from a form the user moved on from: new ones only, with the posting\'s company', async () => {
    setup();
    await handleJobRequest({ type: 'wera:job-seen', kind: 'posting', draft }, TAB, draft.url);
    let saved: { question: string; answer: string; company: string }[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
      const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200, headers: { 'Content-Type': 'application/json' } });
      if (url.endsWith('/api/applicant/answers') && init.method === 'PUT') {
        saved = (JSON.parse(init.body as string) as { answers: typeof saved }).answers;
        return json({ answers: saved });
      }
      if (url.endsWith('/api/applicant/answers')) return json({ answers: [{ id: 1, question: 'Favorite tool?', answer: 'Go', kind: 'text', company: '', updated_at: '' }] });
      return json({});
    }));
    const n = await handleJobRequest({ type: 'wera:job-learn', entries: [], answers: [
      { question: 'Favorite tool?', answer: 'Go', kind: 'text', company: '' },
      { question: 'How did you hear about us?', answer: 'A friend', kind: 'choice', company: '' },
    ] }, TAB, URL1);
    expect(n).toEqual([]);
    expect(saved).toEqual([{ question: 'How did you hear about us?', answer: 'A friend', kind: 'choice', company: 'Acme' }]);
  });

  it('learns details the profile lacks from a form the user moved on from, and keeps the rest', async () => {
    setup();
    let saved: Record<string, string> | null = null;
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
      const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200, headers: { 'Content-Type': 'application/json' } });
      if (url.endsWith('/api/applicant') && init.method === 'PUT') {
        saved = JSON.parse(init.body as string) as Record<string, string>;
        return json({ applicant: saved, saved: true });
      }
      if (url.endsWith('/api/applicant')) return json({ applicant: { first_name: 'Ada', gender: '', race: 'White', veteran: '', phone: '' }, saved: true });
      return json({});
    }));
    const keys = await handleJobRequest({ type: 'wera:job-learn', entries: [
      { purpose: 'gender', value: 'Woman' }, { purpose: 'race', value: 'Asian' }, { purpose: 'veteran', value: 'I am on active duty' }, { purpose: 'phone', value: '512 555 0142' },
    ] }, TAB, URL1);
    // Self-identification is never learned from a form (#303).
    expect(keys).toEqual(['phone']);
    expect(saved).toMatchObject({ first_name: 'Ada', gender: '', race: 'White', veteran: '', phone: '512 555 0142' });
    expect((chrome.storage.session.remove as ReturnType<typeof vi.fn>).mock.calls).toContainEqual(['wera.profileCache']);
  });

  it('learns nothing, details or answers, with Remember my answers off (#303)', async () => {
    setup({ settings: { learn: false } });
    const calls: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
      calls.push(`${init.method ?? 'GET'} ${url}`);
      return new Response(JSON.stringify({ applicant: { first_name: 'Ada', phone: '' }, saved: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }));
    const keys = await handleJobRequest({ type: 'wera:job-learn', entries: [{ purpose: 'phone', value: '512 555 0142' }],
      answers: [{ question: 'Why us?', answer: 'Robots', kind: 'text', company: '' }] }, TAB, URL1);
    expect(keys).toEqual([]);
    expect(calls.filter((c) => !c.startsWith('GET'))).toEqual([]);
  });

  it('keeps job context across cross-origin Apply redirects to an ATS matching the company or role', async () => {
    setup();
    const lookups = fetch as unknown as ReturnType<typeof vi.fn<(url: string) => Promise<Response>>>;
    lookups.mockImplementation((url) => Promise.resolve(new Response(JSON.stringify(url.includes(encodeURIComponent(URL1)) ? { job: base } : { job: null }), { status: 200 })));
    const workdayUrl = 'https://acme.wd5.myworkdayjobs.com/en-US/Careers/job/SRE/apply';
    expect(await handleJobRequest({ type: 'wera:job-resolve', url: workdayUrl, title: 'SRE - Acme', referrer: URL1 }, 8, workdayUrl)).toMatchObject({ id: 9 });
  });

  it('never takes another company\'s job from the tab that opened this one (#424)', async () => {
    setup();
    const lookups = fetch as unknown as ReturnType<typeof vi.fn<(url: string) => Promise<Response>>>;
    const kpmg = { ...base, company: 'KPMG', title: 'Data Scientist- Associate' };
    lookups.mockImplementation((url) => Promise.resolve(new Response(JSON.stringify(url.includes(encodeURIComponent(URL1)) ? { job: kpmg } : { job: null }), { status: 200 })));
    const builtin = 'https://builtin.com/job/data-scientist-open-level/13656041';
    // A job board page with a similar title and its own company: not KPMG's job.
    expect(await handleJobRequest({ type: 'wera:job-resolve', url: builtin, title: 'Data Scientist (Open Level)', referrer: URL1, company: 'Formation Bio' }, 9, builtin)).toBeNull();
    // A similar title alone, off an applicant system: not enough either.
    expect(await handleJobRequest({ type: 'wera:job-resolve', url: builtin, title: 'Data Scientist (Open Level)', referrer: URL1 }, 10, builtin)).toBeNull();
    // On an applicant system the similar title still carries the job over (#198).
    const ats = 'https://boards.greenhouse.io/kpmgjobs/jobs/1';
    expect(await handleJobRequest({ type: 'wera:job-resolve', url: ats, title: 'Data Scientist Associate', referrer: URL1 }, 11, ats)).toMatchObject({ id: 9 });
  });

  it('badges a board\'s cards from one lookup: score, tracker status, sponsorship and early', async () => {
    const { calls } = setup({ found: { ...base, url: 'https://acme.example/careers/7', fit_score: 81, application_status: 'applied', sponsorship: 'yes', early: true } });
    const items = [
      { key: 'a', url: 'https://acme.example/careers/7', title: 'SRE', company: 'Acme', text: '' },
      { key: 'b', url: 'https://other.example/1', title: 'Ops', company: 'Other', text: '' },
    ];
    const out = await handleJobRequest({ type: 'wera:job-badges', items }, TAB, 'https://www.linkedin.com/jobs/search/', 0) as { key: string }[];
    expect(out.find((r) => r.key === 'a')).toMatchObject({ score: 81, status: 'applied', sponsors: true, early: true, source: 'wera' });
    expect(out.find((r) => r.key === 'b')).toMatchObject({ source: null });
    expect(calls.filter((c) => c.startsWith('POST /api/ext/jobs/lookup-batch'))).toHaveLength(1);
    expect(calls.some((c) => c.startsWith('GET /api/ext/jobs/lookup'))).toBe(false);
  });
});

describe('a key the server no longer takes (#394)', () => {
  it('signs this browser out on the first 401, but not on a wrong password', async () => {
    setup();
    const local = (chrome.storage.local as unknown as { get: (k: string) => Promise<Record<string, unknown>> });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'current password is wrong' }), { status: 401 })));
    await (await signedInApi())!.me().catch(() => {});
    await new Promise((r) => setTimeout(r, 10));
    expect(await local.get('wera.session')).toHaveProperty('wera.session');
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'this extension was disconnected; sign in again' }), { status: 401 })));
    await (await signedInApi())!.me().catch(() => {});
    await new Promise((r) => setTimeout(r, 10));
    expect(await local.get('wera.session')).toEqual({});
  });
});
