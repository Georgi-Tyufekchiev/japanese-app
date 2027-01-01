import { post, type Unmarked } from './messages';

/**
 * The two things a page-world script does on every site: see the answers of requests the player itself makes, and keep
 * what it posted so a content script that started later can ask for it again.
 */

const urlOf = (input: RequestInfo | URL): string => (typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);

/**
 * Hands the text of the successful answers of the page's own `fetch` and XHR requests whose URL `wanted` accepts to
 * `seen`. It changes no request, and an error of ours never reaches the page.
 */
export function observeResponses(wanted: (url: string) => boolean, seen: (url: string, text: string) => void): void {
  const open = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (this: XMLHttpRequest & { onigiUrl?: string }, ...args: unknown[]) {
    this.onigiUrl = String(args[1]);
    if (wanted(this.onigiUrl))
      this.addEventListener('load', () => {
        try {
          if (this.status === 200 && (this.responseType === '' || this.responseType === 'text')) seen(this.onigiUrl!, this.responseText);
        } catch {
          // Never let reading the request get in the page's way.
        }
      });
    return (open as (...a: unknown[]) => void).apply(this, args);
  } as typeof XMLHttpRequest.prototype.open;
  const fetchBefore = window.fetch;
  window.fetch = async function (this: unknown, ...args: Parameters<typeof fetch>) {
    const response = await fetchBefore.apply(this, args);
    try {
      const url = urlOf(args[0]);
      if (response.ok && wanted(url))
        void response
          .clone()
          .text()
          .then((text) => seen(url, text))
          .catch(() => undefined);
    } catch {
      // Never let reading the request get in the page's way.
    }
    return response;
  };
}

/**
 * What was posted per video (the latest `keep` videos), sent again when the content script asks. A later message with
 * the same `slot` replaces the earlier one.
 */
export function createReplay<M extends { videoId: string }>(bridge: string, keep: number, slot: (message: Unmarked<M>) => string) {
  const kept = new Map<string, Unmarked<M>[]>();
  return {
    send(message: Unmarked<M>): void {
      const list = (kept.get(message.videoId) ?? []).filter((m) => slot(m) !== slot(message));
      kept.set(message.videoId, [...list, message]);
      if (kept.size > keep) kept.delete(kept.keys().next().value!);
      post(bridge, 'page', message);
    },
    of: (videoId: string): readonly Unmarked<M>[] => kept.get(videoId) ?? [],
    again(videoId: string): void {
      for (const message of kept.get(videoId) ?? []) post(bridge, 'page', message);
    },
  };
}
