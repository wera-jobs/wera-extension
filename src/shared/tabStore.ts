// What Wera keeps about one tab, in session storage under a key of its
// own ("wera.flows.12"): two tabs working at once never write over each
// other's (#448), and a closed tab's keys go at once.
import { session } from './session';

/** Everything kept per tab. */
const NAMES = ['wera.tabJobs', 'wera.tabPages', 'wera.flows', 'wera.applying', 'wera.tabOpen', 'wera.handoffs'] as const;
export type TabStore = (typeof NAMES)[number];

export const tabKey = (name: TabStore, tabId: number) => `${name}.${tabId}`;

export async function readTab<T>(name: TabStore, tabId: number): Promise<T | undefined> {
  const key = tabKey(name, tabId);
  return (await session().get(key))[key] as T | undefined;
}

export async function writeTab(name: TabStore, tabId: number, value: unknown): Promise<void> {
  const key = tabKey(name, tabId);
  if (value == null) await session().remove(key);
  else await session().set({ [key]: value });
}

/** Forgets a closed tab. */
export async function forgetTab(tabId: number): Promise<void> {
  await session().remove(NAMES.map((n) => tabKey(n, tabId)));
}
