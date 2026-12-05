import { describe, expect, it } from 'vitest';
import { detailCorrection, learnedDetails } from './details';
import type { Applicant } from './types';

const blank = { phone: '', willing_to_travel: '', gender: '', race: '', first_name: 'Ada', start_date: '', veteran: '' } as unknown as Applicant;

describe('learnedDetails', () => {
  it('saves details Wera lacked, as yes/no where the detail is one', () => {
    expect(learnedDetails(blank, [
      { purpose: 'phone', value: '512 555 0142' }, { purpose: 'willing_to_travel', value: 'Yes, up to 25%' }, { purpose: 'full_name', value: 'Ada L' },
    ])).toEqual({ phone: '512 555 0142', willing_to_travel: 'yes' });
  });

  it('never copies self-identification from a form (#303)', () => {
    expect(learnedDetails(blank, [
      { purpose: 'gender', value: 'Woman' }, { purpose: 'race', value: 'Asian' }, { purpose: 'veteran', value: 'I am not a protected veteran' },
      { purpose: 'disability', value: 'No' }, { purpose: 'hispanic', value: 'No' },
    ])).toEqual({});
  });

  it('never replaces what the details hold, and leaves what it cannot place', () => {
    expect(learnedDetails({ ...blank, gender: 'Female' }, [{ purpose: 'gender', value: 'Decline To Self Identify' }])).toEqual({});
    expect(learnedDetails({ ...blank, phone: 'kept' }, [{ purpose: 'phone', value: '512' }])).toEqual({});
    expect(learnedDetails(blank, [{ purpose: 'willing_to_travel', value: 'Sometimes' }])).toEqual({});
    // "Hispanic or Latino" in a race list is not one of the dashboard's races.
    expect(learnedDetails(blank, [{ purpose: 'race', value: 'Hispanic or Latino' }])).toEqual({});
    expect(learnedDetails(blank, [{ purpose: 'veteran', value: 'I am on active duty' }])).toEqual({});
  });

  it('keeps nothing that belongs to one application or is not a detail', () => {
    expect(learnedDetails(blank, [
      { purpose: 'start_date', value: '2026-11-01' }, { purpose: 'question', value: 'Because robots.' }, { purpose: null, value: 'x' },
    ])).toEqual({});
  });
});

describe('detailCorrection', () => {
  it('returns a diff when the person changes a stored detail', () => {
    const cur = { ...blank, phone: '512 555 0100', willing_to_travel: 'no', gender: 'Female' };
    expect(detailCorrection(cur, 'phone', '512 555 9999')).toEqual({ key: 'phone', from: '512 555 0100', to: '512 555 9999' });
    expect(detailCorrection(cur, 'willing_to_travel', 'Yes, up to 25%')).toEqual({ key: 'willing_to_travel', from: 'no', to: 'yes' });
    expect(detailCorrection(cur, 'gender', 'Decline to self-identify')).toEqual({ key: 'gender', from: 'Female', to: 'decline' });
  });

  it('returns null when unchanged, empty, or not a stored detail', () => {
    const cur = { ...blank, phone: '512 555 0100' };
    expect(detailCorrection(cur, 'phone', '512 555 0100')).toBeNull();
    expect(detailCorrection(cur, 'phone', '   ')).toBeNull();
    expect(detailCorrection(cur, 'start_date', '2027-01-01')).toBeNull();
    expect(detailCorrection(cur, 'question', 'Because robots')).toBeNull();
  });
});
