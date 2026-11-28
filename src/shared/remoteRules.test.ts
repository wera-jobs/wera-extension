import { JSDOM } from 'jsdom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { classify } from '../content/classify';
import { collectFields } from '../content/fields';
import { siteFor } from '../content/sites';
import { act, renderHook, waitFor } from '@testing-library/react';
import { useSettings } from '../panel/useSettings';
import { cleanRules, pattern, RULES_KEY, setRemoteRules, switchedOff } from './remoteRules';

afterEach(() => setRemoteRules(null));

const at = (url: string, html: string) => new JSDOM(`<!doctype html><body>${html}</body>`, { url }).window.document;

describe('site rules as data (#143)', () => {
  it('keeps only well-formed rules: short patterns, real selectors, false switches', () => {
    const r = cleanRules({
      version: 1, switches: { aiSuggest: false, assist: true },
      aliases: [['^years? in role$', 'years_experience'], ['(', 'email'], ['x'.repeat(300), 'email']],
      sites: [{ name: 'Acme ATS', hosts: 'acmeats\\.com$', fields: [['cand_fn', 'first_name']], next: ['#go'] }, { name: 'Bad', hosts: '[' }],
    })!;
    expect(r.aliases).toEqual([['^years? in role$', 'years_experience']]);
    expect(r.sites!.map((s) => s.name)).toEqual(['Acme ATS']);
    expect(r.switches).toEqual({ aiSuggest: false });
    expect(cleanRules({ version: 2 })).toBeNull();
  });

  it('a site from the rules names its fields, Next button and gate, without a release', () => {
    setRemoteRules(cleanRules({ version: 1, sites: [{ name: 'Acme ATS', hosts: 'acmeats\\.com$', fields: [['cand_fn', 'first_name'], ['cand_ref', null]], next: ['#go'], gate: [['#login', 'Sign in to Acme first.']] }] }));
    const doc = at('https://jobs.acmeats.com/apply', '<form><label for="a">Given</label><input id="a" name="cand_fn"><label for="r">Email</label><input id="r" name="cand_ref"><button id="go" type="button">Weiter</button></form><div id="login"></div>');
    expect(siteFor(doc)?.name).toBe('Acme ATS');
    expect(collectFields(doc).map((f) => classify(f))).toEqual(['first_name', null]);
    expect(siteFor(doc)?.next?.(doc)?.textContent).toBe('Weiter');
    expect(siteFor(doc)?.gate?.(doc)).toBe('Sign in to Acme first.');
  });

  it('a label alias from the rules comes before the built-in reading', () => {
    setRemoteRules(cleanRules({ version: 1, aliases: [['^years in role$', 'years_experience']] }));
    const doc = at('https://example.com/apply', '<form><label for="y">Years in role</label><input id="y"></form>');
    expect(collectFields(doc).map((f) => classify(f))).toEqual(['years_experience']);
  });

  it('a switch turns a feature off everywhere, and never on', () => {
    const rules = cleanRules({ version: 1, switches: { aiSuggest: false, assist: true } });
    expect(switchedOff({ aiSuggest: true, assist: false, debug: false }, rules)).toEqual({ aiSuggest: false, assist: false, debug: false });
  });

  it('rejects patterns that could run for ages on a long label (#267)', () => {
    for (const bad of ['(a+)+$', '(\\w*)*x', '(x{2,})+', '(a|aa)+', '(\\d)\\1', '(?<=foo)bar']) expect(pattern(bad), bad).toBeNull();
    for (const good of ['^years? in role$', 'cand_(fn|ln)', 'first\\s*name', '\\bcrd\\b']) expect(pattern(good), good).not.toBeNull();
    const r = cleanRules({ version: 1, aliases: [['(a+)+$', 'email'], ['^crd$', 'license']] })!;
    expect(r.aliases).toEqual([['^crd$', 'license']]);
  });
});

describe('remote switches never stick (#267)', () => {
  it('a switch is off while the server says so, and saving a change keeps the user\'s own choice', async () => {
    const store: Record<string, unknown> = { 'wera.settings': { aiSuggest: true }, [RULES_KEY]: { at: 1, rules: { version: 1, switches: { aiSuggest: false } } } };
    const listeners = new Set<(c: Record<string, chrome.storage.StorageChange>, a: string) => void>();
    vi.stubGlobal('chrome', { storage: {
      local: {
        get: async (k: string | string[]) => Object.fromEntries((Array.isArray(k) ? k : [k]).filter((x) => x in store).map((x) => [x, store[x]])),
        set: async (o: Record<string, unknown>) => void Object.assign(store, o),
      },
      onChanged: { addListener: (f: never) => listeners.add(f), removeListener: (f: never) => listeners.delete(f) },
    } });
    const { result, unmount } = renderHook(() => useSettings());
    await waitFor(() => expect(result.current[0].aiSuggest).toBe(false));
    act(() => result.current[1]({ learn: false }));
    expect(store['wera.settings']).toMatchObject({ aiSuggest: true, learn: false });
    // The server lifts the switch: the user's choice is back at once.
    act(() => listeners.forEach((f) => f({ [RULES_KEY]: { newValue: { at: 2, rules: { version: 1 } } } }, 'local')));
    await waitFor(() => expect(result.current[0].aiSuggest).toBe(true));
    unmount();
    vi.unstubAllGlobals();
  });
});
