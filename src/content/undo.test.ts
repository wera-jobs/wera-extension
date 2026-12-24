import { beforeEach, describe, expect, it } from 'vitest';
import { applyItems, currentValue, planForm } from './plan';
import { resetUndo, revert, undoable } from './undo';

beforeEach(() => resetUndo());

const form = () => {
  document.body.innerHTML = `<form>
    <label for="a">First name</label><input id="a" value="Typed by me">
    <label for="b">City</label><input id="b">
    <label for="s">Country</label><select id="s"><option value="">Select…</option><option>Canada</option><option>United States</option></select>
    <label><input type="checkbox" id="k"> Text me about this application</label>
  </form>`;
  return planForm(document, {} as never).fields.map((f) => f.id);
};
const val = (id: string) => (document.getElementById(id) as HTMLInputElement).value;

describe('Undo autofill (#271)', () => {
  it('puts every field back as it was before Wera filled it, even after Fill again', async () => {
    const [a, b, s, k] = form();
    await applyItems(document, [{ id: a!, value: 'Ada' }, { id: b!, value: 'Dallas' }, { id: s!, value: 'United States' }, { id: k!, value: 'yes' }]);
    // Fill again: Undo still returns to the person's own state, not Wera's first fill.
    await applyItems(document, [{ id: b!, value: 'Austin' }]);
    expect([val('a'), val('b'), (document.getElementById('s') as HTMLSelectElement).value, (document.getElementById('k') as HTMLInputElement).checked]).toEqual(['Ada', 'Austin', 'United States', true]);
    const back = await revert(document);
    expect(back.every((r) => r.ok)).toBe(true);
    expect([val('a'), val('b'), (document.getElementById('s') as HTMLSelectElement).value, (document.getElementById('k') as HTMLInputElement).checked]).toEqual(['Typed by me', '', '', false]);
    expect(undoable()).toEqual([]);
  });

  it('puts back one field and leaves the rest', async () => {
    const [a, b] = form();
    await applyItems(document, [{ id: a!, value: 'Ada' }, { id: b!, value: 'Dallas' }]);
    expect(await revert(document, [b!])).toEqual([{ id: b, ok: true }]);
    expect([val('a'), val('b')]).toEqual(['Ada', '']);
    expect(undoable()).toEqual([a]);
  });

  it("leaves what the person changed after Wera, and what Wera never filled (#445)", async () => {
    const [a, b, s] = form();
    // Wera has no such choice for the dropdown: it stays empty, for the person.
    const res = await applyItems(document, [{ id: a!, value: 'Ada' }, { id: b!, value: 'Dallas' }, { id: s!, value: 'Atlantis' }]);
    expect(res[2]!.status).toBe('review');
    (document.getElementById('b') as HTMLInputElement).value = 'Plano';
    (document.getElementById('s') as HTMLSelectElement).selectedIndex = 1;
    const back = await revert(document, undefined, currentValue);
    expect(back).toEqual([{ id: a, ok: true }, { id: b, ok: false, changed: true }]);
    expect([val('a'), val('b'), val('s')]).toEqual(['Typed by me', 'Plano', 'Canada']);
  });

  it("knows its own value in the page's shape, and puts one field back when asked for it", async () => {
    const [a, b] = form();
    await applyItems(document, [{ id: a!, value: '4695550101' }, { id: b!, value: 'Dallas' }]);
    (document.getElementById('a') as HTMLInputElement).value = '(469) 555-0101';
    (document.getElementById('b') as HTMLInputElement).value = 'Plano';
    expect(await revert(document, [b!], currentValue)).toEqual([{ id: b, ok: true }]);
    expect(await revert(document, undefined, currentValue)).toEqual([{ id: a, ok: true }]);
    expect([val('a'), val('b')]).toEqual(['Typed by me', '']);
  });
});
