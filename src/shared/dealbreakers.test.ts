import { describe, expect, it } from 'vitest';
import { dealbreakers } from './dealbreakers';

const posting = `About the role. You'll build data pipelines for our analytics team.
Requirements: A minimum of 8 years of professional experience is required. Active Secret security clearance required.
This position is fully on-site in Arlington, VA. We are unable to sponsor or take over sponsorship of an employment visa at this time.`;

describe('dealbreakers before filling (#273)', () => {
  it("finds what rules this person out, with the posting's own sentence", () => {
    const got = dealbreakers(posting, { needs_sponsorship: 'yes', security_clearance: '', work_preference: 'remote', years_experience: '3' });
    expect(got.map((d) => d.kind).sort()).toEqual(['clearance', 'onsite', 'sponsorship', 'years']);
    expect(got.find((d) => d.kind === 'sponsorship')?.quote).toMatch(/^We are unable to sponsor/);
    expect(got.find((d) => d.kind === 'years')?.why).toBe('It asks for 8+ years, and you have 3');
  });

  it("says nothing the person's own details settle the other way", () => {
    expect(dealbreakers(posting, { needs_sponsorship: 'no', security_clearance: 'Secret', work_preference: 'onsite', years_experience: '9' })).toEqual([]);
    expect(dealbreakers('Hybrid role, 2 days a week in office. Visa sponsorship available.', { needs_sponsorship: 'yes', work_preference: 'remote' })).toEqual([]);
  });

  it('runs well under 50 ms on a long posting', () => {
    const long = Array.from({ length: 200 }, () => posting).join(' ');
    const t = performance.now();
    dealbreakers(long, { needs_sponsorship: 'yes', work_preference: 'remote', years_experience: '3' });
    expect(performance.now() - t).toBeLessThan(50);
  });
});
