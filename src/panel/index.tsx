// The Wera panel, put into a job page's top frame by the background when
// the page script finds a posting or an application (or the user clicks
// the toolbar icon). React, styled with the dashboard's design inside a
// closed shadow root that is put back if the page rebuilds itself.
import { readTab, writeTab } from '../shared/tabStore';
import { StrictMode, useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import type { PageHandle } from '../page';
import type { ApplicationStatus } from '../shared/api';
import { loadFonts } from '../page/ui';
import { extensionAlive } from '../shared/alive';
import { remoteApi } from '../shared/rpc';
import { followTheme } from '../shared/theme';
import css from './styles.css?inline';
import { AppliedAlert } from './AppliedAlert';
import { Panel } from './Panel';
import { HiddenToast } from './HiddenToast';
import type { HideChoice } from './Launcher';
import { usePanelPage } from './usePanelPage';
import { makeRoom } from './pageRoom';
import { useSettings } from './useSettings';
import { whenSettled } from '../shared/settled';
import { setSiteHidden, siteKey } from '../shared/settings';

declare global {
  interface Window {
    __weraPanel?: boolean;
  }
}

// Sites where the user collapsed the panel (the key's old name is kept, so their choice carries over).
const COLLAPSED = 'wera.dockCollapsed';
/** Whether the panel was open in each tab, and when: the next page of the tab (posting, then its application) starts the same way. */
export const TAB_OPEN = 'wera.tabOpen';
/** How long a tab's choice carries over to its next pages. */
const TAB_OPEN_FOR = 30 * 60_000;

/** The panel's last state in this tab: open, collapsed, or nothing recent. */
export async function tabOpen(tabId: number, now = Date.now()): Promise<boolean | null> {
  const e = await readTab<{ open: boolean; at: number }>(TAB_OPEN, tabId).catch(() => undefined);
  return e && now - e.at < TAB_OPEN_FOR ? e.open : null;
}

const rememberTabOpen = (tabId: number, open: boolean) => writeTab(TAB_OPEN, tabId, { open, at: Date.now() });

/** Messages the background sends the panel. */
type PanelMessage =
  | { type: 'wera:panel-show'; tabId: number; open?: boolean; fill?: boolean; formFrame?: boolean; tailor?: boolean; add?: { text?: string; url?: string } }
  | { type: 'wera:panel-toggle' }
  /** Alt+Shift+J: the next field that needs the person (#276). */
  | { type: 'wera:panel-step' };

/**
 * Tailwind registers some of its variables with @property, which a shadow
 * root ignores: give them their starting values on every element instead,
 * or shadows and rings would not draw.
 */
export function propertyFallback(source: string): string {
  const decls = [...source.matchAll(/@property\s+(--[\w-]+)\s*\{([^}]*)\}/g)]
    .map(([, name, body]) => {
      const init = /initial-value:\s*([^;]+);?/.exec(body ?? '')?.[1]?.trim();
      return init != null ? `${name}:${init}` : `${name}:initial`;
    });
  return decls.length ? `\n.wera-root,.wera-root *,.wera-root ::before,.wera-root ::after{${decls.join(';')}}` : '';
}

/**
 * Tailwind sizes in rem, and a rem inside a shadow root is the page's root
 * font size: a site with a large one would blow the panel up. Sizes are
 * fixed at 16px to the rem instead, as on the dashboard.
 */
export function remToPx(source: string): string {
  return source.replace(/(?<![\w\\.-])(-?\d*\.?\d+)rem(?![\w\\-])/g, (_, n: string) => `${+(Number(n) * 16).toFixed(3)}px`);
}

/** The page's width the panel takes, card and margin. */
const PANEL_ROOM = 384;
/** A window narrower than this has no room to give: the form would be squeezed, so the panel floats over it. */
const ROOM_NEEDED = 1000;

/** Whether the window is wide enough to give the panel a strip of its own (it docks there). */
function useWide(): boolean {
  const [wide, setWide] = useState(() => innerWidth >= ROOM_NEEDED);
  useEffect(() => {
    const onResize = () => setWide(innerWidth >= ROOM_NEEDED);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return wide;
}

/** Whether the panel has stepped aside for the page's own modal dialog, and who wants to know. */
let aside = false;
const onAside = new Set<() => void>();
const watchAside = (tell: () => void) => {
  onAside.add(tell);
  return () => void onAside.delete(tell);
};
const useAside = () => useSyncExternalStore(watchAside, () => aside);

/** While the panel is open on a wide window, the page makes room, so the panel never covers the site (its Apply button, the form). */
function usePageRoom(active: boolean) {
  useEffect(() => {
    if (!active) return;
    return makeRoom(document, PANEL_ROOM);
  }, [active]);
}

function useSession() {
  const [server, setServer] = useState<string | null | undefined>(undefined);
  const load = useCallback(() => {
    void chrome.storage.local.get('wera.session').then((g) => setServer((g['wera.session'] as { server?: string } | undefined)?.server ?? null), () => setServer(null));
  }, []);
  useEffect(() => {
    load();
    const onChanged = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === 'local' && changes['wera.session']) load();
    };
    chrome.storage.onChanged.addListener(onChanged);
    return () => chrome.storage.onChanged.removeListener(onChanged);
  }, [load]);
  return [server, load] as const;
}

/** What the background asked for so far: each count goes up with a new request. */
export interface Show {
  tabId: number;
  /** Open at first (an application, or asked to). */
  initial: boolean;
  /** The user collapsed the panel on this site before: an application appearing later does not open it. */
  collapsedHere: boolean;
  opens: number;
  toggles: number;
  fills: number;
  /** "Tailor resume" pressed on LinkedIn's card (#446). */
  tailors: number;
  /** The right-click menu's "Add a job to Wera", with the text and link it was used on (#316). */
  adds: number;
  addText?: string;
  addUrl?: string;
  /** A frame told Wera it holds the application (the page around it may not look like a job page). */
  formFrames: number;
}

export function App({ handle, show }: { handle: PageHandle; show: Show }) {
  const [server, reload] = useSession();
  const api = useMemo(() => (server ? remoteApi(server) : null), [server]);
  const page = usePanelPage(handle, !!server, show.formFrames);
  const [settings, setSettings] = useSettings();
  const [open, setOpen] = useState(show.initial);
  // The confirmation whose alert is over (it does not come back for it).
  const [seenReply, setSeenReply] = useState<unknown>(null);
  // A new request from the background: open (asked to fill, or to show), or show/hide (toolbar icon).
  const [seen, setSeen] = useState(show);
  // The user turned Wera off on this site, or applied here: gone until they call it from the
  // toolbar. After applying it is gone from this address only: a single-page board that moves
  // on to another job brings it back.
  const [gone, setGone] = useState(false);
  const [goneAt, setGoneAt] = useState('');
  // Just hidden from the tab's ×: a short note with Undo and the longer ways to hide.
  const [justHidden, setJustHidden] = useState(false);
  if (goneAt && location.href !== goneAt && handle.kind) {
    setGoneAt('');
    setGone(false);
  }
  if (seen !== show) {
    setSeen(show);
    // Only the user brings a hidden Wera back (toolbar icon, shortcut, right-click menu):
    // a frame announcing its form again never does.
    const asked = show.opens > seen.opens || show.fills > seen.fills || show.toggles > seen.toggles || show.adds > seen.adds || show.tailors > seen.tailors;
    if (gone) {
      if (asked) {
        setGone(false);
        setJustHidden(false);
        setOpen(true);
      }
    } else if (show.opens > seen.opens || show.fills > seen.fills || show.adds > seen.adds || show.tailors > seen.tailors) setOpen(true);
    // The toolbar icon closes an open panel all the way (not to the side tab), and opens a collapsed one.
    else if (show.toggles > seen.toggles) {
      if (open) setGone(true);
      else setOpen(true);
    }
  }
  // An application that loads after the page (Ashby, a form embedded from an ATS) opens the panel once.
  const isForm = page.info?.hasForm || page.handle.kind === 'form';
  const [formSeen, setFormSeen] = useState(show.initial);
  if (isForm && !formSeen) {
    setFormSeen(true);
    if (!show.collapsedHere) setOpen(true);
  }
  const hideMore = (how: HideChoice) => {
    if (how === 'site') void setSiteHidden(siteKey(document), true).catch(() => {});
    if (how === 'everywhere') setSettings({ launcher: false });
  };
  const tabId = show.tabId;
  const onOpen = useCallback((v: boolean) => {
    setOpen(v);
    void rememberTabOpen(tabId, v).catch(() => {});
    void chrome.storage.local.get(COLLAPSED).then((g) => {
      const map = { ...(g[COLLAPSED] as Record<string, number> | undefined) };
      if (v) delete map[location.host];
      else map[location.host] = 1;
      return chrome.storage.local.set({ [COLLAPSED]: map });
    }).catch(() => {});
  }, [tabId]);
  // A single-page site moved to something that is not a job page: step aside, unless the user opened Wera here.
  const jobPage = !!page.handle.kind || !!page.info?.hasForm || !!page.submitted || show.formFrames > 0;
  const shown = server !== undefined && !gone && (jobPage || page.loading || show.opens > 0 || show.toggles > 0 || show.fills > 0 || show.adds > 0 || show.tailors > 0);
  const addRequest = useMemo(() => (show.adds ? { n: show.adds, text: show.addText, url: show.addUrl } : undefined), [show.adds, show.addText, show.addUrl]);
  // The site confirmed the application: say so, then leave the page (or close the tab).
  const confirmed = page.submitted && page.submitted.state !== 'off' && page.submitted !== seenReply ? page.submitted : null;
  const wide = useWide();
  const steppedAside = useAside();
  usePageRoom(shown && open && !confirmed && wide && !steppedAside);
  if (gone && justHidden && server !== undefined) {
    return <HiddenToast onUndo={() => { setGone(false); setJustHidden(false); }} onDone={() => setJustHidden(false)}
      onHide={(how) => { setJustHidden(false); hideMore(how); }} />;
  }
  if (!shown) return null;
  const marked = confirmed?.state === 'marked' ? confirmed : null;
  return (
    <>
      {!confirmed && (
        <Panel api={api} page={page} settings={settings} setSettings={setSettings} tabId={show.tabId} open={open} onOpen={onOpen} docked={wide}
          fillRequest={show.fills} tailorRequest={show.tailors} addRequest={addRequest} onSignedIn={reload} onSignedOut={reload} onHideSite={(how?: HideChoice) => { setGone(true); setJustHidden(how === 'visit'); }} />
      )}
      {confirmed && (
        <AppliedAlert api={api} reply={confirmed}
          onDone={() => {
            setSeenReply(confirmed);
            setGone(true);
            setGoneAt(location.href);
          }}
          onStay={() => {
            // After Undo: the panel stays, without the note that it was applied.
            setSeenReply(confirmed);
            page.clearSubmitted();
          }}
          onUndo={api && marked ? async () => {
            page.setJob(await api.setStatus(marked.job.id, (marked.previous ?? 'saved') as ApplicationStatus));
          } : undefined} />
      )}
    </>
  );
}

function mount(handle: PageHandle, first: { tabId: number; open?: boolean; fill?: boolean; formFrame?: boolean; tailor?: boolean; add?: { text?: string; url?: string } }) {
  loadFonts(document);
  const host = document.createElement('wera-panel');
  const shadow = host.attachShadow({ mode: __WERA_E2E__ ? 'open' : 'closed' });
  const style = document.createElement('style');
  style.textContent = remToPx(css) + propertyFallback(css);
  const box = document.createElement('div');
  box.className = 'wera-root';
  shadow.append(style, box);
  // Put <wera-panel> in the browser top layer so native <dialog open> modals (Oracle Cloud HCM) never intercept clicks.
  const promoteTopLayer = () => {
    if (typeof (host as HTMLElement & { showPopover?: () => void }).showPopover !== 'function') return;
    try {
      if (host.getAttribute('popover') !== 'manual') {
        host.setAttribute('popover', 'manual');
        host.style.cssText = 'position:fixed;inset:0;width:0;height:0;overflow:visible;border:0;padding:0;margin:0;background:transparent;';
      }
      if (host.matches(':popover-open')) (host as HTMLElement & { hidePopover?: () => void }).hidePopover?.();
      (host as HTMLElement & { showPopover: () => void }).showPopover();
    } catch {
      // Fall back cleanly to normal fixed positioning so [popover]:not(:popover-open) never hides the panel.
      host.removeAttribute('popover');
      host.style.cssText = '';
    }
  };
  document.documentElement.append(host);
  promoteTopLayer();
  // Some sites (Greenhouse job boards) rebuild the whole document once loaded: put the panel back.
  // Also re-promote above any native <dialog open> modal that opens after mount (Oracle Cloud HCM).
  let openDialogs = document.querySelectorAll('dialog[open]').length;
  const keep = new MutationObserver(() => {
    if (!extensionAlive()) {
      keep.disconnect();
      host.remove();
      return;
    }
    if (!host.isConnected && document.documentElement) {
      document.documentElement.append(host);
      promoteTopLayer();
      return;
    }
    const nowDialogs = document.querySelectorAll('dialog[open]').length;
    if (nowDialogs > openDialogs) promoteTopLayer();
    openDialogs = nowDialogs;
    stepAsideForModal();
  });
  // A modal dialog (a cookie banner opened with showModal) makes the rest of the page inert, the
  // panel too, and the panel would cover it: step aside until the site's dialog is answered (#419).
  const stepAsideForModal = () => {
    let modal: boolean;
    try {
      modal = !!document.querySelector('dialog:modal');
    } catch {
      modal = false; // no :modal in this browser
    }
    host.style.visibility = modal ? 'hidden' : '';
    // The page keeps its whole width meanwhile: an empty strip would push its dialog off center.
    if (modal !== aside) {
      aside = modal;
      for (const tell of onAside) tell();
    }
  };
  stepAsideForModal();
  keep.observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['open'] });
  followTheme((t) => {
    box.dataset.theme = t;
  });

  const root = createRoot(box);
  let show: Show = { tabId: first.tabId, initial: false, collapsedHere: false, opens: 0, toggles: 0, fills: 0, tailors: 0, adds: 0, formFrames: first.formFrame ? 1 : 0 };
  const render = () => root.render(<StrictMode><App handle={handle} show={show} /></StrictMode>);

  // Open at first as it was on this tab's last page (the posting before its application), else
  // on an application (unless collapsed on this site before), or when asked.
  void Promise.all([chrome.storage.local.get(COLLAPSED), tabOpen(first.tabId)]).then(([g, lastInTab]) => {
    const collapsed = lastInTab === false || (lastInTab == null && !!(g[COLLAPSED] as Record<string, number> | undefined)?.[location.host]);
    const atFirst = lastInTab === true || ((handle.kind === 'form' || !!first.formFrame) && !collapsed);
    show = { ...show, collapsedHere: collapsed, initial: !!first.open || !!first.fill || !!first.tailor || !!first.add || atFirst || !!handle.submitted, fills: first.fill ? 1 : 0, tailors: first.tailor ? 1 : 0,
      adds: first.add ? 1 : 0, addText: first.add?.text, addUrl: first.add?.url };
    render();
  }, () => render());

  chrome.runtime.onMessage.addListener((msg: PanelMessage, _sender, reply) => {
    if (msg?.type === 'wera:panel-show') {
      show = { ...show, tabId: msg.tabId, opens: show.opens + (msg.open ? 1 : 0), fills: show.fills + (msg.fill ? 1 : 0), tailors: show.tailors + (msg.tailor ? 1 : 0), formFrames: show.formFrames + (msg.formFrame ? 1 : 0),
        ...(msg.add ? { adds: show.adds + 1, addText: msg.add.text, addUrl: msg.add.url } : {}) };
      render();
    } else if (msg?.type === 'wera:panel-step') {
      window.dispatchEvent(new CustomEvent('wera:step'));
    } else if (msg?.type === 'wera:panel-toggle') {
      show = { ...show, toggles: show.toggles + 1 };
      render();
      reply(true);
    }
    return false;
  });
}

if (!window.__weraPanel && window.__weraPage) {
  window.__weraPanel = true;
  const handle = window.__weraPage;
  // The background follows the injection with the first "show" (it carries the tab's id).
  const onFirst = (msg: PanelMessage) => {
    if (msg?.type !== 'wera:panel-show') return false;
    chrome.runtime.onMessage.removeListener(onFirst);
    // A page its own script rebuilds in the browser gets Wera once it has started (see shared/settled.ts).
    void whenSettled(document).then(() => mount(handle, msg));
    return false;
  };
  chrome.runtime.onMessage.addListener(onFirst);
}
