import { useCallback, useEffect, useState } from 'react';
import { cleanRules, RULES_KEY, switchedOff, type RemoteRules } from '../shared/remoteRules';
import { DEFAULT_SETTINGS, loadUserSettings, saveSettings, SETTINGS_KEY, type Settings } from '../shared/settings';

/**
 * The settings in force, kept in step with other extension pages and with the remote switches.
 * The user's own choices are kept apart (#267): a switch the server turned off is off while it lasts,
 * and saving a change never writes that off into the user's preferences.
 */
export function useSettings(): [Settings, (patch: Partial<Settings>) => void] {
  const [own, setOwn] = useState<Settings>(DEFAULT_SETTINGS);
  const [rules, setRules] = useState<RemoteRules | null>(null);
  useEffect(() => {
    void loadUserSettings().then(setOwn).catch(() => {});
    void chrome.storage.local.get(RULES_KEY).then((g) => setRules(cleanRules((g[RULES_KEY] as { rules?: unknown } | undefined)?.rules)), () => {});
    const onChanged = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area !== 'local') return;
      if (changes[SETTINGS_KEY]) setOwn({ ...DEFAULT_SETTINGS, ...(changes[SETTINGS_KEY].newValue as Partial<Settings>) });
      if (changes[RULES_KEY]) setRules(cleanRules((changes[RULES_KEY].newValue as { rules?: unknown } | undefined)?.rules));
    };
    chrome.storage.onChanged?.addListener(onChanged);
    return () => chrome.storage.onChanged?.removeListener(onChanged);
  }, []);
  const update = useCallback((patch: Partial<Settings>) => {
    setOwn((s) => {
      const next = { ...s, ...patch };
      void saveSettings(next);
      return next;
    });
  }, []);
  return [switchedOff(own, rules), update];
}
