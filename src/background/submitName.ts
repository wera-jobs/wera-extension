// The name of the event the submit watcher (in the page's main world)
// fires on a tab: random per tab, so a page's own scripts cannot claim an
// application was sent by firing Wera's event (#309). Kept in session
// storage, which content scripts cannot open, so a restarted worker
// gives the same name.

const KEY = 'wera.submitNames';

export async function submitEventName(tabId: number): Promise<string> {
  const got = await chrome.storage.session.get(KEY).catch((): Record<string, unknown> => ({}));
  const names = (got[KEY] as Record<string, string> | undefined) ?? {};
  const have = names[tabId];
  if (have) return have;
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  const name = `wera:submit-${[...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
  await chrome.storage.session.set({ [KEY]: { ...names, [tabId]: name } }).catch(() => {});
  return name;
}

/** Forgets a closed tab's name. */
export async function forgetSubmitName(tabId: number): Promise<void> {
  const got = await chrome.storage.session.get(KEY).catch((): Record<string, unknown> => ({}));
  const names = got[KEY] as Record<string, string> | undefined;
  if (!names || !(tabId in names)) return;
  const { [tabId]: _gone, ...rest } = names;
  await chrome.storage.session.set({ [KEY]: rest }).catch(() => {});
}
