import { describe, expect, it } from 'vitest';
import type { FieldPlan } from '../shared/types';
import { asSalaryOffer, followUpOf, isGuess, isSalary, mayChoose, needsYou, needsDraft, needsLetter, needsSuggestion, parsedDifferently, readsLikeAnswer, rowsFor, type Row } from './rows';

const row = (over: Partial<Row>): Row => ({
  id: 'w1', label: 'Field', purpose: null, kind: 'text', options: [], required: false, current: '', value: '', source: null, group: 'other', checked: false, ...over,
});

describe('which rows Wera fills, asks the AI about, or drafts', () => {
  it('fills what it knows into empty fields, never consents, and leaves what the page shows', () => {
    const fields: FieldPlan[] = [
      row({ id: 'a', value: 'Ada', group: 'details', source: 'details' }),
      row({ id: 'b', value: 'yes', group: 'consent' }),
      row({ id: 'c', value: 'Ada', current: 'Ada', group: 'details' }),
    ];
    expect(rowsFor({ fields, next: null, errors: 0 }).map((r) => [r.id, r.checked, r.status])).toEqual([['a', true, undefined], ['b', false, undefined], ['c', false, 'already']]);
  });

  it('offers a salary instead of entering it, with the posting\'s currency when it differs', () => {
    // The 19 Nov live test: 120000 went into a role in Europe unasked.
    const fields: FieldPlan[] = [row({ id: 's', label: 'Expected salary', purpose: 'salary_expectation', value: '120000', group: 'details', source: 'details' })];
    const [s] = rowsFor({ fields, next: null, errors: 0 }, {}, '€70K – €90K a year');
    expect(s).toMatchObject({ checked: false, confirm: true });
    expect(s!.note).toMatch(/check it for this job; the posting pays in €/);
    expect(isGuess(s!)).toBe(true);
    expect(rowsFor({ fields, next: null, errors: 0 }, {}, '$100K – $120K a year')[0]!.note).not.toMatch(/pays in/);
    expect(isSalary(row({ label: 'What are your compensation expectations?' }))).toBe(true);
    expect(isSalary(row({ label: 'Our salary range for this role is listed above. Do you agree?' }))).toBe(false);
    expect(asSalaryOffer(row({ value: '90000', source: 'ai', checked: true, label: 'Desired salary' })).checked).toBe(false);
  });

  it('never asks the AI how the person says their name', () => {
    // The 19 Nov final live run: Duolingo's "How do you pronounce your name? (e.g., 'An-na' or 'Ah-na')" got "Alex".
    const label = "How do you pronounce your name? (e.g., 'An-na' or 'Ah-na')";
    expect(needsSuggestion(row({ label, group: 'other' }))).toBe(false);
    expect(needsDraft(row({ label, group: 'questions', kind: 'textarea', purpose: 'question' }))).toBe(false);
  });

  it('never asks the AI about work rights in another country', () => {
    expect(needsSuggestion(row({ group: 'details', purpose: 'needs_sponsorship', abroad: true, label: 'Will you need sponsorship to work in the UK?' }))).toBe(false);
    expect(needsSuggestion(row({ group: 'details', purpose: 'needs_sponsorship', label: 'Will you need sponsorship?' }))).toBe(true);
    // Listed for the person even when the form doesn't require it.
    expect(needsYou([row({ id: 'x', abroad: true, required: false, note: 'for work in Japan: answer it yourself' })]).map((r) => r.id)).toEqual(['x']);
  });

  it('never asks the AI about self-identification or who referred the user', () => {
    // A checklist ("Which of these tools have you used?") is asked; a single consent box never is.
    expect(needsSuggestion(row({ group: 'questions', kind: 'checkboxes', label: 'Which of these tools have you used?', options: ['Python', 'SQL', 'Go'] }))).toBe(true);
    expect(needsSuggestion(row({ group: 'consent', kind: 'checkbox', label: 'I agree to the terms' }))).toBe(false);
    expect(needsSuggestion(row({ group: 'details', purpose: 'years_experience' }))).toBe(true);
    expect(needsSuggestion(row({ group: 'details', purpose: 'referral' }))).toBe(false);
    expect(needsSuggestion(row({ group: 'self_id', purpose: 'lgbtq', kind: 'select' }))).toBe(false);
    expect(needsSuggestion(row({ group: 'questions', purpose: 'question', kind: 'textarea' }))).toBe(false);
  });

  it('drafts real questions, not an optional "Additional information" box', () => {
    const q = (label: string, required = false) => row({ label, required, group: 'questions', purpose: 'question', kind: 'textarea' });
    expect(needsDraft(q('Why do you want to join Figma?'))).toBe(true);
    expect(needsDraft(q('Additional Information'))).toBe(false);
    expect(needsDraft(q('Anything else you would like us to know?'))).toBe(false);
    expect(needsDraft(q('Additional information', true))).toBe(true);
  });

  it('writes a cover letter only where the form insists or asks for one by name', () => {
    const letter = (over: Partial<Row>) => row({ purpose: 'cover_letter', group: 'documents', kind: 'file', label: 'Cover Letter', ...over });
    expect(needsLetter(letter({}))).toBe(true);
    expect(needsLetter(letter({ kind: 'textarea', label: 'Motivation letter' }))).toBe(true);
    // Lever's optional "Additional information" takes a letter Wera has, but is not worth writing one for.
    expect(needsLetter(letter({ kind: 'textarea', label: 'Additional information' }))).toBe(false);
    expect(needsLetter(letter({ kind: 'textarea', label: 'Additional information', required: true }))).toBe(true);
    // A letter Wera has, or one already on the page, needs nothing.
    expect(needsLetter(letter({ value: '\u0000letter' }))).toBe(false);
    expect(needsLetter(letter({ current: 'Letter.pdf' }))).toBe(false);
  });
});

describe('traps', () => {
  const open = (over: Partial<Row>) => row({ label: 'Why do you want to join us?', purpose: 'question', kind: 'textarea', required: true, group: 'questions', ...over });

  it('never sends a trap to the AI, nor drafts it', () => {
    expect(needsDraft(open({}))).toBe(true);
    expect(needsDraft(open({ trap: 'asks_about_ai' }))).toBe(false);
    expect(needsSuggestion(open({ kind: 'text', group: 'other', purpose: null, trap: 'human_check' }))).toBe(false);
    expect(needsSuggestion(open({ kind: 'text', group: 'other', purpose: null }))).toBe(true);
  });

  it('drafts nothing where the form asks for the applicant\'s own words', () => {
    expect(needsDraft(open({ ownWords: true }))).toBe(false);
  });

  it('skips AI suggestion, drafting, and cover letter on never-fill rows (#282)', () => {
    expect(needsDraft(open({ never: true }))).toBe(false);
    expect(needsSuggestion(open({ kind: 'text', group: 'other', purpose: null, never: true }))).toBe(false);
    expect(needsLetter(row({ purpose: 'cover_letter', group: 'documents', kind: 'file', label: 'Cover Letter', never: true }))).toBe(false);
  });

  it('takes a bare number for no answer to an open question', () => {
    expect(readsLikeAnswer(open({}), '0')).toBe(false);
    expect(readsLikeAnswer(open({}), ' 42. ')).toBe(false);
    expect(readsLikeAnswer(open({}), 'Two weeks')).toBe(true);
    expect(readsLikeAnswer(open({ kind: 'text', purpose: 'years_experience' }), '5')).toBe(true);
  });
});

describe('follow-up questions', () => {
  const asks = row({ id: 'q', label: 'Have you worked here before?', kind: 'radio', status: 'filled', result: 'No' });
  const then = (label: string, question = asks) => followUpOf([row({ id: 'x', label: 'Email' }), question, row({ id: 'f', label })], 2);

  it('apply on the answer they name', () => {
    expect(then('If yes, please explain')).toMatchObject({ applies: false, said: 'No' });
    expect(then('If no, why not?')).toMatchObject({ applies: true });
    expect(then('If you answered "yes", tell us when')).toMatchObject({ applies: false });
    expect(then('If other, please specify')).toMatchObject({ applies: false });
    expect(then('If other, please specify', { ...asks, result: 'Other' })).toMatchObject({ applies: true });
  });

  it('wait for an answer they can tell from', () => {
    expect(then('If yes, please explain', { ...asks, status: undefined, result: undefined })?.applies).toBeNull();
    expect(then('If yes, please explain', { ...asks, status: undefined, result: undefined, source: 'ai', value: 'Yes', checked: false })?.applies).toBeNull();
    expect(then('If yes, please explain', { ...asks, result: 'Sometimes' })?.applies).toBeNull();
  });

  it('read an answer already on the page', () => {
    expect(then('If yes, please explain', { ...asks, status: undefined, result: undefined, current: 'Yes' })?.applies).toBe(true);
  });

  it('look past another follow-up to the question', () => {
    const rows = [asks, row({ id: 'a', label: 'If yes, when?' }), row({ id: 'b', label: 'If yes, where?' })];
    expect(followUpOf(rows, 2)?.question.id).toBe('q');
  });

  it('are nothing else', () => {
    expect(followUpOf([asks, row({ id: 'f', label: 'What makes you a good fit?' })], 1)).toBeNull();
    expect(followUpOf([row({ id: 'f', label: 'If yes, explain' })], 0)).toBeNull();
  });
});

describe('guesses', () => {
  const guess = (over: Partial<Row>) => row({ value: 'x', source: 'ai', ...over });

  it('are AI answers Wera did not trust enough to enter', () => {
    expect(isGuess(guess({}))).toBe(true);
    expect(isGuess(guess({ checked: true }))).toBe(false);
    expect(isGuess(guess({ status: 'filled' }))).toBe(false);
    expect(isGuess(guess({ value: '' }))).toBe(false);
    expect(isGuess(guess({ source: 'details' }))).toBe(false);
  });
});

describe('which inferred answers Wera may enter for the user to check', () => {
  const heard = row({ kind: 'select', options: ['LinkedIn', 'Job board', 'Referral', 'Other'] });

  it('enters one of several listed choices', () => {
    expect(mayChoose(heard, 'LinkedIn')).toBe(true);
    expect(mayChoose(row({ kind: 'listbox', options: ['0-2 years', '3-5 years', '6+ years'] }), '3-5 years')).toBe(true);
  });

  it('never a yes or no: a wrong yes claims what is not so, and a wrong no can end the application', () => {
    expect(mayChoose(row({ kind: 'radio', options: ['Yes', 'No'] }), 'No')).toBe(false);
    expect(mayChoose(row({ kind: 'select', options: ['Yes', 'No', 'Prefer not to say'] }), 'Yes')).toBe(false);
    // The third way out of a yes/no question is no better a guess.
    expect(mayChoose(row({ kind: 'select', options: ['Yes', 'No', 'Maybe later'] }), 'Maybe later')).toBe(false);
  });

  it('never a refusal, "Other", or a value the list does not hold', () => {
    expect(mayChoose(heard, 'Other')).toBe(false);
    expect(mayChoose(row({ kind: 'select', options: ['None', 'Secret', 'Top Secret'] }), 'None')).toBe(false);
    expect(mayChoose(row({ kind: 'select', options: ['A1', 'B2', 'I do not speak German'] }), 'I do not speak German')).toBe(false);
    expect(mayChoose(heard, 'A friend')).toBe(false);
  });

  it('never typed text, a consent, self-identification or a trap', () => {
    expect(mayChoose(row({ kind: 'text' }), 'LinkedIn')).toBe(false);
    expect(mayChoose({ ...heard, group: 'consent' }, 'LinkedIn')).toBe(false);
    expect(mayChoose({ ...heard, group: 'self_id' }, 'LinkedIn')).toBe(false);
    expect(mayChoose({ ...heard, trap: 'decoy_field' }, 'LinkedIn')).toBe(false);
  });
});

describe('choosing from a checklist', () => {
  const list = { kind: 'checkboxes' as const, options: ['Python', 'SQL', 'Go', 'None of these'], trap: undefined, group: 'questions' as const };
  it('enters an inferred set of ticks when every one is on the list', () => {
    expect(mayChoose(list, 'Python | SQL')).toBe(true);
    expect(mayChoose(list, 'Python | Rust')).toBe(false);
    expect(mayChoose(list, 'None of these')).toBe(false);
    expect(mayChoose({ ...list, group: 'consent' }, 'Python')).toBe(false);
  });
});

describe('read differently (#418)', () => {
  it('does not count a phone box holding only its dial code', () => {
    const base = { kind: 'text', status: undefined, source: 'details', drafted: false } as const;
    const rows = [
      { ...base, id: 'p', purpose: 'phone', value: '+1 214 555 0147', current: '+31' },
      { ...base, id: 'c', purpose: 'city', value: 'Dallas', current: 'Amsterdam' },
    ] as unknown as Row[];
    expect(parsedDifferently(rows).map((r) => r.id)).toEqual(['c']);
  });
});
