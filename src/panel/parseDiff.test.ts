import { describe, expect, it } from 'vitest';
import { parsedDifferently, sameValue, type Row } from './rows';

describe('what the site read from the resume (#272)', () => {
  it('formatting, case, order and abbreviations are the same value', () => {
    expect(sameValue('(469) 555-0101', '+1 469 555 0101', 'phone')).toBe(true);
    expect(sameValue('Univ. of Texas at Dallas', 'University of Texas at Dallas', 'edu_school')).toBe(true);
    expect(sameValue('data analyst', 'Data Analyst', 'exp_title')).toBe(true);
    expect(sameValue('01/2021', '2021-01', 'exp_start')).toBe(true);
    expect(sameValue('Jan 2021', '2021-01', 'exp_start')).toBe(true);
    expect(sameValue('2021', '2021-01', 'exp_start')).toBe(true);
  });

  it('extra or different words are not: a company jammed into a title, a shifted date, a misread school', () => {
    expect(sameValue('Data Analyst Globex Corporation', 'Data Analyst', 'exp_title')).toBe(false);
    expect(sameValue('2020', '2021', 'exp_start')).toBe(false);
    expect(sameValue('03/2021', '2021-01', 'exp_start')).toBe(false);
    expect(sameValue('University of Texas at Austin', 'University of Texas at Dallas', 'edu_school')).toBe(false);
  });

  it('lists only fields the site filled that Wera left alone and knows for sure', () => {
    const row = (id: string, current: string, value: string, more: Partial<Row> = {}): Row =>
      ({ id, label: id, kind: 'text', purpose: 'exp_title', options: [], required: false, current, value, source: 'resume', group: 'details', checked: false, ...more });
    const rows = [
      row('jammed', 'Data Analyst Globex', 'Data Analyst'),
      row('same', 'data analyst', 'Data Analyst'),
      row('empty', '', 'Data Analyst', { checked: true }),
      row('wera-filled', 'X', 'Data Analyst', { status: 'filled' }),
      row('ai-answer', 'Something', 'Other', { source: 'ai' }),
    ];
    expect(parsedDifferently(rows).map((r) => r.id)).toEqual(['jammed']);
  });
});
