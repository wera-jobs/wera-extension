import { describe, expect, it } from 'vitest';
import type { Profile } from '../shared/types';
import { classify } from './classify';
import { findAdder } from './entries';
import { collectFields, slottedText } from './fields';
import { applyItems, planForm } from './plan';

const me = {
  first_name: 'Jesse',
  last_name: 'C',
  email: 'j@example.com',
  phone: '+1 (469) 555-0101',
  country: 'United States',
  twitter: 'https://x.com/jessechumo',
  needs_sponsorship: 'no',
  education: [
    { school: 'University of Texas at Arlington', degree: 'Master of Science', level: 'master', major: 'Computer Science', start: '2024-08', end: '2026-05', gpa: '3.9' },
  ],
  experience: [
    { company: 'Acme', title: 'Backend Engineer', location: 'Dallas, TX', start: '2022-01', end: '2024-07', current: false, bullets: ['Built Go services.'] },
  ],
  skills: ['Go', 'TypeScript'],
} as unknown as Profile;

describe('extension batch fixes (#326-#330)', () => {
  it('#326: fills X handle on SmartRecruiters and marks aria-invalid fields for review', async () => {
    document.body.innerHTML = `<form>
      <div class="field">
        <label for="twitter-input">X (fka Twitter)</label>
        <input id="twitter-input" type="text" />
      </div>
      <div class="field">
        <label for="bad-field">Website</label>
        <input id="bad-field" type="text" />
        <div role="alert" id="bad-err" style="display:none">Please enter a valid value</div>
      </div>
    </form>`;
    const badInput = document.querySelector<HTMLInputElement>('#bad-field')!;
    const badErr = document.querySelector<HTMLElement>('#bad-err')!;
    badInput.addEventListener('blur', () => {
      badInput.setAttribute('aria-invalid', 'true');
      badErr.style.display = 'block';
    });

    const plan = planForm(document, { ...me, portfolio: 'https://wera-jobs.com' });
    const tw = plan.fields.find((f) => f.purpose === 'twitter')!;
    const web = plan.fields.find((f) => f.purpose === 'portfolio')!;
    const res = await applyItems(document, [
      { id: tw.id, value: tw.value },
      { id: web.id, value: web.value },
    ]);
    expect(document.querySelector<HTMLInputElement>('#twitter-input')!.value).toBe('jessechumo');
    expect(res.find((r) => r.id === tw.id)?.status).toBe('filled');
    expect(res.find((r) => r.id === web.id)?.status).toBe('review');
    expect(res.find((r) => r.id === web.id)?.note).toContain('valid value');
  });

  it('#327: finds shadow-DOM spl-button "+ Add" for Experience/Education', () => {
    document.body.innerHTML = `<section id="exp-section">
      <h2>Experience</h2>
      <spl-button id="add-exp" aria-label="Add experience entry"><span>Add</span></spl-button>
    </section>`;
    const host = document.querySelector<HTMLElement>('#add-exp')!;
    const sr = host.attachShadow({ mode: 'open' });
    sr.innerHTML = '<button type="button"><slot></slot></button>';
    const found = findAdder(document, 'experience');
    expect(found).toBe(sr.querySelector('button'));
  });

  it('#328: reads slotted text inside shadow-DOM spl-select-option', () => {
    document.body.innerHTML = '<spl-select-option value="US" label="United States">United States +1</spl-select-option>';
    const host = document.querySelector<HTMLElement>('spl-select-option')!;
    const sr = host.attachShadow({ mode: 'open' });
    sr.innerHTML = '<div role="option"><slot></slot></div>';
    const opt = sr.querySelector<HTMLElement>('[role="option"]')!;
    expect(slottedText(opt)).toBe('United States +1');
  });

  it('#329: does not classify "sponsored conferences" as visa sponsorship', () => {
    document.body.innerHTML = `<form>
      <label for="conf">What Duolingo sponsored conferences have you attended and/or organizations are you a part of?</label>
      <input id="conf" type="text" />
      <label for="visa">Will you now or in the future require sponsorship for employment visa status?</label>
      <select id="visa"><option value="">Select</option><option>Yes</option><option>No</option></select>
    </form>`;
    const fields = collectFields(document);
    const conf = fields.find((f) => f.el.id === 'conf')!;
    const visa = fields.find((f) => f.el.id === 'visa')!;
    expect(classify(conf)).not.toBe('needs_sponsorship');
    expect(classify(visa)).toBe('needs_sponsorship');
  });

  it('#330: collects Greenhouse search-suggestions School/Degree/Discipline pickers and End date year', () => {
    document.body.innerHTML = `<form id="application_form">
      <div class="field">
        <label for="educations[0].school_name_id">School*</label>
        <input aria-controls="web-ui28" aria-haspopup="listbox" tabindex="-1" id="web-ui29" type="search" />
        <ul role="listbox" id="web-ui28"></ul>
        <input id="educations[0].school_name_id" type="hidden" required />
      </div>
      <div class="field">
        <label for="educations[0].end_date.year">End date year*</label>
        <input id="educations[0].end_date.year" type="number" required />
      </div>
    </form>`;
    const plan = planForm(document, me);
    const school = plan.fields.find((f) => f.label.includes('School'));
    const endYear = plan.fields.find((f) => f.label.includes('End date year'));
    expect(school?.kind).toBe('combobox');
    expect(school?.required).toBe(true);
    expect(school?.purpose).toBe('edu_school');
    expect(school?.value).toBe('University of Texas at Arlington');
    expect(endYear?.purpose).toBe('edu_end');
    expect(endYear?.value).toBe('2026');
  });
});
