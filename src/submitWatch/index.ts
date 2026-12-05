// Injected into the page's MAIN world on job pages only (when Wera shows
// the panel), so Wera detects completed ATS submit requests in addition to
// thank-you pages. The background then calls __weraWatchSubmits with the
// tab's event name, which the page script also asks for (#309); the hook
// is gone once called.
import { installSubmitWatcher } from '../content/submitRequest';

if (typeof window !== 'undefined') {
  const w = window as Window & { __weraWatchSubmits?: (name: string) => void };
  if (!w.__weraWatchSubmits) {
    Object.defineProperty(w, '__weraWatchSubmits', {
      configurable: true,
      value: (name: string) => {
        delete w.__weraWatchSubmits;
        if (/^wera:submit-[0-9a-f]{24}$/.test(name)) installSubmitWatcher(window, name);
      },
    });
  }
}
