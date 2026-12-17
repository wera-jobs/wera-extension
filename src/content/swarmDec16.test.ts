// Fixes from the Dec 16 extension test swarm (headed Chromium on live forms).
import { describe, expect, it } from 'vitest';
import { matchOption } from './match';
import { classify } from './classify';
import { collectFields } from './fields';
import type { Option } from './fields';

const opts = (...labels: string[]): Option[] => labels.map((label) => ({ label, value: label }));

describe('UK ethnicity lists (#407)', () => {
  const monzo = opts(
    'Asian or Asian British: Bangladeshi', 'Asian or Asian British: Chinese', 'Asian or Asian British: Indian',
    'White: English, Welsh, Scottish, Northern Irish or British', 'White: Irish', 'Black or Black British: African', 'Black or Black British: Caribbean',
    'Prefer not to say',
  );
  it('picks no specific background the user never gave', () => {
    expect(matchOption(monzo, 'Asian', 'race')).toBeNull();
    expect(matchOption(monzo, 'White', 'race')).toBeNull();
    expect(matchOption(monzo, 'Black or African American', 'race')).toBeNull();
  });
  it('still picks the one broad option, and US lists as before', () => {
    expect(matchOption(opts('Asian', 'Asian or Asian British: Indian', 'White'), 'Asian', 'race')?.label).toBe('Asian');
    expect(matchOption(opts('White (Not Hispanic or Latino)', 'Asian (Not Hispanic or Latino)', 'Black or African American'), 'Asian', 'race')?.label).toBe('Asian (Not Hispanic or Latino)');
  });
});

describe('"I identify as: Cisgender / Transgender" (#409)', () => {
  it('reads the question from its choices and answers no with cisgender', () => {
    document.body.innerHTML = '<label for="f">I identify as:</label><select id="f"><option value="">Select</option><option>Cisgender</option><option>Transgender</option><option>I prefer not to answer</option></select>';
    expect(classify(collectFields(document)[0]!)).toBe('transgender');
    const o = opts('Cisgender', 'Transgender', 'I prefer not to answer');
    expect(matchOption(o, 'no', 'transgender')?.label).toBe('Cisgender');
    expect(matchOption(o, 'yes', 'transgender')?.label).toBe('Transgender');
    expect(matchOption(opts('Yes', 'No'), 'no', 'transgender')?.label).toBe('No');
  });
});
