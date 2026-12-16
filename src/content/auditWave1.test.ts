import { describe, expect, it } from 'vitest';
import { classify } from './classify';
import { collectFields } from './fields';
import { matchOption, searchText } from './match';
import { planForm } from './plan';
import { shapeDate } from './entries';
import { hasCodePicker } from './phone';
import { formatFor, valueFor } from './values';
import { ownApplicationForm } from './detect';
import { isApplicantHost } from './frames';
import { workday } from './sites/workday';
import type { Profile } from '../shared/types';

const PROFILE: Profile = {
  first_name: 'Alex', last_name: 'Rivera', preferred_name: 'Alex', email: 'alex@example.com',
  phone: '+1 (817) 555-0199', address: '701 S Nedderman Dr', city: 'Arlington', state: 'Texas',
  postal_code: '76019-1234', country: 'United States', linkedin: 'https://www.linkedin.com/in/alex-rivera',
  github: 'https://github.com/alexrivera', twitter: '', portfolio: 'https://alexrivera.dev',
  current_company: 'Acme Cloud', current_title: 'Software Engineer', years_experience: '5',
  school: 'University of Texas at Arlington', degree: 'Master of Science', major: 'Computer Science',
  graduation_year: '2023', gpa: '3.9/4.0', authorized_to_work: 'yes', needs_sponsorship: 'no',
  willing_to_relocate: 'yes', salary_expectation: '', start_date: '2027-01-15', how_heard: 'Career Site',
  work_preference: 'On-site', gender: 'Male', pronouns: 'He/Him', race: 'Prefer not to say', hispanic: 'no',
  veteran: 'I am not a protected veteran', disability: 'No, I do not have a disability',
  notice_period: '2 weeks', security_clearance: 'None',
  experience: [
    { title: 'Software Engineer', company: 'Acme Cloud', location: 'Dallas, TX', start: '2023-06', end: '', current: true, description: 'Built systems.' },
  ],
  education: [
    { school: 'University of Texas at Arlington', degree: 'Master of Science', level: 'master', major: 'Computer Science', start: '2021-08', end: '2023-05', gpa: '3.9/4.0' },
  ],
  skills: ['Go', 'JavaScript', 'Java', 'React'],
};

function setHtml(html: string) {
  document.body.innerHTML = html;
}

describe('Wave 1 audit regression tests (#348-#381)', () => {
  it('never classifies plain text Phone Extension as phone_code or phone (#351)', () => {
    setHtml('<label for="ext">Phone Extension</label><input id="ext" type="text" />');
    const [f] = collectFields(document);
    expect(classify(f!)).toBeNull();
  });

  it('classifies referral follow-up "What\'s their name or email address?" as referral, not how_heard (#348)', () => {
    setHtml('<label for="ref">What\'s their name or email address?</label><input id="ref" type="text" />');
    const [f] = collectFields(document);
    expect(classify(f!)).toBe('referral');
  });

  it('never matches "Know Someone at the Company" for how_heard "Company Site" (#348) and matches "<Company> Website" (#354) and "Online" (#373)', () => {
    const opts = [
      { label: 'Know Someone at the Company', value: 'ref' },
      { label: 'Notion Website', value: 'site' },
      { label: 'LinkedIn', value: 'li' },
    ];
    expect(matchOption(opts, 'Company Site', 'how_heard')?.label).toBe('Notion Website');

    const onlineOpts = [
      { label: 'Know Someone at the Company', value: 'ref' },
      { label: 'Online', value: 'online' },
      { label: 'Other', value: 'other' },
    ];
    expect(matchOption(onlineOpts, 'Career Site', 'how_heard')?.label).toBe('Online');
  });

  it('matches Canadian +1 without switching to US (+1) and handles ISO-2 pickers (#370)', () => {
    const caProfile = { ...PROFILE, phone: '+1 416 555 0199', country: 'Canada' };
    const val = valueFor('phone_code', caProfile);
    const opts = [
      { label: 'US (+1)', value: 'US' },
      { label: 'CA (+1)', value: 'CA' },
      { label: 'GB (+44)', value: 'GB' },
    ];
    expect(matchOption(opts, val, 'phone_code')?.label).toBe('CA (+1)');
    expect(matchOption(opts, 'United Kingdom || +44', 'phone_code')?.label).toBe('GB (+44)');
  });

  it('detects 12-char and 14-char masked phone inputs as split (#370)', () => {
    setHtml('<input id="p12" type="tel" maxlength="12" /><input id="p14" type="tel" maxlength="14" />');
    expect(hasCodePicker(document.getElementById('p12')!)).toBe(true);
    expect(hasCodePicker(document.getElementById('p14')!)).toBe(true);
  });

  it('matches Pronouns He/Him -> He/Him/His, Race Decline variants, and never picks Decline for hispanic "no" (#353)', () => {
    expect(matchOption([{ label: 'He/Him/His', value: 'he' }, { label: 'She/Her/Hers', value: 'she' }], 'He/Him', 'pronouns')?.label).toBe('He/Him/His');
    expect(matchOption([{ label: 'Asian', value: 'a' }, { label: 'Opt out', value: 'd' }], 'Prefer not to say', 'race')?.label).toBe('Opt out');
    expect(matchOption([{ label: 'Non-Hispanic White', value: 'w' }], 'White', 'race')?.label).toBe('Non-Hispanic White');
    expect(matchOption([{ label: 'Yes', value: 'y' }, { label: 'No answer', value: 'd' }, { label: 'No', value: 'n' }], 'no', 'hispanic')?.label).toBe('No');
  });

  it('matches bidirectional state/province in location and never matches WV - West Virginia for VA (#371)', () => {
    const locOpts = [
      { label: 'Arlington, VA, USA', value: 'va' },
      { label: 'Arlington, TX, USA', value: 'tx' },
    ];
    expect(matchOption(locOpts, 'Arlington, Texas', 'location')?.label).toBe('Arlington, TX, USA');

    const stateOpts = [
      { label: 'WV - West Virginia', value: 'WV' },
      { label: 'VA - Virginia', value: 'VA' },
    ];
    expect(matchOption(stateOpts, 'VA', 'state')?.label).toBe('VA - Virginia');
    expect(searchText('ON', 'state')).toBe('Ontario');
  });

  it('expands Major aliases, Degree Graduate/B.E., School deduped tokens, phone_type, work_preference, notice_period, clearance (#373)', () => {
    expect(matchOption([{ label: 'Computer & Information Sciences', value: 'cs' }], 'Computer Science', 'edu_major')?.label).toBe('Computer & Information Sciences');
    expect(matchOption([{ label: 'Graduate', value: 'g' }, { label: 'Undergraduate', value: 'u' }], 'Master of Science', 'edu_degree')?.label).toBe('Graduate');
    expect(matchOption([{ label: 'Bachelor of Engineering', value: 'be' }], 'B.E.', 'edu_degree')?.label).toBe('Bachelor of Engineering');
    expect(matchOption([{ label: 'University of Texas at Arlington - Arlington, TX', value: 'uta' }], 'University of Texas at Arlington', 'edu_school')?.label).toBe('University of Texas at Arlington - Arlington, TX');
    expect(matchOption([{ label: 'UT Arlington', value: 'uta' }], 'University of Texas at Arlington', 'edu_school')?.label).toBe('UT Arlington');
    expect(matchOption([{ label: 'Cell Phone', value: 'c' }, { label: 'Home', value: 'h' }], 'Mobile', 'phone_type')?.label).toBe('Cell Phone');
    expect(matchOption([{ label: 'In-office', value: 'o' }, { label: 'Remote', value: 'r' }], 'On-site', 'work_preference')?.label).toBe('In-office');
    expect(matchOption([{ label: '14 days', value: '14' }, { label: 'Immediate', value: '0' }], '2 weeks', 'notice_period')?.label).toBe('14 days');
    expect(matchOption([{ label: 'No', value: 'n' }, { label: 'Yes', value: 'y' }], 'None', 'security_clearance')?.label).toBe('No');
    expect(matchOption([{ label: 'Entry-level', value: 'e' }, { label: 'Mid-level', value: 'm' }, { label: 'Senior', value: 's' }], '4', 'years_experience')?.label).toBe('Mid-level');
  });

  it('fixes GPA 3.8/4.0 range parsing, More than / Up to off-by-one, and visa/export-control/puzzle guards (#356, #374)', () => {
    const gpaOpts = [{ label: '3.8/4.0', value: '3.8' }, { label: '3.9/4.0', value: '3.9' }, { label: '4.0/4.0', value: '4.0' }];
    expect(matchOption(gpaOpts, '3.9/4.0', 'edu_gpa')?.label).toBe('3.9/4.0');

    const yoeOpts = [{ label: 'More than 2 years', value: '2' }, { label: 'More than 5 years', value: '5' }];
    expect(matchOption(yoeOpts, '5', 'years_experience')?.label).toBe('More than 2 years');

    const upToOpts = [{ label: 'Up to 5 years', value: '5' }, { label: '6-10 years', value: '6' }];
    expect(matchOption(upToOpts, '5', 'years_experience')?.label).toBe('Up to 5 years');

    setHtml(`
      <label for="h1b">Are you currently on an H-1B visa?</label><input id="h1b" type="text" />
      <label for="exp">Export Control &amp; Compliance: please list any countries of which you are a citizen</label><textarea id="exp"></textarea>
      <label for="puz">Here's some text encoded in a common format. Figure out the correct secret</label><input id="puz" type="text" />
    `);
    const fields = collectFields(document);
    expect(classify(fields[0]!)).not.toBe('needs_sponsorship');
    expect(classify(fields[1]!)).toBeNull();
    expect(classify(fields[2]!)).toBeNull();
  });

  it('formats ZIP+4 on number input, GPA on maxLength=4, and shapeDate with label format hints (#371, #372)', () => {
    setHtml('<input id="zip" type="number" /><input id="gpa" type="text" maxlength="4" /><label for="dt">Start Date (MM-DD-YYYY)</label><input id="dt" type="text" />');
    expect(formatFor(document.getElementById('zip') as HTMLInputElement, '76019-1234', 'postal_code')).toBe('76019');
    expect(formatFor(document.getElementById('gpa') as HTMLInputElement, '3.9/4.0', 'edu_gpa')).toBe('3.9');
    const [, , dtField] = collectFields(document);
    expect(shapeDate(dtField!, '2023-06')).toBe('06-01-2023');
  });

  it('supports readonly comboboxes, Radix radiogroups, unnamed radios, and closed dialog hiding (#352, #380, #381)', () => {
    setHtml(`
      <dialog><h1>Are You Still With Us?</h1><input type="text" aria-label="Hidden" /></dialog>
      <input id="oj" readonly role="combobox" aria-label="Country" />
      <div role="radiogroup" aria-label="Authorized?">
        <button role="radio" id="r1"></button><label for="r1">Yes</label>
        <button role="radio" id="r2"></button><label for="r2">No</label>
      </div>
      <fieldset><legend>Disability</legend><input type="radio" id="u1" /><label for="u1">Yes</label><input type="radio" id="u2" /><label for="u2">No</label></fieldset>
    `);
    const fields = collectFields(document);
    const oj = fields.find((f) => f.el.id === 'oj');
    const rg = fields.find((f) => f.inputType === 'radiogroup');
    const unnamed = fields.find((f) => f.inputType === 'radio');
    expect(oj?.kind).toBe('listbox');
    expect(rg?.options.map((o) => o.label)).toEqual(['Yes', 'No']);
    expect(unnamed?.kind).toBe('radio');
    expect(fields.some((f) => f.label === 'Hidden')).toBe(false);
  });

  it('maps Workday fromDate/toDate and does not map generic file-upload-input-ref to resume (#349, #380)', () => {
    setHtml(`
      <div data-automation-id="workExperience-1">
        <div data-automation-id="formField-fromDate"><input data-automation-id="dateSectionMonth-input" /></div>
        <div data-automation-id="formField-toDate"><input data-automation-id="dateSectionYear-input" /></div>
      </div>
      <div data-automation-id="formField-additionalDocuments"><input type="file" data-automation-id="file-upload-input-ref" /></div>
    `);
    const fields = collectFields(document);
    expect(workday.purpose?.(fields[0]!)).toBe('exp_start');
    expect(workday.purpose?.(fields[1]!)).toBe('exp_end');
    expect(workday.purpose?.(fields[2]!)).toBeUndefined();
  });

  it('recognizes Oracle/Dayforce/Paycom/UKG/Phenom as applicant hosts (#352, #381) and formats Lever graduation month+year (#372)', () => {
    expect(isApplicantHost('eeho.fa.us2.oraclecloud.com')).toBe(true);
    expect(isApplicantHost('us232.dayforcehcm.com')).toBe(true);
    expect(isApplicantHost('acme.ukg.net')).toBe(true);
    expect(isApplicantHost('careers.smartrecruiters.com')).toBe(true);

    setHtml('<label for="grad">When are you graduating? Please list the full month and year (e.g. December 2025).</label><input id="grad" type="text" />');
    const plan = planForm(document, PROFILE);
    expect(plan.fields[0]?.value).toBe('May 2023');
    expect(ownApplicationForm(document)).toBe(false);
  });
});
