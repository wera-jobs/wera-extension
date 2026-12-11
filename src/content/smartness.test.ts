import { afterEach, describe, expect, it } from 'vitest';
import type { FillResult, Profile } from '../shared/types';
import { collectFields, isPressed } from './fields';
import { enterValue, looksSuggesting } from './fill';
import { matchOption } from './match';
import { planForm } from './plan';

const PROFILE: Profile = {
  first_name: 'Jesse',
  last_name: 'Chumo',
  preferred_name: '',
  email: 'jesse@example.com',
  phone: '+1 (817) 555-0199',
  city: 'Arlington',
  state: 'TX',
  country: 'United States',
  postal_code: '76010',
  address: '123 Main St',
  linkedin: 'https://www.linkedin.com/in/jesse',
  github: 'https://github.com/jesse',
  twitter: '',
  portfolio: 'https://jesse.dev',
  current_company: 'Acme Cloud',
  current_title: 'Software Engineer',
  years_experience: '3',
  school: 'University of Texas at Arlington',
  degree: 'Master of Science',
  major: 'Computer Science',
  graduation_year: '2023',
  gpa: '3.9',
  willing_to_relocate: 'yes',
  salary_expectation: '',
  start_date: '',
  how_heard: 'Company Site',
  work_preference: 'Remote',
  authorized_to_work: 'yes',
  needs_sponsorship: 'no',
  gender: 'Male',
  pronouns: '',
  race: 'Black or African American',
  hispanic: 'no',
  veteran: 'I am not a protected veteran',
  disability: 'No, I do not have a disability',
  experience: [
    {
      title: 'Software Engineer',
      company: 'Acme Cloud',
      location: 'Dallas, TX',
      start: '2023-06',
      end: '2025-11',
      current: false,
      description: 'Built distributed storage services in Go and Kubernetes.',
    },
  ],
  education: [
    {
      school: 'University of Texas at Arlington',
      degree: 'Master of Science',
      level: 'master',
      major: 'Computer Science',
      start: '2021-08',
      end: '2023-05',
      gpa: '3.9',
    },
  ],
};

function attachShadowInput(host: HTMLElement, opts: { type?: string; tag?: 'input' | 'textarea'; label?: string; role?: string } = {}) {
  const sr = host.attachShadow({ mode: 'open' });
  if (opts.label) {
    const lbl = document.createElement('label');
    lbl.setAttribute('for', 'inner');
    lbl.textContent = opts.label;
    sr.appendChild(lbl);
  }
  const el = document.createElement(opts.tag ?? 'input');
  el.id = 'inner';
  if (opts.tag !== 'textarea') (el as HTMLInputElement).type = opts.type ?? 'text';
  if (opts.role) el.setAttribute('role', opts.role);
  sr.appendChild(el);
  return { sr, el };
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('smartness improvements', () => {
  describe('phone_code matching never picks American Samoa +1 for US', () => {
    const nanpOptions = [
      { label: 'American Samoa +1', value: '+1' },
      { label: 'Anguilla +1', value: '+1' },
      { label: 'Canada +1', value: '+1' },
      { label: 'United States +1', value: '+1' },
      { label: 'Kenya +254', value: '+254' },
    ];

    it('picks United States +1 over American Samoa +1 when all share value="+1"', () => {
      expect(matchOption(nanpOptions, 'United States || +1', 'phone_code')?.label).toBe('United States +1');
    });

    it('defaults bare "+1" to United States +1 rather than alphabetical American Samoa +1', () => {
      expect(matchOption(nanpOptions, '+1', 'phone_code')?.label).toBe('United States +1');
    });

    it('matches "(1)" format without a plus sign', () => {
      const opts = [
        { label: 'American Samoa (1)', value: '1' },
        { label: 'United States (1)', value: '1' },
      ];
      expect(matchOption(opts, 'United States || +1', 'phone_code')?.label).toBe('United States (1)');
    });

    it('still matches non-US countries cleanly', () => {
      expect(matchOption(nanpOptions, 'Kenya || +254', 'phone_code')?.label).toBe('Kenya +254');
    });
  });

  describe('how_heard semantic synonym matching', () => {
    it('matches "Company Site" to "Career Page"', () => {
      const opts = [
        { label: 'LinkedIn', value: 'li' },
        { label: 'Indeed', value: 'in' },
        { label: 'Career Page', value: 'cp' },
        { label: 'Referral', value: 'ref' },
        { label: 'Other', value: 'oth' },
      ];
      expect(matchOption(opts, 'Company Site', 'how_heard')?.label).toBe('Career Page');
    });

    it('matches "Company Website" to "Careers Site"', () => {
      const opts = [
        { label: 'LinkedIn', value: 'li' },
        { label: 'Careers Site', value: 'cs' },
        { label: 'Glassdoor', value: 'gd' },
      ];
      expect(matchOption(opts, 'Company Website', 'how_heard')?.label).toBe('Careers Site');
    });

    it('matches "Wera" to "Online Job Board" when available, else "Other"', () => {
      const withBoard = [
        { label: 'LinkedIn', value: 'li' },
        { label: 'Online Job Board', value: 'jb' },
        { label: 'Other', value: 'oth' },
      ];
      expect(matchOption(withBoard, 'Wera', 'how_heard')?.label).toBe('Online Job Board');

      const withoutBoard = [
        { label: 'LinkedIn', value: 'li' },
        { label: 'Referral', value: 'ref' },
        { label: 'Other', value: 'oth' },
      ];
      expect(matchOption(withoutBoard, 'Wera', 'how_heard')?.label).toBe('Other');
    });
  });

  describe('custom buttons sites', () => {
    it('detects and fills role="button" Yes/No and custom web-component choice groups', async () => {
      document.body.innerHTML = `
        <form>
          <div class="question">
            <p>Are you legally authorized to work in the United States?</p>
            <div class="choice-row">
              <div role="button" tabindex="0">No</div>
              <div role="button" tabindex="0">Yes</div>
            </div>
          </div>
          <div class="question">
            <p>Preferred work arrangement</p>
            <div class="work-mode">
              <spl-button>Remote</spl-button>
              <spl-button>Hybrid</spl-button>
              <spl-button>On-site</spl-button>
            </div>
          </div>
          <div class="actions">
            <button type="button">Cancel</button>
            <button type="button">Next</button>
          </div>
        </form>
      `;
      const clicked: string[] = [];
      for (const el of document.querySelectorAll<HTMLElement>('[role="button"]')) {
        el.addEventListener('click', () => {
          el.setAttribute('data-state', 'active');
          clicked.push(el.textContent?.trim() ?? '');
        });
      }
      for (const host of document.querySelectorAll<HTMLElement>('spl-button')) {
        const sr = host.attachShadow({ mode: 'open' });
        const inner = document.createElement('button');
        inner.type = 'button';
        inner.innerHTML = '<slot></slot>';
        inner.addEventListener('click', () => {
          host.setAttribute('aria-pressed', 'true');
          clicked.push(host.textContent?.trim() ?? '');
        });
        sr.appendChild(inner);
      }

      const fields = collectFields(document);
      expect(fields.filter((f) => f.kind === 'buttons')).toHaveLength(2);

      const authField = fields.find((f) => /authorized to work/i.test(f.label))!;
      const modeField = fields.find((f) => /work arrangement/i.test(f.label))!;
      expect(authField.options.map((o) => o.label)).toEqual(['No', 'Yes']);
      expect(modeField.options.map((o) => o.label)).toEqual(['Remote', 'Hybrid', 'On-site']);

      const r1: FillResult = { id: authField.id, label: authField.label, purpose: 'authorized_to_work', required: false, status: 'skipped' };
      await enterValue(authField, 'authorized_to_work', 'yes', r1);
      expect(r1.status).toBe('filled');
      expect(isPressed(authField.options[1]!.el!)).toBe(true);

      const r2: FillResult = { id: modeField.id, label: modeField.label, purpose: 'work_preference', required: false, status: 'skipped' };
      await enterValue(modeField, 'work_preference', 'Remote', r2);
      expect(r2.status).toBe('filled');
      expect(isPressed(modeField.options[0]!.el!)).toBe(true);
      expect(clicked).toEqual(['Yes', 'Remote']);
    });
  });

  describe('SmartRecruiters shadow-DOM city, experience, and education', () => {
    it('detects spl-autocomplete city, dispatches composed input, and picks suggestion', async () => {
      document.body.innerHTML = `
        <form>
          <spl-autocomplete formcontrolname="city" label="City"></spl-autocomplete>
        </form>
      `;
      const host = document.querySelector<HTMLElement>('spl-autocomplete')!;
      const { el } = attachShadowInput(host, { label: 'City' });

      // Simulate Stencil/Lit host listening for composed input events from inner shadow <input>
      host.addEventListener('input', () => {
        if (!host.querySelector('spl-autocomplete-option')) {
          const opt = document.createElement('spl-autocomplete-option');
          opt.setAttribute('role', 'option');
          opt.textContent = 'Arlington, TX, United States';
          opt.addEventListener('click', () => {
            (el as HTMLInputElement).value = 'Arlington, TX, United States';
          });
          host.appendChild(opt);
        }
      });

      expect(looksSuggesting(el as HTMLInputElement)).toBe(true);
      const fields = collectFields(document);
      expect(fields).toHaveLength(1);
      const res: FillResult = { id: fields[0]!.id, label: fields[0]!.label, purpose: 'location', required: false, status: 'skipped' };
      await enterValue(fields[0]!, 'location', 'Arlington, TX', res);
      expect(res.status).toBe('filled');
      expect(res.value).toBe('Arlington, TX, United States');
    });

    it('places shadow-DOM Experience and Education fields into their blocks', () => {
      document.body.innerHTML = `
        <form>
          <oc-experience>
            <h3>Experience</h3>
            <spl-input formcontrolname="title" label="Title"></spl-input>
            <spl-input formcontrolname="company" label="Company"></spl-input>
            <spl-input formcontrolname="location" label="Office location"></spl-input>
            <spl-input formcontrolname="startDate" label="From"></spl-input>
            <spl-input formcontrolname="endDate" label="To"></spl-input>
            <spl-textarea formcontrolname="description" label="Description"></spl-textarea>
          </oc-experience>
          <oc-education>
            <h3>Education</h3>
            <spl-input formcontrolname="institution" label="Institution"></spl-input>
            <spl-input formcontrolname="major" label="Major"></spl-input>
            <spl-input formcontrolname="degree" label="Degree"></spl-input>
            <spl-input formcontrolname="startDate" label="From"></spl-input>
            <spl-input formcontrolname="endDate" label="To"></spl-input>
            <spl-textarea formcontrolname="description" label="Description"></spl-textarea>
          </oc-education>
        </form>
      `;
      for (const host of document.querySelectorAll<HTMLElement>('spl-input')) {
        attachShadowInput(host, { label: host.getAttribute('label') ?? '' });
      }
      for (const host of document.querySelectorAll<HTMLElement>('spl-textarea')) {
        attachShadowInput(host, { tag: 'textarea', label: host.getAttribute('label') ?? '' });
      }

      const plan = planForm(document, PROFILE);
      const byPurpose = (p: string) => plan.fields.find((f) => f.purpose === p);

      expect(byPurpose('exp_title')?.value).toBe('Software Engineer');
      expect(byPurpose('exp_company')?.value).toBe('Acme Cloud');
      expect(byPurpose('exp_location')?.value).toBe('Dallas, TX');
      expect(byPurpose('exp_start')?.value).toBe('06/2023');
      expect(byPurpose('exp_end')?.value).toBe('11/2025');
      expect(byPurpose('exp_description')?.value).toContain('distributed storage');

      expect(byPurpose('edu_school')?.value).toBe('University of Texas at Arlington');
      expect(byPurpose('edu_major')?.value).toBe('Computer Science');
      expect(byPurpose('edu_degree')?.value).toBe('Master of Science');
      expect(byPurpose('edu_start')?.value).toBe('08/2021');
      expect(byPurpose('edu_end')?.value).toBe('05/2023');

      // Education optional description textarea must NOT be misclassified as an essay question.
      const eduDesc = plan.fields.filter((f) => f.label === 'Description')[1];
      expect(eduDesc?.purpose).toBeNull();
    });
  });
});
