// What every frame's page script does when the Wera panel asks: read the
// page, plan and fill the form, press Next (never Submit). The panel's
// requests come through the background, by frame.
import { gateOf } from './gate';
import { extensionAlive, sendSafe } from '../shared/alive';
import type { ContentRequest, PageInfo } from '../shared/types';
import { collectFields } from './fields';
import { peekOptions, press } from './fill';
import { log } from '../shared/log';
import { scrub, uniqueTraps } from '../shared/traps';
import { postingTraps, readJobPosting } from './jsonld';
import { formFrameOrigins } from './frames';
import { findApply, hasPreFormGate, ownApplicationForm, pageDocument, pageKind } from './detect';
import { siteFor } from './sites';
import { linkedInDetailPane, readLinkedInJob } from './sites/linkedin';
import { readLeverJob } from './sites/lever';
import { readWorkableJob } from './sites/workable';
import { readBreezyJob } from './sites/ats';
import { pressNext } from './next';
import { accountPage, fillAccount } from './account';
import { revert } from './undo';
import { addEntries, applyItems, highlight, planForm, snapshot, stopFilling, inFillQueue, currentValue } from './plan';
import { mainText } from './text';
import { bodyText, looksSubmitted, watchPage } from './watch';

declare global {
  interface Window {
    __weraDocId?: string;
  }
}

function readPage(): PageInfo {
  const url = location.href;
  const site = siteFor(document);
  const shown = pageDocument(document);
  const liPane = linkedInDetailPane(shown);
  const liDraft = liPane ? readLinkedInJob(shown, url) : null;
  // What a person cannot read is not read; what it says to AI tools is noted, for the user to see.
  const hidden: string[] = [];
  const rawText = liDraft?.description ? `${liDraft.title} at ${liDraft.company}\n${liDraft.location}\n${liDraft.salary}\n\n${liDraft.description}` : mainText(shown, 24000, hidden);
  const { clean: text, traps } = scrub(rawText);
  return {
    url,
    title: liDraft ? `${liDraft.title} - ${liDraft.company}` : document.title,
    text,
    // Lever's /apply page has no job data; its heading and categories say what the job is (#411).
    draft: liDraft ?? readJobPosting(shown, url) ?? readLeverJob(shown, url) ?? readBreezyJob(shown, url) ?? readWorkableJob(shown, url),
    traps: uniqueTraps([...traps, ...scrub(hidden.join('\n')).traps, ...postingTraps(shown)]),
    // This frame's own form or pre-form gate (account, consent, location): a careers page around an embedded one leaves it to that frame.
    hasForm: ownApplicationForm(shown) || hasPreFormGate(shown),
    submitted: looksSubmitted(bodyText(shown)),
    frameOrigins: formFrameOrigins(document),
    jobLike: !!liDraft || pageKind(shown) !== null,
    apply: findApply(shown)?.textContent?.trim().slice(0, 40) || undefined,
    applyUrl: applyLink(findApply(shown)),
    docId: window.__weraDocId,
    site: site?.name,
    step: site?.step?.(document) ?? undefined,
    gate: gateOf(document) ?? undefined,
  };
}

/** Pressing Apply can ask how to go on (Workday's "Apply Manually"): the user asked Wera to fill it, so that way. */
async function takeApplyChoice(doc: Document) {
  const site = siteFor(doc);
  if (!site?.applyChoice) return;
  for (let i = 0; i < 30; i++) {
    const choice = site.applyChoice(doc);
    if (choice) {
      press(choice);
      return;
    }
    await new Promise((r) => setTimeout(r, 100));
  }
}

export function listen() {
  // Set once per loaded document, so the panel can tell a reload from a step of the same form.
  window.__weraDocId = Math.random().toString(36).slice(2);
  // Once the panel works with this frame, tell it about new form steps and
  // confirmations (pages Wera is not used on are never watched). Once the
  // extension is reloaded this copy is cut off, and stops watching.
  let watching = false;
  const watch = () => {
    if (watching) return;
    watching = true;
    const stopWatching = watchPage(document, (e) => {
      if (extensionAlive()) void sendSafe(e);
      else stopWatching();
    });
  };
  chrome.runtime.onMessage.addListener((msg: ContentRequest, _sender, reply) => {
    if (typeof msg?.type === 'string' && msg.type.startsWith('wera:')) watch();
    switch (msg.type) {
      case 'wera:read-page':
        reply(readPage());
        return false;
      case 'wera:scan': {
        const shown = pageDocument(document);
        const plan = planForm(shown, msg.req.profile, msg.req);
        log.info('scan', `${plan.fields.length} fields on ${location.host}${plan.site ? ` (${plan.site})` : ''}`, plan.fields.map((f) => `${f.label.slice(0, 60)} → ${f.purpose ?? '?'}${f.value ? ' ✓' : ''}${f.note ? ` (${f.note})` : ''}`));
        reply(plan);
        return false;
      }
      case 'wera:apply':
        // Each field is reported as it lands, so the panel ticks it off live.
        applyItems(pageDocument(document), msg.req.items, {
          ...msg.req,
          onProgress: (result) => void sendSafe({ type: 'wera:fill-progress', result }),
        }).then(reply, (e: unknown) => {
          log.error('fill', 'filling stopped', e);
          reply(msg.req.items.map((i) => ({ id: i.id, label: i.label ?? '', purpose: null, status: 'review', required: false, note: `Wera stopped filling here: ${e instanceof Error ? e.message : String(e)}` })));
        });
        return true; // async reply
      case 'wera:options': {
        const all = collectFields(pageDocument(document));
        const byId = new Map(all.map((f) => [f.id, f]));
        const fields = msg.ids.map((id) => byId.get(id)).filter((f) => f != null);
        // In line with this frame's fills: reading a list opens and closes it (#268).
        inFillQueue(() => peekOptions(fields)).then(reply, () => reply({}));
        return true; // async reply
      }
      case 'wera:log':
        reply({ url: location.href, entries: log.entries() });
        return false;
      case 'wera:add-entries':
        addEntries(pageDocument(document), msg.section, msg.count).then((added) => reply({ added }), () => reply({ added: 0 }));
        return true; // async reply
      case 'wera:snapshot':
        reply(snapshot(pageDocument(document)));
        return false;
      case 'wera:next':
        reply(pressNext(pageDocument(document)));
        return false;
      case 'wera:press-apply': {
        const shown = pageDocument(document);
        const b = findApply(shown);
        if (b) {
          press(b);
          void takeApplyChoice(shown);
        }
        reply({ ok: !!b });
        return false;
      }
      case 'wera:highlight':
        reply({ ok: highlight(pageDocument(document), msg.id) });
        return false;
      case 'wera:revert':
        revert(pageDocument(document), msg.ids, currentValue).then(reply, () => reply([]));
        return true; // async reply
      case 'wera:account-probe':
        reply(accountPage(document));
        return false;
      case 'wera:account':
        reply(fillAccount(document, msg.email, msg.password));
        return false;
      case 'wera:stop':
        stopFilling();
        reply({ ok: true });
        return false;
      default:
        return false;
    }
  });
}

/** Where an Apply button leads, when it is a link to another web address (often the company's own job board). */
export function applyLink(el: HTMLElement | null): string | undefined {
  const a = el?.closest('a');
  if (!a?.href || !/^https?:/i.test(a.href)) return undefined;
  try {
    const u = new URL(a.href);
    return u.href === location.href || u.href.length > 2000 ? undefined : u.href;
  } catch {
    return undefined;
  }
}
