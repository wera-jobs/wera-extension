// The name of the event the submit watcher (in the page's main world)
// fires on a tab: random per tab, so a page's own scripts cannot claim an
// application was sent by firing Wera's event (#309). Kept in session
// storage, which content scripts cannot open, so a restarted worker
// gives the same name.

// One key per tab: two tabs opening at once must not lose each other's name (#448).
const keyOf = (tabId: number) => `wera.submitNames.${tabId}`;

export async function submitEventName(tabId: number): Promise<string> {
  const key = keyOf(tabId);
  const got = await chrome.storage.session.get(key).catch((): Record<string, unknown> => ({}));
  if (typeof got[key] === 'string') return got[key];
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  const name = `wera:submit-${[...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
  await chrome.storage.session.set({ [key]: name }).catch(() => {});
  return name;
}

/** Forgets a closed tab's name. */
export async function forgetSubmitName(tabId: number): Promise<void> {
  await chrome.storage.session.remove(keyOf(tabId)).catch(() => {});
}
