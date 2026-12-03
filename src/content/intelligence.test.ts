import { describe, expect, it } from 'vitest';
import { normalizeUrl } from '../shared/details';
import type { Profile } from '../shared/types';
import { rowsFor } from '../panel/rows';
import { derivedAnswer } from './derived';
import { schoolSearches, uploadedFileName } from './fill';
import { degreeLevel, matchOption } from './match';
import { planForm } from './plan';
import { formatFor, parseDate } from './values';

const opts = (labels: string[]) => labels.map((label) => ({ label, value: label }));

describe('autofill intelligence (#290, #291, #294)', () => {
  it('generates dash/campus search queries and matches University of Texas at Arlington -> University of Texas - Arlington (#291)', () => {
    const queries = schoolSearches('University of Texas at Arlington');
    expect(queries).toContain('University of Texas - Arlington');
    expect(queries).toContain('Arlington');
    expect(matchOption(opts(['University of Texas - Austin', 'University of Texas - Arlington', 'University of Texas - Dallas']), 'University of Texas at Arlington', 'edu_school')?.label)
      .toBe('University of Texas - Arlington');
  });

  it('preserves Texas A&M and handles degree precedence & non-matching "as" (#291)', () => {
    expect(matchOption(opts(['University of Texas', 'Texas A&M University']), 'Texas A&M University', 'edu_school')?.label)
      .toBe('Texas A&M University');
    expect(degreeLevel('Other as applicable')).toBe('');
    expect(degreeLevel('AS Degree')).toBe('associate');
    expect(matchOption(opts(['Bachelor of Science', 'Bachelor of Business Administration']), 'B.S. in Business Administration', 'edu_degree')?.label)
      .toBe('Bachelor of Science');
  });

  it('matches country aliases (UK/UAE) and disambiguates phone_code calling codes (#290, #291)', () => {
    expect(matchOption(opts(['United Kingdom', 'United States']), 'UK', 'country')?.label).toBe('United Kingdom');
    expect(matchOption(opts(['United Arab Emirates', 'United States']), 'UAE', 'country')?.label).toBe('United Arab Emirates');
    expect(matchOption(opts(['Canada +1', 'United States +1', 'Kenya +254']), 'United States || +1', 'phone_code')?.label).toBe('United States +1');
    expect(matchOption(opts(['+1 (CA)', '+1 (US)', '+44 (UK)']), 'United States || +1', 'phone_code')?.label).toBe('+1 (US)');
    expect(matchOption(opts(['United Kingdom (+44)', 'Kenya (+254)']), 'Kenya || +254', 'phone_code')?.label).toBe('Kenya (+254)');
  });

  it('normalizes LinkedIn/GitHub/portfolio URLs and rejects wrong-domain URLs (#294)', () => {
    expect(normalizeUrl('linkedin.com/in/jesse-chumo/', 'linkedin')).toBe('https://www.linkedin.com/in/jesse-chumo');
    expect(normalizeUrl('https://linkedin.com/in/jesse-chumo?trk=abc', 'linkedin')).toBe('https://www.linkedin.com/in/jesse-chumo');
    expect(normalizeUrl('jesse-chumo', 'linkedin')).toBe('https://www.linkedin.com/in/jesse-chumo');
    expect(normalizeUrl('https://myresume.pdf.example.com/cv', 'linkedin')).toBe('');
    expect(normalizeUrl('github.com/jessechumo', 'github')).toBe('https://github.com/jessechumo');
    expect(normalizeUrl('wera-jobs.com', 'portfolio')).toBe('https://wera-jobs.com');
  });

  it('fixes rangeOption for highest N+ threshold, salary commas/k, and date/state formatting (#294)', () => {
    expect(matchOption(opts(['1+ years', '3+ years', '5+ years', '10+ years']), '5', 'years_experience')?.label).toBe('5+ years');
    expect(matchOption(opts(['$80,000 - $100,000', '$100,000 - $130,000', '$130,000+']), '$120k', 'salary_expectation')?.label).toBe('$100,000 - $130,000');
    expect(parseDate('2026-05')).toBeInstanceOf(Date);
    expect(parseDate('05/2026')).toBeInstanceOf(Date);
    expect(parseDate('May 2026')).toBeInstanceOf(Date);
    const st = document.createElement('input');
    st.maxLength = 2;
    expect(formatFor(st, 'Texas', 'state')).toBe('TX');
  });

  it('detects carried-over Workday/ATS resume pills in DOM and marks them already (#292)', () => {
    document.body.innerHTML = `<form>
      <div data-automation-id="resumeSection">
        <div data-automation-id="file-upload-item"><span data-automation-id="file-upload-item-name">Jesse_Resume.pdf</span></div>
        <label for="res">Resume</label>
        <input id="res" type="file" data-automation-id="file-upload-input-ref" />
      </div>
    </form>`;
    const input = document.querySelector<HTMLInputElement>('#res')!;
    expect(uploadedFileName(input)).toBe('Jesse_Resume.pdf');
    const me = { first_name: 'Jesse', last_name: 'C', email: 'j@example.com', experience: [], education: [], skills: [] } as unknown as Profile;
    const plan = planForm(document, me, { resumeName: 'Jesse_Resume.pdf' });
    const rows = rowsFor(plan);
    const resRow = rows.find((r) => r.purpose === 'resume')!;
    expect(resRow.current).toBe('Jesse_Resume.pdf');
    expect(resRow.status).toBe('already');
    expect(resRow.checked).toBe(false);
  });

  it('answers education/degree yes/no questions locally including lazy comboboxes (#293)', () => {
    const me = {
      first_name: 'Jesse', last_name: 'C', email: 'j@example.com',
      degree: 'Master of Science', major: 'Computer Science',
      education: [{ school: 'University of Texas at Arlington', degree: 'Master of Science in Computer Science', level: 'master', major: 'Computer Science', start: '2024-08', end: '2026-05', gpa: '3.9' }],
      experience: [], skills: ['Go', 'TypeScript'],
    } as unknown as Profile;
    expect(derivedAnswer('Is your degree in Computer Science?', me)?.value).toBe('Yes');
    expect(derivedAnswer('Do you have a degree in CS or a related field?', me)?.value).toBe('Yes');
    expect(derivedAnswer("Do you hold a Bachelor's degree or higher?", me)?.value).toBe('Yes');

    document.body.innerHTML = `<form>
      <label for="q1">Is your degree in Computer Science?</label>
      <input id="q1" role="combobox" aria-autocomplete="list" />
    </form>`;
    const plan = planForm(document, me);
    expect(plan.fields.find((f) => f.label.includes('Computer Science'))?.value).toBe('Yes');
  });
});
