import { describe, expect, it } from 'vitest';
import type { FillResult } from '../shared/types';
import { collectFields } from './fields';
import { greenhouseSearch } from './__fixtures__/greenhouseSchools';
import { enterValue, schoolSearches } from './fill';
import { matchOption } from './match';

const res = (): FillResult => ({ id: 'x', label: '', purpose: null, status: 'review', required: false });

/** Greenhouse's school box: a react-select that asks a server, answering after a delay. */
function schoolBox(schools: string[], delay = 1500) {
  document.body.innerHTML = `<form><label for="s">School</label><div class="select__control"><input id="s" role="combobox" aria-controls="sl" aria-autocomplete="list"><div id="shown"></div></div>
    <div id="sl" role="listbox"></div><label for="n">Name</label><input id="n"></form>`;
  const input = document.querySelector<HTMLInputElement>('#s')!;
  const list = document.querySelector('#sl')!;
  let timer = 0;
  input.addEventListener('input', () => {
    window.clearTimeout(timer);
    list.innerHTML = '<div role="option">Loading...</div>';
    const q = input.value.toLowerCase();
    timer = window.setTimeout(() => {
      const hits = schools.filter((s) => s.toLowerCase().includes(q));
      list.innerHTML = hits.map((s) => `<div role="option">${s}</div>`).join('') || '<div class="select__menu-notice--no-options">No options</div>';
      list.querySelectorAll<HTMLElement>('[role=option]').forEach((o) => o.addEventListener('click', () => {
        document.querySelector('#shown')!.innerHTML = `<div class="select__single-value">${o.textContent}</div>`;
        list.innerHTML = '';
      }));
    }, delay);
  });
  return collectFields(document).find((f) => f.label === 'School')!;
}

describe('schools in a list that searches a server', () => {
  it('searches the telling words of a name', () => {
    expect(schoolSearches('The University of Texas at Dallas')).toEqual([
      'University of Texas - Dallas',
      'The University of Texas at Dallas',
      'University of Texas at Dallas',
      'University of Texas, Dallas',
      'Dallas',
      'University of Texas',
      'Texas at Dallas',
      'Texas Dallas',
    ]);
    expect(schoolSearches('Princeton University')).toEqual(['Princeton University', 'Princeton']);
  });

  it('waits for slow results, and finds the school under another wording', async () => {
    const f = schoolBox(['Princeton Theological Seminary', 'Princeton University'], 1500);
    const r = res();
    await enterValue(f, 'edu_school', 'Princeton University', r);
    expect(r).toMatchObject({ status: 'filled', value: 'Princeton University' });
  }, 20000);

  it('chooses Other for a school the list lacks, and says to type it', async () => {
    const f = schoolBox(['Princeton University', 'Other'], 50);
    const r = res();
    await enterValue(f, 'edu_school', 'Example State University', r);
    expect(r.value).toBe('Other');
    expect(r.status).toBe('review');
    expect(r.note).toMatch(/not in the list, so Wera chose Other/);
  }, 30000);
});

describe("finding a school in Greenhouse's list (#307)", () => {
  /** What Autofill picks: the first search with a result the name matches, as fillCombobox does. */
  const found = (written: string) => {
    for (const term of schoolSearches(written)) {
      const hit = matchOption(greenhouseSearch(term).map((n) => ({ label: n, value: n })), written, 'school');
      if (hit) return hit.label;
    }
    return null;
  };

  it.each([
    ['University of Texas at Austin', 'University of Texas - Austin'],
    ['The University of Texas at Austin', 'University of Texas - Austin'],
    ['UT Austin', 'University of Texas - Austin'],
    ['University of Texas at Dallas', 'University of Texas - Dallas'],
    ['University of California, Berkeley', 'University of California - Berkeley'],
    ['UC Berkeley', 'University of California - Berkeley'],
    ['UCLA', 'University of California - Los Angeles'],
    ['University of California San Diego', 'University of California - San Diego'],
    ['MIT', 'Massachusetts Institute of Technology'],
    ['Massachusetts Institute of Technology', 'Massachusetts Institute of Technology'],
    ['Caltech', 'California Institute of Technology'],
    ['Georgia Tech', 'Georgia Institute of Technology'],
    ['Georgia Institute of Technology', 'Georgia Institute of Technology'],
    ['Carnegie Mellon University', 'Carnegie Mellon University'],
    ['CMU', 'Carnegie Mellon University'],
    ['University of Illinois Urbana-Champaign', 'University of Illinois - Urbana-Champaign'],
    ['UIUC', 'University of Illinois - Urbana-Champaign'],
    ['University of Michigan', 'University of Michigan - Ann Arbor'],
    ['Stanford University', 'Stanford University'],
    ['Harvard University', 'Harvard University'],
    ['Cornell University', 'Cornell University'],
    ['Columbia University', 'Columbia University'],
    ['Princeton University', 'Princeton University'],
    ['Yale University', 'Yale University'],
    ['University of Pennsylvania', 'University of Pennsylvania'],
    ['UPenn', 'University of Pennsylvania'],
    ['University of Washington', 'University of Washington'],
    ['University of Wisconsin-Madison', 'University of Wisconsin - Madison'],
    ['Purdue University', 'Purdue University - West Lafayette'],
    ['University of Southern California', 'University of Southern California'],
    ['USC', 'University of Southern California'],
    ['New York University', 'New York University'],
    ['NYU', 'New York University'],
    ['Northwestern University', 'Northwestern University'],
    ['Duke University', 'Duke University'],
    ['Johns Hopkins University', 'Johns Hopkins University'],
    ['Brown University', 'Brown University'],
    ['Dartmouth College', 'Dartmouth College'],
    ['Rice University', 'Rice University'],
    ['University of Virginia', 'University of Virginia'],
    ['University of North Carolina at Chapel Hill', 'University of North Carolina - Chapel Hill'],
    ['UNC', 'University of North Carolina - Chapel Hill'],
    ['University of Maryland, College Park', 'University of Maryland - College Park'],
    ['The Ohio State University', 'Ohio State University - Columbus'],
    ['Penn State', 'Pennsylvania State University - University Park'],
    ['Arizona State University', 'Arizona State University'],
    ['Rutgers University - New Brunswick', 'Rutgers, the State University of New Jersey - New Brunswick'],
    ['Northeastern University', 'Northeastern University'],
    ['Boston University', 'Boston University'],
    ['University of Utah', 'University of Utah'],
    ['UC Davis', 'University of California - Davis'],
    ['University of California, Irvine', 'University of California - Irvine'],
    ['Virginia Tech', 'Virginia Tech'],
    ['Stony Brook University', 'Stony Brook University - SUNY'],
    ['University of Waterloo', 'University of Waterloo'],
    ['University of Toronto', 'University of Toronto'],
    ['Imperial College London', 'Imperial College London'],
    ['University of Oxford', 'University of Oxford'],
    ['Tsinghua University', 'Tsinghua University'],
    ['Texas A&M University', 'Texas A&M University - College Station'],
  ])('%s is %s', (written, want) => {
    expect(found(written)).toBe(want);
  });

  it('takes no school rather than a wrong one', () => {
    for (const written of ['University of Texas', 'University of California', 'University of Nairobi', 'University of Lagos']) {
      expect(found(written), written).toBeNull();
    }
  });
});
