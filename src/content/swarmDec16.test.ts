// Fixes from the Dec 16 extension test swarm (headed Chromium on live forms).
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { matchOption } from './match';
import { formatFor } from './values';
import { readLeverJob } from './sites/lever';
import { readBreezyJob } from './sites/ats';
import { jobCountry } from './places';
import { planForm } from './plan';
import type { Profile } from '../shared/types';
import { boardList, jobSummary, ownApplicationForm, pageKind, plainCompany } from './detect';
import { classify } from './classify';
import { collectFields } from './fields';
import type { Option } from './fields';

const opts = (...labels: string[]): Option[] => labels.map((label) => ({ label, value: label }));

describe('UK ethnicity lists (#407)', () => {
  const monzo = opts(
    'Asian or Asian British: Bangladeshi', 'Asian or Asian British: Chinese', 'Asian or Asian British: Indian',
    'White: English, Welsh, Scottish, Northern Irish or British', 'White: Irish', 'Black or Black British: African', 'Black or Black British: Caribbean',
    'Prefer not to say',
  );
  it('picks no specific background the user never gave', () => {
    expect(matchOption(monzo, 'Asian', 'race')).toBeNull();
    expect(matchOption(monzo, 'White', 'race')).toBeNull();
    expect(matchOption(monzo, 'Black or African American', 'race')).toBeNull();
  });
  it('still picks the one broad option, and US lists as before', () => {
    expect(matchOption(opts('Asian', 'Asian or Asian British: Indian', 'White'), 'Asian', 'race')?.label).toBe('Asian');
    expect(matchOption(opts('White (Not Hispanic or Latino)', 'Asian (Not Hispanic or Latino)', 'Black or African American'), 'Asian', 'race')?.label).toBe('Asian (Not Hispanic or Latino)');
  });
});

describe('"I identify as: Cisgender / Transgender" (#409)', () => {
  it('reads the question from its choices and answers no with cisgender', () => {
    document.body.innerHTML = '<label for="f">I identify as:</label><select id="f"><option value="">Select</option><option>Cisgender</option><option>Transgender</option><option>I prefer not to answer</option></select>';
    expect(classify(collectFields(document)[0]!)).toBe('transgender');
    const o = opts('Cisgender', 'Transgender', 'I prefer not to answer');
    expect(matchOption(o, 'no', 'transgender')?.label).toBe('Cisgender');
    expect(matchOption(o, 'yes', 'transgender')?.label).toBe('Transgender');
    expect(matchOption(opts('Yes', 'No'), 'no', 'transgender')?.label).toBe('No');
  });
});

describe('a date format written in the label (#408)', () => {
  it("fills Today's Date (MM/DD/YY Format) in that order", () => {
    document.body.innerHTML = `<label for="t">Today's Date (MM/DD/YY Format)</label><input id="t">
      <label for="u">Start date (DD.MM.YYYY)</label><input id="u">
      <label for="v">Available from</label><input id="v" placeholder="MM/YYYY">
      <label for="w">Date</label><input id="w">`;
    const el = (id: string) => document.getElementById(id) as HTMLInputElement;
    expect(formatFor(el('t'), '2026-12-16', 'today')).toBe('12/16/26');
    expect(formatFor(el('u'), '2027-01-05', 'start_date')).toBe('05.01.2027');
    expect(formatFor(el('v'), '2027-01-05', 'start_date')).toBe('01/2027');
    expect(formatFor(el('w'), '2026-12-16', 'today')).toBe('2026-12-16');
  });
});

describe('Workable Yes/No questions (#417)', () => {
  it('collects radios hidden from screen readers inside a drawn radio', () => {
    document.body.innerHTML = `<fieldset role="radiogroup"><legend>Are you eligible to work in the country you are applying?</legend>
      <div role="radio"><label><input type="radio" aria-hidden="true" tabindex="-1" name="CA_10628" value="true">YES</label></div>
      <div role="radio"><label><input type="radio" aria-hidden="true" tabindex="-1" name="CA_10628" value="false">NO</label></div></fieldset>`;
    const f = collectFields(document);
    expect(f).toHaveLength(1);
    expect(f[0]!.kind).toBe('radio');
    expect(f[0]!.options.map((o) => o.label)).toEqual(['YES', 'NO']);
    expect(classify(f[0]!)).toBe('authorized_to_work');
  });
  it('still skips radios whose drawn face is hidden', () => {
    document.body.innerHTML = `<div aria-hidden="true"><div role="radio"><label><input type="radio" aria-hidden="true" name="x" value="1">A</label></div></div>`;
    expect(collectFields(document)).toHaveLength(0);
  });
});

describe('Lever postings (#411)', () => {
  it('reads the heading, company and place on an /apply page', () => {
    const url = 'https://jobs.lever.co/palantir/ab7e3425-81d5-4705-a7b5-cd60c8a45cdb/apply';
    const doc = new JSDOM(`<title>Palantir Technologies - Backend Software Engineer - Application Development</title>`, { url }).window.document;
    doc.body.innerHTML = `<div class="posting-header"><div class="posting-headline"><h2>Backend Software Engineer - Application Development</h2>
      <div class="posting-categories"><div class="posting-category location">New York, NY</div><div class="posting-category department">Dev /</div>
      <div class="posting-category commitment">Full-time /</div><div class="posting-category workplaceTypes">Hybrid</div></div></div></div>
      <div class="section-wrapper"><form id="application-form"><input name="name"></form></div>`;
    const d = readLeverJob(doc, url)!;
    expect(d).toMatchObject({ title: 'Backend Software Engineer - Application Development', company: 'Palantir Technologies', location: 'New York, NY', work_mode: 'hybrid', employment_type: 'full_time', department: 'Dev' });
  });
});

describe('reading the company and the page (#413, #415, #428)', () => {
  const at = (url: string, html: string) => new JSDOM(`<!doctype html>${html}`, { url }).window.document;

  it('treats a company job list as no job and no form (#413)', () => {
    expect(boardList('https://jobs.ashbyhq.com/ramp')).toBe(true);
    expect(boardList('https://jobs.ashbyhq.com/modal/')).toBe(true);
    expect(boardList('https://jobs.lever.co/palantir')).toBe(true);
    expect(boardList('https://jobs.ashbyhq.com/ramp/1c8a3b3e-0000-4000-8000-000000000000')).toBe(false);
    expect(boardList('https://jobs.ashbyhq.com/ramp/1c8a3b3e-0000-4000-8000-000000000000/application')).toBe(false);
    expect(boardList('https://boards.greenhouse.io/embed/job_app')).toBe(false);
    const doc = at('https://jobs.ashbyhq.com/ramp', `<title>Ramp</title><h1>Open Positions (186)</h1>
      <label for="d">Department</label><select id="d"><option>Data (0)</option></select>
      <label for="l">Location</label><select id="l"><option>Remote (US) (0)</option></select>
      <label for="t">Location Type</label><select id="t"><option>Remote (0)</option></select>`);
    expect(ownApplicationForm(doc)).toBe(false);
    expect(pageKind(doc)).toBeNull();
  });

  it('reads the company of a SmartRecruiters one-click link (#415)', () => {
    const doc = at('https://jobs.smartrecruiters.com/oneclick-ui/company/DevotedHealth/publication/0153ae07-285b-47ea-a3aa-13cd4820ef6a?dcr_ci=DevotedHealth', '<title>Apply</title><h1>Full Time Nurse Practitioner</h1>');
    expect(jobSummary(doc).company).toBe('Devoted Health');
  });

  it('drops "Careers at" from a careers site name (#428)', () => {
    expect(plainCompany('Careers at Airbnb')).toBe('Airbnb');
    expect(plainCompany('Acme Careers')).toBe('Acme');
    expect(plainCompany('Jobs at Figma')).toBe('Figma');
    expect(plainCompany('Careerbuilder')).toBe('Careerbuilder');
    const doc = at('https://careers.airbnb.com/positions/7662244', `<title>Senior Data Scientist, Guest &amp; Host - Careers at Airbnb</title>
      <meta property="og:site_name" content="Careers at Airbnb"><h1>Senior Data Scientist, Guest &amp; Host</h1>`);
    expect(jobSummary(doc)).toEqual({ title: 'Senior Data Scientist, Guest & Host', company: 'Airbnb' });
  });
});

describe('work rights for a job abroad (#404, #414)', () => {
  it('knows the country of a city alone, and of a title naming one', () => {
    expect(jobCountry('Munich')).toBe('Germany');
    expect(jobCountry('In-Office | Senior Engineer - London, UK')).toBe('United Kingdom');
    expect(jobCountry('London')).toBe('United Kingdom');
    expect(jobCountry('Paris, TX')).toBe('');
    expect(jobCountry('Dallas, Texas')).toBe('');
    expect(jobCountry('New York, NY | Backend Engineer')).toBe('');
    expect(jobCountry('Munich | Outside the US: Munich, Germany')).toBe('Germany');
  });

  it('leaves work rights in Germany to a US citizen when the job says only Munich', () => {
    document.body.innerHTML = `<label for="w">Do you currently have the legal right to work in the country where this job is located?</label>
      <select id="w"><option value="">Select</option><option>Yes</option><option>No</option></select>`;
    const me = { first_name: 'Alex', country: 'United States', citizenship: 'United States', authorized_to_work: 'yes', needs_sponsorship: 'no' } as unknown as Profile;
    const there = planForm(document, me, { jobLocation: 'Munich' }).fields[0]!;
    expect(there.value).toBe('');
    expect(there.abroad).toBe(true);
    expect(planForm(document, me, { jobLocation: 'Dallas, TX' }).fields[0]!.value).toBe('Yes');
  });
});

describe('a place list (#406)', () => {
  it('takes the state as a fallback only as itself, never a town named for it', () => {
    const value = 'Dallas, TX || Texas || United States';
    expect(matchOption(opts('Texas City, Texas, United States', 'Texas, United States'), value, 'location')?.label).toBe('Texas, United States');
    expect(matchOption(opts('Texas City, Texas, United States'), value, 'location')).toBeNull();
    expect(matchOption(opts('Texas City, Texas, United States', 'Dallas, Texas, United States'), value, 'location')?.label).toBe('Dallas, Texas, United States');
  });
});

describe('a phone box showing its picker default (#418)', () => {
  it('fills the whole number over a lone dial code', () => {
    document.body.innerHTML = `<div class="iti"><div class="iti__flag-container"><div class="iti__selected-flag" title="Netherlands: +31"></div></div>
      <label for="p">Phone number</label><input id="p" type="tel" value="+31"></div>`;
    const me = { first_name: 'Alex', phone: '214 555 0147', country: 'United States' } as unknown as Profile;
    const f = planForm(document, me).fields.find((x) => x.purpose === 'phone')!;
    expect(f.current).toBe('+31');
    expect(f.value).toBe('+1 214 555 0147');
  });
});

describe('Personio required marks (#423)', () => {
  it('reads a field as required from a "*" hidden from screen readers', () => {
    document.body.innerHTML = `<label for="e">Email<span aria-hidden="true">*</span><span class="sr-only"> (required)</span></label><input id="e" type="email">
      <label for="p">Phone</label><input id="p" type="tel">`;
    const [email, phone] = collectFields(document);
    expect(email).toMatchObject({ label: 'Email', required: true });
    expect(phone).toMatchObject({ label: 'Phone', required: false });
  });
});

describe('Breezy postings (#422)', () => {
  it('reads the job from the banner, not the company heading', () => {
    const url = 'https://breezy.breezy.hr/p/088ac6d52139-open-position';
    const doc = new JSDOM(`<!doctype html><title>Open Position at MS Breezy Trial</title><body>
      <div class="header"><a class="brand" href="/"><h1>MS Breezy Trial</h1></a></div>
      <div class="banner"><h1>Open Position</h1><ul class="meta"><li class="location"><span>New York, NY</span></li>
      <li class="type"><span class="polygot">Contract</span></li><li class="salary-range"><span>$1 – $5 / hr</span></li></ul></div>
      <div class="description"><p>About the role.</p></div></body>`, { url }).window.document;
    expect(readBreezyJob(doc, url)).toMatchObject({ title: 'Open Position', company: 'MS Breezy Trial', location: 'New York, NY', employment_type: 'contract', salary: '$1 – $5 / hr' });
    expect(jobSummary(doc)).toEqual({ title: 'Open Position', company: 'MS Breezy Trial' });
  });
});
