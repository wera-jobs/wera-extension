// What the Dec 24 hands-on run of 60 live applications found, on the markup it was found on.
import { JSDOM } from 'jsdom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { classify } from './classify';
import { collectFields } from './fields';
import { matchOption } from './match';
import { applyItems, planForm } from './plan';
import { gateOf } from './gate';
import { rememberBefore, revert } from './undo';
import { formatFor } from './values';
import { readWorkableJob } from './sites/workable';
import type { Profile } from '../shared/types';

const me = {
  name: 'Alex Example', first_name: 'Alex', last_name: 'Example', email: 'alex@example.com', phone: '+1 214-555-0142',
  address: '1234 Elm Street', city: 'Dallas', state: 'TX', postal_code: '75201', country: 'United States', citizenship: 'United States',
  authorized_to_work: 'yes', needs_sponsorship: 'no', visa_status: 'F-1 OPT', languages: 'English', start_date: '2027-06-01', gpa: '3.72',
  experience: [{ company: 'Example Airlines', title: 'Data Scientist', start: '2023-02', end: '', highlights: [] }, { company: 'Ejemplo Retail', title: 'Analyst', start: '2020-01', end: '2022-12', highlights: [] }],
  education: [{ school: 'Example State University', degree: 'Master of Science', major: 'Statistics', start: '2021-08', end: '2023-05' }],
} as unknown as Profile;

const show = (html: string) => {
  document.body.innerHTML = html;
  return collectFields(document);
};
const plan = (html: string, opts = {}) => {
  document.body.innerHTML = html;
  return planForm(document, me, opts).fields;
};
const docAt = (url: string, html: string) => new JSDOM(`<!doctype html>${html}`, { url }).window.document;
const planAt = (url: string, html: string) => planForm(docAt(url, html), me).fields;

afterEach(() => {
  document.body.innerHTML = '';
});

describe('Ashby', () => {
  const yesNo = `<div class="_fieldEntry"><label class="_heading _required_f7cvd_91" for="q1">Are you authorized to work in the United States?</label>
    <div class="_yesno"><button type="button">Yes</button><button type="button">No</button><input type="checkbox" tabindex="-1" name="q1" style="display:none"></div></div>`;
  it('sees Yes/No buttons that keep a hidden checkbox beside them, and answers', () => {
    const f = plan(yesNo).find((x) => /authorized/.test(x.label));
    expect(f).toMatchObject({ kind: 'buttons', purpose: 'authorized_to_work', value: 'Yes', required: true });
  });
  it('reads a label styled as required, and not one that says it is not', () => {
    const fs = show('<div><label class="_label _required_x1" for="a">Team</label><input id="a"></div><div><label class="_label not-required" for="b">Hobby</label><input id="b"></div>');
    expect(fs.map((f) => f.required)).toEqual([true, false]);
  });
});

describe('questions that only mention an employer or a name', () => {
  it('asks work rights under "Employment Questions", never a past employer (Lever)', () => {
    const fs = plan('<h4>Employment Questions</h4><div><label for="a">Are you legally authorized to work in the United States for any company?</label><select id="a"><option value="">Select...</option><option>Yes</option><option>No</option></select></div>');
    expect(fs[0]).toMatchObject({ purpose: 'authorized_to_work', value: 'Yes' });
    expect(fs[0]!.entry).toBeUndefined();
  });
  it('does not answer "Name one area you would like to improve" with the name', () => {
    for (const l of ['Name one area you would like to improve or are working to improve.', 'Name your top strengths', 'Name of your university']) {
      expect(classify(show(`<label for="a">${l}</label><input id="a">`)[0]!)).not.toBe('full_name');
    }
    for (const l of ['Name', 'Your full name', 'Name of applicant']) expect(classify(show(`<label for="a">${l}</label><input id="a">`)[0]!)).toBe('full_name');
  });
});

describe('Greenhouse employment block', () => {
  it('takes its start year from the job, not from when the person can start', () => {
    const fs = planAt('https://job-boards.greenhouse.io/acme/jobs/1', '<div class="employment--container"><label for="company-name-0">Company name</label><input id="company-name-0"><label for="title-0">Title</label><input id="title-0"><label for="start-date-year-0">Start date year</label><input id="start-date-year-0"></div>');
    expect(fs.map((f) => [f.purpose, f.value])).toEqual([['exp_company', 'Example Airlines'], ['exp_title', 'Data Scientist'], ['exp_start', '2023']]);
  });
});

describe('Breezy', () => {
  it('reads its date boxes by the text before them, not their "Company" placeholder', () => {
    const li = '<li><input placeholder="Company"><input placeholder="Title"><span>Start date</span><input type="date" placeholder="Company"><span>End date</span><input type="date" placeholder="Company"></li>';
    const fs = planAt('https://acme.breezy.hr/p/1/apply', `<div><h2>Experience</h2><ul>${li}${li}</ul></div>`);
    expect(fs.map((f) => `${f.entry} ${f.purpose} ${f.value}`)).toEqual([
      '0 exp_company Example Airlines', '0 exp_title Data Scientist', '0 exp_start 2023-02-01', '0 exp_end ',
      '1 exp_company Ejemplo Retail', '1 exp_title Analyst', '1 exp_start 2020-01-01', '1 exp_end 2022-12-01',
    ]);
  });
});

describe('JazzHR', () => {
  it('treats "-- No answer --" as unanswered', () => {
    const f = plan('<label for="a">Are you legally authorized to work in the United States?</label><select id="a"><option value="resumator_no_selection">-- No answer --</option><option>Yes</option><option>No</option></select>')[0];
    expect(f).toMatchObject({ current: '', value: 'Yes' });
  });
});

describe('phones and pickers', () => {
  const box = (country: string) => `<label for="p">Phone</label><div class="iti"><button type="button" class="iti__selected-country" aria-haspopup="dialog" aria-label="Change country, selected ${country}"></button><input id="p" type="tel"></div>`;
  it('types the whole number when the picker shows another country (Teamtailor)', () => {
    expect(plan(box('Sweden (+46)'))[0]!.value).toBe('+1 214 555 0142');
    expect(plan(box('United States (+1)'))[0]!.value).toBe('2145550142');
  });
});

describe('language level', () => {
  it('is not answered with the list of languages (Personio)', () => {
    const f = show('<label for="a">Please indicate your German language proficiency level using the CEFR scale</label><select id="a"><option value="">Select</option><option>A1 (Beginner)</option><option>B1 (Intermediate)</option><option>C1 (Advanced)</option><option>C2 (Mastery)</option></select>')[0]!;
    expect(classify(f)).toBeNull();
  });
});

describe('sliders', () => {
  it('do not count their starting number as an answer', () => {
    const f = plan('<label for="a">How would you rate your proficiency in Figma?</label><input id="a" type="range" min="1" max="5" value="1" required>')[0];
    expect(f).toMatchObject({ current: '', options: ['1', '2', '3', '4', '5'], required: true });
  });
});

describe('whole address, visa, dates', () => {
  it('writes the whole address where one box asks for all of it', () => {
    const l = 'Please provide your full home address, including city, state & zip code';
    for (const box of ['<textarea id="a"></textarea>', '<input id="a">']) {
      expect(plan(`<label for="a">${l}</label>${box}`)[0]!.value).toMatch(/1234 Elm Street.*Dallas.*75201/s);
    }
    expect(classify(show('<label for="a">Email address</label><input id="a">')[0]!)).toBe('email');
  });
  it('finds OPT among the visa choices, never CPT', () => {
    const opts = ['US Citizen', 'F-1 Student – CPT (Curricular Practical Training)', 'F-1 Student – OPT (Optional Practical Training)', 'H-1B'].map((label) => ({ label, value: label }));
    expect(matchOption(opts, 'F-1 OPT', 'visa_status')?.label).toContain('OPT (Optional');
    expect(matchOption(opts, 'H1B', 'visa_status')?.label).toBe('H-1B');
  });
  it('shapes an ISO date to the box, whatever the box is for', () => {
    document.body.innerHTML = '<input id="a" placeholder="MM/DD/YYYY">';
    expect(formatFor(document.querySelector('input')!, '2027-01-15', null)).toBe('01/15/2027');
  });
});

describe('Workable', () => {
  const page = '<span data-ui="job-workplace">Hybrid</span><h1 data-ui="job-title">Project Manager</h1><div data-ui="job-location">Almelo, Overijssel, Netherlands</div>';
  it('reads where the job is, so work rights abroad are left to the person', () => {
    const doc = docAt('https://apply.workable.com/acme/j/1/apply/', `<title>Project Manager - Acme Power - Application</title>${page}`);
    expect(readWorkableJob(doc, 'https://apply.workable.com/acme/j/1/apply/')).toMatchObject({ title: 'Project Manager', company: 'Acme Power', location: 'Almelo, Overijssel, Netherlands', work_mode: 'hybrid' });
  });
  it("replaces the city the site guessed, keeps an address the person typed", () => {
    const addr = (v: string) => planAt('https://apply.workable.com/acme/j/1/apply/', `<label for="address">Address</label><input id="address" name="address" value="${v}">`)[0]!;
    expect(addr('Fort Worth, United States of America').current).toBe('');
    expect(addr('9 Oak Ave, Austin').current).toBe('9 Oak Ave, Austin');
  });
});

describe('dropdowns', () => {
  const list = (html = '') => `${html}<label id="l">Gender</label><div id="t" role="combobox" aria-labelledby="l" aria-haspopup="listbox" aria-expanded="false" tabindex="0">Select</div>`;
  const wire = (closeFirst: number) => {
    const t = document.querySelector<HTMLElement>('#t')!;
    let opened = 0;
    t.addEventListener('click', () => {
      opened++;
      t.setAttribute('aria-expanded', 'true');
      const again = opened <= closeFirst;
      if (again) {
        setTimeout(() => t.setAttribute('aria-expanded', 'false'), 5);
        return;
      }
      const ul = document.createElement('ul');
      ul.setAttribute('role', 'listbox');
      ul.innerHTML = '<li role="option">Female</li><li role="option">Male</li>';
      ul.querySelectorAll('li').forEach((li) => li.addEventListener('click', () => { t.textContent = li.textContent; ul.remove(); t.setAttribute('aria-expanded', 'false'); }));
      document.body.append(ul);
    });
    return () => opened;
  };
  it('opens one again that the page shut at once (Rippling)', async () => {
    document.body.innerHTML = list();
    const opened = wire(1);
    const f = collectFields(document)[0]!;
    const [r] = await applyItems(document, [{ id: f.id, value: 'Female', label: f.label }]);
    expect(r).toMatchObject({ status: 'filled', value: 'Female' });
    expect(opened()).toBe(2);
  });
  it('never sends Escape inside a popup: it would close the application with it (bunq)', async () => {
    document.body.innerHTML = `<div role="dialog">${list()}</div>`;
    wire(0);
    const esc = vi.fn();
    document.addEventListener('keydown', esc);
    const f = collectFields(document)[0]!;
    await applyItems(document, [{ id: f.id, value: 'Zebra', label: f.label }]);
    document.removeEventListener('keydown', esc);
    expect(esc.mock.calls.filter(([e]) => (e as KeyboardEvent).key === 'Escape')).toHaveLength(0);
  });
});

describe('a form rebuilt while filling', () => {
  it('waits for the field to come back and fills it', async () => {
    document.body.innerHTML = '<div id="r"><label for="a">City</label><input id="a"></div>';
    const f = collectFields(document)[0]!;
    document.querySelector('#r')!.innerHTML = '';
    setTimeout(() => (document.querySelector('#r')!.innerHTML = '<label for="b">City</label><input id="b">'), 300);
    const [r] = await applyItems(document, [{ id: f.id, value: 'Dallas', label: 'City' }]);
    expect(r!.status).toBe('filled');
    expect(document.querySelector<HTMLInputElement>('#b')!.value).toBe('Dallas');
  });
});

describe('Paylocity', () => {
  const url = 'https://recruiting.paylocity.com/Recruiting/Jobs/Apply/1';
  const input = (id: string, label: string, more = '') => `<div><label for="${id}">${label}</label><input id="${id}" ${more}></div>`;
  it('puts each part of the address in its own box, and leaves the employer address alone', () => {
    const parts = (p: string) => input(`${p}-address-1`, 'Address Line 1') + input(`${p}-city`, 'City') + input(`${p}-county`, 'County') + input(`${p}-zip`, 'Zip Code');
    const fs = planAt(url, parts('public-site-address') + input('workHistory.companyName.0', '') + input('workHistory.companyUrl.0', 'Company Website') + parts('public-candidate-work-history-address-0'));
    expect(fs.map((f) => f.value)).toEqual(['1234 Elm Street', 'Dallas', '', '75201', 'Example Airlines', '', '', '', '', '']);
    expect(fs.slice(5).every((f) => f.leave)).toBe(true);
  });
});

describe('date boxes with a calendar', () => {
  it('opens one that drops what is typed, and gives it an ISO date once it turns native', async () => {
    document.body.innerHTML = '<label for="a">Available to start</label><input id="a" placeholder="MM/DD/YYYY">';
    const el = document.querySelector('input')!;
    let open = false;
    el.addEventListener('click', () => {
      open = true;
      el.type = 'date';
    });
    el.addEventListener('input', () => {
      if (!open) el.value = '';
    });
    const f = collectFields(document)[0]!;
    const [r] = await applyItems(document, [{ id: f.id, value: '2027-01-15', label: f.label }]);
    expect(r!.status).toBe('filled');
    expect(el.value).toBe('2027-01-15');
  });
});

describe('phone', () => {
  it('keeps the country code when the only select near it is a question about a country (Personio)', () => {
    const f = plan('<div><div><label for="p">Phone</label><input id="p" name="phone"></div><div><label for="s">Do you have the legal right to work in the country where this job is located?</label><select id="s"><option>Yes</option><option>No</option></select></div></div>')[0]!;
    expect(f.value).toBe('+1 214-555-0142');
  });
});

describe('job blocks redrawn while filling', () => {
  it("never puts one job's title in another job's block", async () => {
    const block = '<li><label>Company<input></label><label>Title<input></label></li>';
    document.body.innerHTML = `<h2>Work experience</h2><ul>${block}${block}</ul>`;
    const titles = planForm(document, me).fields.filter((f) => f.purpose === 'exp_title');
    expect(titles.map((f) => f.entry)).toEqual([0, 1]);
    // The page redraws with only the first block.
    document.querySelector('ul')!.innerHTML = block;
    const [r] = await applyItems(document, [{ id: titles[1]!.id, value: 'Analyst', label: 'Title', kind: 'text', entry: 1 }]);
    expect(r!.status).toBe('review');
    expect([...document.querySelectorAll('input')].map((i) => i.value)).toEqual(['', '']);
  });
  it('types only the street in "Address Line 1" that suggests nothing', async () => {
    document.body.innerHTML = '<label for="a">Address Line 1</label><input id="a" role="combobox" aria-autocomplete="list">';
    const f = collectFields(document)[0]!;
    const [r] = await applyItems(document, [{ id: f.id, value: '1234 Elm Street, Dallas, Texas 75201 || Dallas, TX', label: f.label }]);
    expect(r).toMatchObject({ status: 'filled', value: '1234 Elm Street' });
  });
});

describe('third round of live forms', () => {
  const box = (g: string, i: number, t: string) => `<div><span><input type="checkbox" id="${g}-${i}" name="${t}"></span><label for="${g}-${i}">${t}</label></div>`;
  const ticks = (g: string, title: string, opts: string[]) => `<fieldset><label for="${g}">${title}</label>${opts.map((t, i) => box(g, i, t)).join('')}</fieldset>`;
  it('keeps each question of tick boxes whole when "Prefer not to answer" repeats (Ashby)', () => {
    document.body.innerHTML = ticks('a', 'Race / Ethnicity (Optional)', ['Asian', 'Hispanic or Latino', 'White', 'Prefer not to answer'])
      + ticks('b', 'Veteran Status (Optional)', ['Yes, I am a Veteran', 'No, I am not a Veteran', 'Prefer not to answer']);
    const fields = planForm(document, { ...me, race: 'Asian', veteran: 'I am not a protected veteran' }).fields;
    expect(fields.map((f) => [f.kind, f.purpose, f.value])).toEqual([['checkboxes', 'race', 'Asian'], ['checkboxes', 'veteran', 'No, I am not a Veteran']]);
  });
  const pick = (options: string[], value: string, purpose: Parameters<typeof matchOption>[2]) => matchOption(options.map((label) => ({ label, value: label })), value, purpose)?.label ?? null;
  const statuses = ['I hold a TN visa, or I am a Canadian Citizen eligible for a TN1A visa', 'I am an Australian citizen and eligible for an E-3 visa', 'I am a U.S. citizen or permanent resident (Green Card holder)', 'I currently hold an H-1B visa', 'I currently hold OPT and will require H-1B sponsorship in the future', 'I am not currently authorized to work in the U.S.'];
  it('answers a work rights question from a list of statuses', () => {
    expect(pick(statuses, 'yes || U.S. citizen', 'authorized_to_work')).toBe(statuses[2]);
    expect(pick(statuses.slice(0, 2), 'yes || U.S. citizen', 'authorized_to_work')).toBeNull();
    expect(pick(['Citizen', 'Visa'], 'U.S. citizen', 'visa_status')).toBe('Citizen');
    expect(pick(statuses, 'yes || F-1 OPT', 'authorized_to_work')).toBe(statuses[4]);
    expect(pick(statuses, 'no || U.S. citizen', 'needs_sponsorship')).toBe(statuses[2]);
    expect(pick(['Yes', 'No'], 'yes || F-1 OPT', 'authorized_to_work')).toBe('Yes');
  });
  it('takes no trade title for a degree', () => {
    expect(pick(['Certified Master Groomer', 'DVM', 'Other'], 'Master of Science', 'edu_degree')).toBeNull();
    expect(pick(['Bachelor’s Degree', 'Master’s Degree'], 'Master of Science', 'edu_degree')).toBe('Master’s Degree');
    expect(pick(['Bachelor', 'Master'], 'Master of Science', 'edu_degree')).toBe('Master');
  });
  it('takes no recruiter for LinkedIn', () => {
    expect(pick(['A recruiter contacted me (LinkedIn message)', 'Job posting (LinkedIn, Indeed)', 'Other'], 'LinkedIn', 'how_heard')).toBe('Job posting (LinkedIn, Indeed)');
  });
  const purposeOf = (html: string) => { document.body.innerHTML = html; return planForm(document, me).fields[0]?.purpose; };
  it('reads these questions', () => {
    const sel = (l: string) => `<label for="q">${l}</label><select id="q"><option value="">Select...</option><option>Yes</option><option>No</option></select>`;
    expect(purposeOf(sel('Are you legally eligible for employment in the United States?'))).toBe('authorized_to_work');
    expect(purposeOf(sel('Will you now or in the future require Acme, Inc. to file a petition or application for employment - based status on your behalf to begin or continue employment?'))).toBe('needs_sponsorship');
    expect(purposeOf('<label for="q">Select the currency for your salary expectation.</label><select id="q"><option value="">Select...</option><option>USD</option><option>EUR</option></select>')).not.toBe('salary_expectation');
    expect(purposeOf('<label for="q">What is the town, city, or borough that you reside (or plan to reside during employment with Acme)?</label><textarea id="q"></textarea>')).toBe('city');
    expect(purposeOf('<h3>Education</h3><label for="q">What is your highest level of completed education?</label><select id="q"><option value="">Select...</option><option>Bachelor’s</option><option>Master’s</option></select>')).toBe('degree');
  });
  it('knows a cover letter upload that says "Please attach"', () => {
    document.body.innerHTML = '<div><div>Please attach your cover letter.</div><a><span>Upload file</span><input type="file" name="cards[1][field0]"></a></div>';
    expect(planForm(document, me).fields[0]).toMatchObject({ purpose: 'cover_letter' });
  });
  it('names the country code picker beside a phone box (Rippling)', () => {
    document.body.innerHTML = '<div data-testid="phone_number-code"><input role="combobox" placeholder="Search" aria-label="Search" aria-required="true" value="+1 US"></div>';
    expect(planForm(document, me).fields[0]).toMatchObject({ purpose: 'phone_code', label: 'Country code' });
  });
});

describe('forms of other systems', () => {
  it('reads a question from radios with no name and no group (Gem)', () => {
    const q = (t: string, id: string) => `<div><div><span>${t}<span> *</span></span></div><div><div><div><input id="${id}1" type="radio"><label for="${id}1">Yes</label></div><div><input id="${id}2" type="radio"><label for="${id}2">No</label></div></div></div></div>`;
    document.body.innerHTML = `<div><div><span>First name</span><div><input type="text"></div></div>${q('Are you authorized to work in the US?', 'a')}${q('Do you have 3+ years of Go?', 'b')}</div>`;
    const fields = planForm(document, me).fields.filter((f) => f.kind === 'radio');
    expect(fields.map((f) => [f.label, f.required, f.options])).toEqual([['Are you authorized to work in the US?', true, ['Yes', 'No']], ['Do you have 3+ years of Go?', true, ['Yes', 'No']]]);
  });
  it('reads a label tied by its own id, and "-None-" as no answer (Zoho Recruit)', () => {
    document.body.innerHTML = `<div><label id="crc-label-rec-form_7001"><span>First Name</span></label><div><input type="text" name="rec-form_7001"></div></div><div><label id="l2">Source</label><button aria-haspopup="listbox" aria-labelledby="l2">-None-</button></div>`;
    const fields = planForm(document, me).fields;
    expect(fields.find((f) => f.kind === 'text')).toMatchObject({ purpose: 'first_name', value: me.first_name });
    expect(fields.find((f) => f.kind === 'listbox')?.current).toBe('');
  });
  it('does not take a job search box for a step of the application (Pinpoint)', () => {
    document.body.innerHTML = '<h1>Careers</h1><form><label for="s">Location</label><input id="s" type="text" placeholder="Search..."></form><button>Accept</button>';
    expect(gateOf(document)).toBeNull();
  });
  it('leaves an upload for letter and resume in one file', () => {
    document.body.innerHTML = '<label for="f">Please submit your cover letter and your resume as a single PDF document.</label><input id="f" type="file">';
    expect(planForm(document, me, { coverLetter: true, resumeName: 'r.pdf' }).fields[0]).toMatchObject({ value: '', note: expect.stringContaining('one file') });
  });
  it('gives the full preferred name and the country when asked', () => {
    document.body.innerHTML = '<label for="a">What is your preferred name? (first and last)</label><input id="a"><label for="b">Which Country and City are you primarily based in?</label><input id="b">';
    const [name, place] = planForm(document, { ...me, city: 'Dallas', state: 'TX', country: 'United States' }).fields;
    expect(name!.value).toBe(`${me.first_name} ${me.last_name}`);
    expect(place!.value).toMatch(/^Dallas.*United States$/);
  });
});

describe('undo', () => {
  it("empties a react-select through its clear button", async () => {
    document.body.innerHTML = '<label for="q">Authorized?</label><div class="select__control"><div class="select__value-container"><div class="select__single-value">Yes</div><div><input class="select__input" id="q" role="combobox" aria-autocomplete="list"></div></div><div><button type="button" aria-label="Clear selections">x</button></div></div>';
    const shown = document.querySelector('.select__single-value')!;
    document.querySelector('button')!.addEventListener('click', () => { shown.textContent = ''; });
    const f = collectFields(document)[0]!;
    shown.textContent = '';
    rememberBefore(f, '');
    shown.textContent = 'Yes';
    expect(await revert(document, [f.id])).toMatchObject([{ ok: true }]);
    expect(shown.textContent).toBe('');
  });
});
