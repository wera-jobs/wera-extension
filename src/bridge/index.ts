// Runs on the user's Wera dashboard only (registered for the server they
// signed in to). It lets the dashboard and the extension talk: the
// dashboard says which job it is opening and when it changed something;
// the extension says when it did. Only job ids and URLs pass through.
import { BRIDGE_FROM_DASHBOARD, BRIDGE_FROM_EXTENSION, type BridgeMessage } from '../shared/bridge';
import { extensionAlive, sendSafe } from '../shared/alive';
import { asPref, DASHBOARD_THEME_KEY, THEME_KEY } from '../shared/theme';

/** Keeps the extension on the theme picked in the dashboard (system, light or dark). */
export function syncTheme(doc: Document): () => void {
  let last = '';
  const obs = new MutationObserver(() => save());
  const save = () => {
    if (!extensionAlive()) return obs.disconnect(); // the extension was reloaded
    let pref = 'light';
    try {
      pref = asPref(localStorage.getItem(DASHBOARD_THEME_KEY));
    } catch {
      // Storage blocked: the dashboard's default.
    }
    if (pref === last) return;
    last = pref;
    void chrome.storage?.local?.set({ [THEME_KEY]: pref })?.catch(() => {});
  };
  save();
  // Changing it in Settings re-themes the page: data-theme changes.
  obs.observe(doc.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  // Picking System while it looks the same changes only the dashboard's storage, which tells no
  // one on its own page: read it again after each click and when the tab is left (#399).
  const later = () => void setTimeout(save, 50);
  const view = doc.defaultView;
  doc.addEventListener('click', later, true);
  doc.addEventListener('change', later, true);
  doc.addEventListener('visibilitychange', save);
  view?.addEventListener('pagehide', save);
  return () => {
    obs.disconnect();
    doc.removeEventListener('click', later, true);
    doc.removeEventListener('change', later, true);
    doc.removeEventListener('visibilitychange', save);
    view?.removeEventListener('pagehide', save);
  };
}

declare global {
  interface Window {
    __weraBridge?: boolean;
  }
}

if (!window.__weraBridge) {
  window.__weraBridge = true;
  // The dashboard checks this to know the extension is here.
  document.documentElement.dataset.weraExtension = chrome.runtime.getManifest().version;
  window.dispatchEvent(new Event('wera-extension:ready'));
  syncTheme(document);

  window.addEventListener('message', (e: MessageEvent<BridgeMessage & { source?: string }>) => {
    if (e.source !== window || e.origin !== location.origin || e.data?.source !== BRIDGE_FROM_DASHBOARD) return;
    const { type } = e.data;
    if (type === 'open-job' || type === 'changed' || type === 'queue') {
      void sendSafe({ ...e.data, type: `wera:dashboard-${type}` });
    } else if (type === 'connect') {
      // The connect page's key for this account: the background checks it with the server, then keeps it.
      const { token } = e.data;
      void sendSafe<{ ok: boolean }>({ type: 'wera:dashboard-connect', token }).then((r) => {
        if (r?.ok) window.postMessage({ source: BRIDGE_FROM_EXTENSION, type: 'connected' }, location.origin);
      });
    }
  });

  chrome.runtime.onMessage.addListener((msg: { type?: string; what?: string }) => {
    if (msg?.type === 'wera:extension-changed') {
      window.postMessage({ source: BRIDGE_FROM_EXTENSION, type: 'changed', what: msg.what ?? '' }, location.origin);
    }
    return false;
  });
}
