import { describe, expect, it } from 'vitest';
import { derivedAnswer } from './derived';
import { valueFor } from './values';
import { matchOption } from './match';
import { collectFields, listboxValue } from './fields';
import { workday } from './sites/workday';
import { needsDraft, needsSuggestion, type Row } from '../panel/rows';
import type { Profile } from '../shared/types';

const PROFILE: Profile = {
  first_name: 'Alex', last_name: 'Rivera', preferred_name: '', email: 'alex@example.com',
  phone: '+1 817 555 0199', address: '', city: 'Arlington', state: 'TX',
  postal_code: '76019', country: 'United States', linkedin: '', github: '', twitter: '', portfolio: '',
  current_company: '', current_title: '', years_experience: '4',
  school: '', degree: '', major: '', graduation_year: '', gpa: '',
  authorized_to_work: 'yes', needs_sponsorship: 'no', willing_to_relocate: 'yes',
  salary_expectation: '', start_date: '', how_heard: 'Career Site', work_preference: 'Hybrid',
  gender: 'Male', pronouns: 'He/Him', race: 'Decline', hispanic: 'no', veteran: '', disability: '',
  experience: [
    { title: 'Software Engineer', company: 'Acme Cloud', location: 'Dallas, TX', start: '2023-06', end: '', current: true, description: 'Go and Kubernetes.' },
  ],
  education: [
    { school: 'University of Texas at Arlington', degree: 'Bachelor of Science', level: 'bachelor', major: 'Computer Science', start: '2019-08', end: '2023-05', gpa: '3.9' },
  ],
  skills: ['Go', 'TypeScript', 'Kubernetes'],
};

describe('Wave 2 audit regression tests (#355, #379)', () => {
  it('answers state-level location, current employment, student status, and negative degree locally (#379)', () => {
    expect(derivedAnswer('Are you currently located in Texas?', PROFILE)?.value).toBe('Yes');
    expect(derivedAnswer('Are you currently employed?', PROFILE)?.value).toBe('Yes');
    expect(derivedAnswer('Are you currently enrolled in a degree program?', PROFILE)?.value).toBe('No');
    expect(derivedAnswer('Have you already graduated?', PROFILE)?.value).toBe('Yes');
    expect(derivedAnswer('Do you have a PhD degree?', PROFILE)?.value).toBe('No');
  });

  it('falls back to profile.education[0] and profile.experience[0] when flat applicant fields are blank (#379)', () => {
    expect(valueFor('school', PROFILE)).toBe('University of Texas at Arlington');
    expect(valueFor('degree', PROFILE)).toBe('Bachelor of Science');
    expect(valueFor('major', PROFILE)).toBe('Computer Science');
    expect(valueFor('gpa', PROFILE)).toBe('3.9');
    expect(valueFor('graduation_year', PROFILE)).toBe('2023');
    expect(valueFor('current_title', PROFILE)).toBe('Software Engineer');
    expect(valueFor('current_company', PROFILE)).toBe('Acme Cloud');
  });

  it('routes single-line open-ended text prompts to needsDraft instead of needsSuggestion (#355)', () => {
    const row: Row = {
      id: 'q1', label: 'What about Baseten and this role interests you?', kind: 'text',
      purpose: 'question', group: 'questions', required: true, options: [], value: '', current: '',
      source: null, confidence: 'low', checked: false,
    };
    expect(needsDraft(row)).toBe(true);
    expect(needsSuggestion(row)).toBe(false);
  });

  it('fixes #388-#390 regressions: readonly listboxValue, India/UK phoneCode, howHeard specific+no-referral-fallback, samePlace province, Workday sourcePrompt/resumeSection', () => {
    // #388: readonly combobox reads el.value
    document.body.innerHTML = '<input id="ro" readonly role="combobox" value="United States" />';
    expect(listboxValue(document.getElementById('ro')!)).toBe('United States');

    // #389: India/UK phoneCode never picks British Indian Ocean Territory
    const phoneOpts = [
      { label: 'British Indian Ocean Territory (+246)', value: 'IO' },
      { label: 'India (+91)', value: 'IN' },
      { label: 'United Kingdom (+44)', value: 'GB' },
    ];
    expect(matchOption(phoneOpts, valueFor('phone_code', { ...PROFILE, phone: '+91 98765 43210', country: 'India' }), 'phone_code')?.label).toBe('India (+91)');
    expect(matchOption(phoneOpts, valueFor('phone_code', { ...PROFILE, phone: '+44 7700 900077', country: 'United Kingdom' }), 'phone_code')?.label).toBe('United Kingdom (+44)');

    // #389: howHeard never falls back to referral trap and prefers specific site in same family
    expect(matchOption([{ label: 'Know Someone at the Company', value: 'ref' }], 'Company Site', 'how_heard')).toBeNull();
    expect(matchOption([{ label: 'Glassdoor', value: 'gd' }, { label: 'Indeed.com', value: 'in' }], 'Indeed', 'how_heard')?.label).toBe('Indeed.com');

    // #389: samePlace requires primary province/state when present
    expect(matchOption([{ label: 'Windsor, Nova Scotia, Canada', value: 'ns' }, { label: 'Windsor, Ontario, Canada', value: 'on' }], 'Windsor, ON, Canada', 'location')?.label).toBe('Windsor, Ontario, Canada');

    // #390: Workday sourcePrompt referral follow-up & resumeSection upload
    document.body.innerHTML = `
      <div data-automation-id="formField-sourcePrompt"><label for="sp">What's their name or email address?*</label><input id="sp" type="text" /></div>
      <div data-automation-id="resumeSection"><input id="res" type="file" data-automation-id="file-upload-input-ref" /></div>
    `;
    const fields = collectFields(document);
    expect(workday.purpose?.(fields[0]!)).toBe('referral');
    expect(workday.purpose?.(fields[1]!)).toBe('resume');
  });
});
