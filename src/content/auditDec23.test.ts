// The Dec 23 audit's wrong answers (#437 to #443): each case filled or saved something false.
import { describe, expect, it } from 'vitest';
import { bestAnswer } from '../shared/answers';
import { detailCorrection, learnedDetails } from '../shared/details';
import type { FieldPurpose, Profile } from '../shared/types';
import { otherPosting } from '../shared/url';
import { derivedAnswer } from './derived';
import { matchOption } from './match';
import { looksSubmitted } from './submitted';

const me = {
  first_name: 'Test', last_name: 'Person', city: 'Austin', state: 'TX', country: 'United States', years_experience: '6', skills: ['Python'],
  authorized_to_work: '', needs_sponsorship: '',
  experience: [{ company: 'Acme', title: 'Engineer', start: '2020-01', end: '', current: true }],
  education: [{ school: 'State', degree: 'B.S.', level: 'bachelor', major: 'Biology', start: '', end: '2019', gpa: '' }],
} as unknown as Profile;
const ans = (q: string, a: Profile = me) => derivedAnswer(q, a)?.value ?? null;

describe('employers and skills (#437)', () => {
  it.each([
    'Do you have experience working with Python?', 'Do you have experience working with Kubernetes?', 'Are you comfortable working with ambiguity?',
    'Are you legally capable of working at heights?', 'Have you worked with Salesforce?', 'Do you have experience working at Series A startups?',
    'Are you interested in working for Stripe?', 'Do you have a relative employed by Deloitte?', 'Have you worked at heights before?',
  ])('says nothing about "%s"', (q) => expect(ans(q)).toBeNull());

  it('still settles the person\'s own employers', () => {
    expect(ans('Have you ever worked for Deloitte?')).toBe('No');
    expect(ans('Have you previously worked at Acme?')).toBe('Yes');
    expect(ans('Are you currently, or have you ever been, employed by Deloitte?')).toBe('No');
    expect(ans('Have you, in the past 12 months, been employed by Acme?')).toBe('Yes');
  });
});

describe('questions with an alternative (#438)', () => {
  it('never says no to a degree "or equivalent"', () => {
    expect(ans("Do you have a Master's degree or equivalent experience?")).toBeNull();
    expect(ans("Do you have a Master's degree or 5+ years of experience?")).toBe('Yes');
    expect(ans("Do you have a Master's degree or 8+ years of experience?")).toBeNull();
    expect(ans("Do you have 8+ years of experience or a Master's degree?")).toBeNull();
    expect(ans("Do you have a Bachelor's or Master's degree?")).toBe('Yes');
    expect(ans("Do you have a Master's degree or higher?")).toBe('No');
    expect(ans("Do you have a Master's degree?")).toBe('No');
  });

  it('reads every place offered', () => {
    const canadian = { ...me, city: 'Toronto', state: 'ON', country: 'Canada' };
    expect(ans('Are you living in the US or Canada?', canadian)).toBe('Yes');
    expect(ans('Are you living in the US or Canada?')).toBe('Yes');
    expect(ans('Are you based in the US, Canada or Mexico?', { ...canadian, country: 'Mexico', state: '' })).toBe('Yes');
    expect(ans('Are you based in the UK or Germany?')).toBe('No');
    expect(ans('Are you based in the UK or willing to relocate?')).toBeNull();
    // In Texas is not in Dallas.
    expect(ans('Are you based in Dallas, TX or Denver, CO?')).toBeNull();
  });
});

describe('saved answers (#439)', () => {
  const saved = (question: string, answer: string) => [{ question, answer }];
  it('stay with the subject they were given for', () => {
    const python = saved('How many years of experience do you have with Python?', '6');
    for (const other of ['Java', 'C++', 'Go', 'R', 'C#']) expect(bestAnswer(python, `How many years of experience do you have with ${other}?`)).toBeNull();
    expect(bestAnswer(python, 'How many years of experience do you have?')).toBeNull();
    const austin = saved('Are you able to work onsite in Austin 3 days a week?', 'Yes');
    expect(bestAnswer(austin, 'Are you able to work onsite in Boston 3 days a week?')).toBeNull();
    expect(bestAnswer(austin, 'Are you able to work onsite in Austin 5 days a week?')).toBeNull();
  });
  it('still answer the same question in other words', () => {
    expect(bestAnswer(saved('How many years of Python experience do you have?', '6'), 'How many total years of experience do you have with Python?')?.answer).toBe('6');
    expect(bestAnswer(saved('Do you hold an active security clearance?', 'No'), 'Do you currently hold an active security clearance?')?.answer).toBe('No');
  });
});

describe('addresses of postings (#440)', () => {
  it('tells two postings apart only by ids in the same place', () => {
    const gh = 'https://boards.greenhouse.io/acme/jobs/';
    expect(otherPosting(`${gh}1`, `${gh}2`)).toBe(true);
    expect(otherPosting(`${gh}1`, `${gh}1?gh_src=x`)).toBe(false);
    expect(otherPosting(`${gh}12-engineer`, `${gh}12/apply`)).toBe(false);
    expect(otherPosting(`${gh}1`, 'https://boards.greenhouse.io/acme/applications/77')).toBe(false);
    expect(otherPosting('https://acme.com/careers?gh_jid=5', 'https://acme.com/careers?gh_jid=6')).toBe(true);
  });
});

describe('confirmations (#441)', () => {
  it.each(['Your application is incomplete. Please complete the required fields.', 'Your application is in progress', 'Your application is in draft', 'Your application is completed by adding a resume'])(
    'does not take "%s" for one', (t) => expect(looksSubmitted(t)).toBe(false));
  it.each(['Your application is complete.', 'Your application is in!', 'Your application is in review', 'Your application is under review'])(
    'takes "%s" for one', (t) => expect(looksSubmitted(t)).toBe(true));
});

describe('work rights in another country (#442)', () => {
  const learn = (question: string, purpose: FieldPurpose = 'authorized_to_work', place = '') => learnedDetails(me, [{ purpose, value: 'No', question }], place);
  it('are not the person\'s own', () => {
    expect(learn('Are you legally authorized to work in Canada?')).toEqual({});
    expect(learn('Will you require visa sponsorship to work in the UK?', 'needs_sponsorship')).toEqual({});
    expect(learn('Are you authorized to work in the EU?')).toEqual({});
    expect(learn('Are you authorized to work in the country where this job is based?')).toEqual({});
    expect(learn('Are you legally authorized to work?', 'authorized_to_work', 'London, UK')).toEqual({});
    expect(detailCorrection({ ...me, authorized_to_work: 'yes' }, 'authorized_to_work', 'No', 'Are you authorized to work in Canada?')).toBeNull();
  });
  it('are learned at home', () => {
    expect(learn('Are you legally authorized to work in the United States?')).toEqual({ authorized_to_work: 'no' });
    expect(learn('Are you legally authorized to work?', 'authorized_to_work', 'Austin, TX')).toEqual({ authorized_to_work: 'no' });
    expect(detailCorrection({ ...me, authorized_to_work: 'yes' }, 'authorized_to_work', 'No', 'Are you authorized to work in the US?')?.to).toBe('no');
  });
});

describe('options (#443)', () => {
  const pick = (value: string, purpose: FieldPurpose | null, ...labels: string[]) => matchOption(labels.map((label, i) => ({ label, value: String(i + 1) })), value, purpose)?.label ?? null;
  it('never overstates a clearance', () => {
    expect(pick('Secret', 'security_clearance', 'No clearance', 'Active Top Secret', 'Active Secret')).toBe('Active Secret');
    expect(pick('Secret', 'security_clearance', 'No clearance', 'Active Top Secret')).toBeNull();
    expect(pick('Top Secret', 'security_clearance', 'TS/SCI with polygraph', 'Top Secret / SCI', 'Top Secret (active)')).toBe('Top Secret (active)');
  });
  it('never takes another state\'s city', () => {
    for (const p of ['city', 'location'] as const) {
      expect(pick('Arlington, TX || Arlington', p, 'Arlington, VA', 'Arlington Heights, IL')).toBeNull();
      expect(pick('Arlington, TX', p, 'Arlington, VA', 'Arlington Heights, IL')).toBeNull();
      expect(pick('York, PA', p, 'New York, NY', 'Yorktown, VA')).toBeNull();
      expect(pick('Arlington, TX || Arlington', p, 'Boston', 'Arlington')).toBe('Arlington');
    }
  });
  it('reads months only from their names', () => {
    expect(pick('Junior', null, 'Entry level', 'Associate', 'Mid level', 'Senior', 'Principal', 'Director', 'VP')).toBeNull();
    expect(pick('Marketing', null, 'Sales', 'Engineering', 'Finance', 'Legal')).toBeNull();
    expect(pick('Sept.', null, 'August', 'September')).toBe('September');
    expect(pick('06', null, 'May', 'June', 'July')).toBe('June');
  });
});
