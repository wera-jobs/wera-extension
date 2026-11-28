import { describe, expect, it } from 'vitest';
import { companyKey, historyFor, titleKey } from './history';

describe('applying again (#274)', () => {
  it('matches companies and roles the way the server does', () => {
    expect(['Acme, Inc.', 'ACME', 'The Acme Company'].map(companyKey)).toEqual(['acme', 'acme', 'acme']);
    expect(companyKey('Globex Corporation')).toBe('globex');
    for (const [a, b] of [['Data Analyst - Austin, TX', 'Data Analyst (Remote)'], ['Data Analyst | Remote', 'data analyst'], ['Data Analyst [Hybrid]', 'Data Analyst, New York']]) {
      expect(titleKey(a!)).toBe(titleKey(b!));
    }
    expect(titleKey('Senior Data Analyst')).not.toBe(titleKey('Data Analyst'));
  });

  it("picks a card's company out of all recent applications and marks the same role", () => {
    const all = [
      { job_id: 1, title: 'Data Analyst - Austin, TX', status: 'applied', applied_at: '2026-11-01T00:00:00Z', url: '', same_role: false, company: 'Acme, Inc.' },
      { job_id: 2, title: 'Data Engineer', status: 'rejected', applied_at: '2026-10-01T00:00:00Z', url: '', same_role: false, company: 'ACME' },
      { job_id: 3, title: 'Data Analyst', status: 'applied', applied_at: '2026-11-02T00:00:00Z', url: '', same_role: false, company: 'Globex' },
    ];
    expect(historyFor(all, 'Acme', 'Data Analyst (Remote)').map((a) => [a.job_id, a.same_role])).toEqual([[1, true], [2, false]]);
    expect(historyFor(all, 'Initech', 'Data Analyst')).toEqual([]);
  });
});
