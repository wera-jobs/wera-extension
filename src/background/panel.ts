// The background's side of the Wera panel (it runs inside the job page):
// it calls the user's Wera server and the page's frames on the panel's
// behalf, signs in and out, and puts the panel on the page.
import { ApiError, WeraApi } from '../shared/api';
import { notifyDashboard, syncBridge } from '../shared/bridge';
import { remoteCallable, settle, type PanelRequest, type RpcReply } from '../shared/rpc';
import { clearProfileCache } from '../shared/profileCache';
import { DEFAULT_SERVER, loadSession, normalizeServer, rememberTabJob, saveSession, setPendingServer } from '../shared/storage';
import { clearBadgeCache, signedInApi } from './jobs';
import * as frames from './frames';
import { forgetJobSitePasswords, jobSitePassword, jobSitePasswords, setJobSitePassword, strongPassword } from './vault';
import { isJobSiteHost } from '../shared/jobSites';
import { submitEventName } from './submitName';

/** Puts the panel on the tab's page (once) and tells it to show: open, and fill, when asked; formFrame: a frame holds the form. */
export async function ensurePanel(tabId: number, opts: { open?: boolean; fill?: boolean; formFrame?: boolean; tailor?: boolean; add?: { text?: string; url?: string } } = {}): Promise<boolean> {
  // Ensure page.js is present in frame 0 so clicking the toolbar icon on any arbitrary job URL opens the panel (#295).
  await chrome.scripting.executeScript({ target: { tabId, frameIds: [0] }, files: ['page.js'] }).catch(() => {});
  const ok = await chrome.scripting.executeScript({ target: { tabId, frameIds: [0] }, files: ['panel.js'] }).then(() => true, () => false);
  if (ok) {
    // Watch ATS submit requests in the page's main world (best-effort, job pages only).
    // It fires an event of a name only the page script knows (#309).
    void submitEventName(tabId).then(async (name) => {
      const target = { tabId, allFrames: true };
      await chrome.scripting.executeScript({ target, world: 'MAIN', files: ['submitWatch.js'] });
      await chrome.scripting.executeScript({
        target, world: 'MAIN', args: [name],
        func: (n: string) => (window as Window & { __weraWatchSubmits?: (n: string) => void }).__weraWatchSubmits?.(n),
      });
    }).catch(() => {});
    await chrome.tabs.sendMessage(tabId, { type: 'wera:panel-show', tabId, ...opts }, { frameId: 0 }).catch(() => {});
  }
  return ok;
}

export async function handlePanel(msg: PanelRequest, tabId: number, frameId: number): Promise<RpcReply> {
  switch (msg.type) {
    case 'wera:api':
      return settle(async () => {
        const api = await signedInApi();
        if (!api) throw new ApiError(401, 'Sign in to Wera first.');
        const fn = (api as unknown as Record<string, unknown>)[msg.method];
        if (!remoteCallable(msg.method) || typeof fn !== 'function') throw new ApiError(400, `unknown request ${msg.method}`);
        return (fn as (...a: unknown[]) => Promise<unknown>).apply(api, msg.args);
      });
    case 'wera:frames':
      // Only the panel (the top frame) works the form; the answer button in a frame never does.
      if (frameId !== 0) return { ok: false, status: 403, error: 'only the Wera panel works the form' };
      return settle(() => runFrames(tabId, msg.op, msg.args));
    case 'wera:sign-in':
      return settle(async () => {
        const origin = normalizeServer(msg.server);
        if (!origin) throw new Error('Enter your Wera address, for example https://wera.example.com');
        const api = new WeraApi(origin);
        const { token, user } = await api.connect(msg.email, msg.password, `Chrome on ${navigator.platform || 'this computer'}`);
        await saveSession({ server: origin, token, user });
        return { server: origin, user };
      });
    case 'wera:sign-out':
      return settle(async () => {
        const s = await loadSession();
        if (s) await new WeraApi(s.server, s.token, undefined, (p) => void notifyDashboard(s.server, p)).disconnect().catch(() => {});
        await saveSession(null);
        await clearProfileCache();
        clearBadgeCache();
        // Job-site passwords go with the account unless the person chose to keep them (#265).
        if (!msg.keepPasswords) await forgetJobSitePasswords(null);
        return null;
      });
    case 'wera:panel-ensure':
      return settle(() => ensurePanel(tabId, { open: msg.open, fill: msg.fill, tailor: msg.tailor, formFrame: frameId !== 0 }));
    case 'wera:tab-close':
      if (frameId !== 0) return { ok: false, status: 403, error: 'only the Wera panel closes the tab' };
      return settle(() => closeTab(tabId));
    case 'wera:vault':
      // Only the panel (the top frame) reads the password, and only to show or copy it there.
      if (frameId !== 0) return { ok: false, status: 403, error: 'only the Wera panel reads the password' };
      return settle(async () => {
        if (msg.op === 'list') return jobSitePasswords();
        if (msg.op === 'forget') {
          await forgetJobSitePasswords(msg.site ?? null);
          return jobSitePasswords();
        }
        const site = msg.site ?? '';
        if (!site || !isJobSiteHost(site)) return '';
        if (msg.op === 'set') await setJobSitePassword(site, msg.password ?? '');
        if (msg.op === 'generate') await setJobSitePassword(site, strongPassword());
        return jobSitePassword(site);
      });
    case 'wera:pending-server':
      return settle(async () => {
        const origin = normalizeServer(msg.server);
        if (!origin) throw new Error('not a Wera address');
        await setPendingServer(origin);
        await syncBridge(DEFAULT_SERVER, origin);
        return origin;
      });
    case 'wera:auth-config':
      return settle(async () => {
        const origin = normalizeServer(msg.server);
        if (!origin) return { mail_enabled: false };
        const res = await fetch(`${origin}/api/auth/config`, { credentials: 'omit' }).catch(() => null);
        const body = res?.ok ? ((await res.json().catch(() => null)) as { mail_enabled?: unknown } | null) : null;
        return { mail_enabled: body?.mail_enabled === true };
      });
    case 'wera:open-next':
      if (frameId !== 0) return { ok: false, status: 403, error: 'only the Wera panel moves the tab on' };
      return settle(() => openNext(tabId, msg.jobId, msg.url));
  }
}

/** Takes the tab to the user's next match, and remembers which job that is: its address may differ from Wera's. */
export async function openNext(tabId: number, jobId: number, url: string): Promise<void> {
  if (!/^https?:\/\//.test(url)) throw new Error('not a web address');
  await rememberTabJob(tabId, new URL(url).origin, jobId);
  await chrome.tabs.update(tabId, { url });
}

/** Closes the tab; the last tab of its window goes to the Wera tracker instead, so the window stays. */
export async function closeTab(tabId: number): Promise<void> {
  const tab = await chrome.tabs.get(tabId);
  const siblings = await chrome.tabs.query({ windowId: tab.windowId });
  if (siblings.length > 1) return chrome.tabs.remove(tabId);
  const s = await loadSession();
  // Firefox refuses chrome:// addresses (#266): signed out, the tab goes to a blank page there.
  const newTab = typeof navigator !== 'undefined' && /firefox/i.test(navigator.userAgent) ? 'about:blank' : 'chrome://newtab/';
  await chrome.tabs.update(tabId, { url: s ? `${s.server}/tracker` : newTab });
}

function runFrames(tabId: number, op: string, args: unknown[]): Promise<unknown> {
  if (!Object.hasOwn(frames.run, op)) return Promise.reject(new Error(`unknown frame request ${op}`));
  // The arguments come from Wera's own panel (only the top frame may ask, see above).
  const fn = frames.run[op as keyof typeof frames.run] as (tabId: number, ...a: unknown[]) => Promise<unknown>;
  return fn(tabId, ...args);
}
