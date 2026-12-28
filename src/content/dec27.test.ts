// Found in the December 27 review: answers that were false, or missing.
import { JSDOM } from 'jsdom';
import { beforeEach, describe, expect, it } from 'vitest';
import { payFromText } from '../shared/facts';
import { startHasPassed } from '../shared/dates';
import type { Profile } from '../shared/types';
import { derivedAnswer } from './derived';
import { pageKind } from './detect';
import { countryAnswer, countriesIn, countryIn, jobCountry } from './places';
import { planForm } from './plan';
import { rememberBefore, resetUndo, revert } from './undo';
import { collectFields } from './fields';
import { parseDate, valueFor } from './values';

const me = {
  city: 'Santa Fe', state: 'NM', country: 'United States', years_experience: '6', authorized_to_work: 'yes', needs_sponsorship: 'no',
  experience: [{ company: 'Amazon Web Services', title: 'Engineer', start: '2020-01', end: '', current: true }],
  education: [{ school: 'State', degree: "Bachelor's", level: 'bachelor', major: 'Biology', start: '2014', end: '2018', gpa: '' }],
} as unknown as Profile;
const ans = (q: string, a: Profile = me) => derivedAnswer(q, a)?.value ?? null;

describe('years that are not years of work (#486)', () => {
  it.each([
    'Are you at least 21 years of age?',
    'Have you lived in the US for at least 10 years?',
    "Do you have a valid driver's license held for at least 10 years?",
    'Do you have at least 10 years of driving experience?',
    'Has it been more than 7 years since your last conviction?',
    'Are you able to commit to a minimum of 7 years?',
    'Have you been sober for at least 7 years?',
    'Are you willing to work here for at least 8 years?',
  ])('%s is left alone', (q) => expect(ans(q)).toBeNull());
  it('still settles years of experience', () => {
    expect(ans('Do you have at least 10 years of professional experience?')).toBe('No');
    expect(ans('Have you worked in sales for at least 8 years?')).toBe('No');
    expect(ans('Do you have at least 5 years of work experience?')).toBe('Yes');
  });
  it('reads "18+" as the age question', () => {
    document.body.innerHTML = '<form><label>Are you 18+?<select><option></option><option>Yes</option><option>No</option></select></label></form>';
    expect(planForm(document, { ...me, over_18: 'yes' }).fields[0]?.purpose).toBe('over_18');
  });
});

describe('words that share a degree\'s name (#487)', () => {
  it.each([
    'Are you a current associate of Walmart?',
    'Have you ever been a store associate?',
    'Are you a certified Scrum Master?',
    'Do you have experience mentoring associate engineers?',
    'Have you graduated from a coding bootcamp?',
    'Are you currently enrolled in Medicare?',
  ])('%s is left alone', (q) => expect(ans(q)).toBeNull());
  it.each([
    ["Do you have an Associate's degree?", 'Yes'],
    ['Do you have an associate degree or higher?', 'Yes'],
    ["Do you have a Master's degree?", 'No'],
    ['Do you have a Master of Science?', 'No'],
    ['Have you graduated from college?', 'Yes'],
    ['Are you currently enrolled in a degree program?', 'No'],
  ])('%s is %s', (q, want) => expect(ans(q)).toBe(want));
});

describe('places with a country in their name (#488)', () => {
  it('reads each place for what it is', () => {
    expect(countriesIn('Are you located in New Mexico?')).toEqual([]);
    expect(countriesIn('Relocate to New England?')).toEqual([]);
    expect(countryIn('Work in British Columbia')).toBe('Canada');
    expect(countryIn('Belfast, Northern Ireland')).toBe('United Kingdom');
    expect(countriesIn('Peru, Indiana')).toEqual([]);
    expect(countryIn('Mexico City, Mexico')).toBe('Mexico');
    expect(countryIn('Lima, Peru')).toBe('Peru');
  });
  it.each([
    ['Albuquerque, New Mexico', ''], ['London, Ontario', 'Canada'], ['London, ON', 'Canada'], ['Ontario, CA', ''], ['Manchester NH', ''],
    ['Manchester, NH', ''], ['Munich, DE', 'Germany'], ['Bogota, CO', 'Colombia'], ['Paris, TX', ''], ['London', 'United Kingdom'], ['Vancouver, BC', 'Canada'],
    ['Vancouver, WA', ''], ['Austin, TX', ''],
  ])('%s is in "%s"', (place, want) => expect(jobCountry(place)).toBe(want));
  it('answers for someone who lives in New Mexico', () => {
    expect(ans('Are you located in New Mexico?')).toBe('Yes');
    document.body.innerHTML = '<form><label>Are you authorized to work in the United States?<select><option></option><option>Yes</option><option>No</option></select></label></form>';
    expect(planForm(document, me, { jobLocation: 'Albuquerque, New Mexico' }).fields[0]?.value).toBe('Yes');
  });
  it('does not take Canada for British Columbia', () => {
    expect(countryAnswer('Do you live in British Columbia?', 'Canada')).toBe('');
    expect(countryAnswer('Do you live in British Columbia?', 'United States')).toBe('no');
  });
  it('York is not New York', () => {
    const york = { ...me, city: 'York', state: 'PA', work_preference: 'hybrid' } as Profile;
    expect(ans('Are you able to work from our New York office three days per week?', york)).toBeNull();
  });
});

describe('employers whose names overlap (#489)', () => {
  it('never denies one', () => {
    expect(valueFor('previously_employed', me, { company: 'Amazon' })).toBe('');
    expect(valueFor('previously_employed', me, { company: 'Amazon Web Services, Inc.' })).toBe('yes');
    expect(valueFor('previously_employed', me, { company: 'Stripe' })).toBe('no');
    expect(ans('Have you ever been employed by Amazon?')).toBeNull();
    expect(ans('Have you ever been employed by Stripe?')).toBe('No');
  });
});

describe('dates (#490)', () => {
  const iso = (v: string) => { const d = parseDate(v); return d && `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
  it.each([
    ['25/12/2026', '2026-12-25'], ['12/25/2026', '2026-12-25'], ['25.12.2026', '2026-12-25'], ['2026-13-40', null], ['2026-02-30', null],
    ['12 January 2027', '2027-1-12'], ['January 5th, 2027', '2027-1-5'], ['1st of March 2027', '2027-3-1'], ['Nov 2026', '2026-11-1'], ['11/2026', '2026-11-1'],
    ['Room 12, 2027', null], ['Two weeks', null],
  ])('%s is %s', (v, want) => expect(iso(v)).toBe(want));
  it('sees a start date that has gone by, however it is written', () => {
    const today = new Date(2026, 11, 27);
    for (const v of ['January 5, 2025', '5 January 2025', '01/05/2025', '2025']) expect(startHasPassed(v, today), v).toBe(true);
    for (const v of ['December 27, 2026', 'December 2026', '2 weeks', '2027']) expect(startHasPassed(v, today), v).toBe(false);
  });
});

describe('a closed posting (#491)', () => {
  const page = (body: string) => new JSDOM(body, { url: 'https://acme.applytojob.com/apply/AbC123xYz9/Nurse' }).window.document;
  const sections = '<script type="application/ld+json">{"@type":"JobPosting","title":"Nurse","hiringOrganization":"Acme"}</script><h1>Nurse</h1><h2>Responsibilities</h2><p>Care.</p><h2>Requirements</h2><p>RN.</p>';
  it('is no posting to fill', () => {
    expect(pageKind(page(`${sections}<p>This position is no longer accepting applications.</p>`))).toBeNull();
    expect(pageKind(page(`${sections}<p>The job you are looking for has been filled.</p>`))).toBeNull();
  });
  it('unless it can still be applied to', () => {
    expect(pageKind(page(sections))).toBe('posting');
    expect(pageKind(page(`${sections}<p>Once this role is filled we will tell you.</p>`))).toBe('posting');
    expect(pageKind(page(`${sections}<p>Open until the position is filled.</p>`))).toBe('posting');
    expect(pageKind(page(`${sections}<p>This job has expired.</p><a href="/x">Apply now</a>`))).toBe('posting');
  });
});

describe('undoing a file (#492)', () => {
  beforeEach(resetUndo);
  it('says so when the site kept it', async () => {
    document.body.innerHTML = '<form><div class="upload-field"><label for="r">Resume</label><input type="file" id="r"><span id="pill"></span></div></form>';
    const field = collectFields(document)[0]!;
    rememberBefore(field, '');
    field.el.insertAdjacentHTML('afterend', '<button type="button" aria-label="Remove file">x</button><span class="filename">resume.pdf</span>');
    const [out] = await revert(document, [field.id]);
    expect(out?.ok).toBe(false);
  });
});

describe('small gaps (#493)', () => {
  it('reads pay with a bonus on top', () => {
    expect(payFromText('The base salary is $85K to $95K annually plus bonus.')).toBe('$85K – $95K a year');
    expect(payFromText('Compensation: $180,000 – $220,000 + equity + bonus')).toBe('$180K – $220K a year');
    expect(payFromText('You get a signing bonus of $20,000 a year.')).toBe('');
  });
  it('reads a German start date', () => {
    document.body.innerHTML = '<form><label>Ab wann können Sie starten? <input></label></form>';
    expect(planForm(document, me).fields[0]?.purpose).toBe('start_date');
  });
});

describe('a phone on a form abroad (#414)', () => {
  const phone = (jobLocation: string, extra = '') => {
    document.body.innerHTML = `<form><label for="p">Phone</label><input id="p" type="tel">${extra}</form>`;
    return planForm(document, { ...me, phone: '2145550147' }, { jobLocation }).fields.find((f) => f.purpose === 'phone')?.value;
  };
  it('carries its country code', () => {
    expect(phone('Munich')).toMatch(/^\+1/);
    expect(phone('Austin, TX')).not.toMatch(/^\+/);
    expect(phone('')).not.toMatch(/^\+/);
  });
});
