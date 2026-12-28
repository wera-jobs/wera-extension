// Undo autofill (#271): each field's state from just before Wera first
// wrote to it, kept in this frame, so the whole fill or one field can be
// put back. Only the first write counts: "Fill again" never makes Wera's
// own value the thing Undo returns to.
import { ariaChecked, collectFields, isRichText, type Field } from './fields';
import { comboboxChoice, enterValue, press, setNativeValue, setRichText, uploadedFileName, wait } from './fill';

type Before =
  | { kind: 'text'; value: string; rich: boolean }
  | { kind: 'select'; index: number }
  | { kind: 'checked'; states: boolean[] }
  | { kind: 'file'; files: File[] }
  | { kind: 'choice'; value: string };

interface Kept { label: string; before: Before; shown: string; /** What the field held once Wera had filled it. */ wera?: string }

const kept = new Map<string, Kept>();

const checkedOf = (el: Element) => (el instanceof HTMLInputElement ? el.checked : ariaChecked(el));

/** What a field holds now, in a form it can be put back from. */
function capture(f: Field, shown: string): Kept {
  const el = f.el as HTMLInputElement;
  switch (f.kind) {
    case 'text':
    case 'textarea':
      return { label: f.label, shown, before: isRichText(f.el) ? { kind: 'text', value: f.el.textContent ?? '', rich: true } : { kind: 'text', value: el.value, rich: false } };
    case 'select':
      return { label: f.label, shown, before: { kind: 'select', index: (f.el as HTMLSelectElement).selectedIndex } };
    case 'checkbox':
      return { label: f.label, shown, before: { kind: 'checked', states: [checkedOf(f.el)] } };
    case 'radio':
    case 'checkboxes':
      return { label: f.label, shown, before: { kind: 'checked', states: f.options.map((o) => checkedOf(o.el!)) } };
    case 'file':
      return { label: f.label, shown, before: { kind: 'file', files: [...(el.files ?? [])] } };
    default:
      // Buttons, comboboxes and listboxes: their shown choice, put back by choosing it again.
      return { label: f.label, shown, before: { kind: 'choice', value: f.kind === 'combobox' ? comboboxChoice(el) : shown } };
  }
}

/** Notes a field's state before Wera writes to it, the first time only. True when this call noted it. */
export function rememberBefore(f: Field, shown: string): boolean {
  if (kept.has(f.id)) return false;
  kept.set(f.id, capture(f, shown));
  return true;
}

/** What the field holds after Wera filled it: Undo leaves a field alone once the person changed that (#445). */
export function rememberAfter(id: string, shown: string): void {
  const k = kept.get(id);
  if (k) k.wera = shown;
}

/** Wera did not fill it after all, and the page still shows what it had: nothing to put back. */
export function forgetBefore(id: string): void {
  kept.delete(id);
}

/** Ids of the fields Undo can put back. */
export function undoable(): string[] {
  return [...kept.keys()];
}

/** changed: the person changed it after Wera, so it stays as they left it. */
export interface Reverted { id: string; ok: boolean; changed?: boolean; note?: string }

const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/** Whether a field still holds what Wera left in it: the page may have put a phone or a date in its own shape since. */
function sameValue(now: string, wera: string): boolean {
  const [a, b] = [plain(now), plain(wera)];
  return a === b || (/^\d{7,}$/.test(a) && /^\d{7,}$/.test(b) && (a.endsWith(b) || b.endsWith(a)));
}

/** Puts fields back as they were before Wera filled them (all, or the given ids). */
export async function revert(root: ParentNode, ids?: string[], currentValue?: (f: Field) => string): Promise<Reverted[]> {
  const fields = new Map(collectFields(root).map((f) => [f.id, f]));
  const out: Reverted[] = [];
  for (const id of ids ?? [...kept.keys()]) {
    const k = kept.get(id);
    if (!k) continue;
    const f = fields.get(id) ?? collectFields(root).find((x) => x.label === k.label) ?? null;
    if (!f || !f.el.isConnected) {
      out.push({ id, ok: false, note: 'this field is no longer on the page' });
      continue;
    }
    // Undoing everything never takes the person's own work; undoing one field is their choice.
    if (!ids && currentValue && k.wera !== undefined && !sameValue(currentValue(f), k.wera)) {
      kept.delete(id);
      out.push({ id, ok: false, changed: true });
      continue;
    }
    try {
      const ok = await putBack(f, k.before);
      out.push(ok ? { id, ok } : { id, ok, note: 'Wera could not clear this one: change it on the page' });
      if (ok) kept.delete(id);
    } catch (e) {
      out.push({ id, ok: false, note: e instanceof Error ? e.message : String(e) });
    }
  }
  return out;
}

async function putBack(f: Field, b: Before): Promise<boolean> {
  switch (b.kind) {
    case 'text':
      if (b.rich) return setRichText(f.el, b.value);
      setNativeValue(f.el as HTMLInputElement, b.value);
      return true;
    case 'select': {
      const sel = f.el as HTMLSelectElement;
      sel.selectedIndex = b.index;
      sel.dispatchEvent(new Event('input', { bubbles: true }));
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    }
    case 'checked': {
      const els = f.kind === 'checkbox' ? [f.el] : f.options.map((o) => o.el!);
      els.forEach((el, i) => {
        const want = b.states[i] ?? false;
        if (checkedOf(el) === want) return;
        // A radio can't be unticked by a click: clear it the way the browser would.
        if (!want && el instanceof HTMLInputElement && el.type === 'radio') {
          el.checked = false;
          el.dispatchEvent(new Event('change', { bubbles: true }));
        } else press(el);
      });
      return els.every((el, i) => checkedOf(el) === (b.states[i] ?? false));
    }
    case 'file': {
      const input = f.el as HTMLInputElement;
      const dt = new DataTransfer();
      b.files.forEach((file) => dt.items.add(file));
      input.files = dt.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
      if (b.files.length) return true;
      // A site that uploads at once keeps the file whatever the box holds: say so (#492).
      await wait(150);
      return !input.isConnected || !uploadedFileName(input);
    }
    case 'choice': {
      if (!b.value) {
        // A custom dropdown back to empty: its own clear control, when it has one.
        // Looked for around the box, never past a neighbour's field (the box's own class says "select" too).
        const CLEAR = '[aria-label*="clear" i], [class*="clear-indicator" i], [class*="clearIndicator" i]';
        let clear: HTMLElement | null = null;
        for (let n = f.el.parentElement, i = 0; n && i < 6 && !clear; i++, n = n.parentElement) {
          if (n.querySelectorAll('input:not([type="hidden"]), select, textarea').length > 1) break;
          clear = n.querySelector<HTMLElement>(CLEAR);
        }
        if (!clear) return false;
        press(clear);
        return true;
      }
      const res = { id: f.id, label: f.label, purpose: null, status: 'review' as const, required: false };
      await enterValue(f, null, b.value, res, true);
      return true;
    }
  }
}

/** For tests: forget everything kept. */
export function resetUndo(): void {
  kept.clear();
}
