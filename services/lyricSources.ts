/**
 * What the translation sources (Color Coded Lyrics, LyricsTranslate) share: one error type and a GET with a 10 s
 * timeout and a generic client name. Nothing about the learner is sent. Mirrors services/lrclib.ts.
 */

export const SOURCE_TIMEOUT_MS = 10_000;
const CLIENT_NAME = 'KanjiApp';

export type SourceErrorCode = 'offline' | 'timeout' | 'not-found' | 'bad-response' | 'no-translation';

export class SourceError extends Error {
  readonly code: SourceErrorCode;
  constructor(code: SourceErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'SourceError';
    this.code = code;
  }
}

export interface SourceOptions {
  /** For tests; defaults to the global `fetch`. */
  fetchFn?: typeof fetch;
  timeoutMs?: number;
}

export async function getBody(url: string, accept: 'json' | 'html', options: SourceOptions = {}): Promise<unknown> {
  const fetchFn = options.fetchFn ?? fetch;
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, options.timeoutMs ?? SOURCE_TIMEOUT_MS);
  try {
    const response = await fetchFn(url, {
      headers: { 'User-Agent': CLIENT_NAME, Accept: accept === 'json' ? 'application/json' : 'text/html' },
      signal: controller.signal,
    });
    if (response.status === 404) throw new SourceError('not-found');
    if (!response.ok) throw new SourceError('bad-response', `answered ${response.status}`);
    try {
      return accept === 'json' ? await response.json() : await response.text();
    } catch {
      if (timedOut) throw new SourceError('timeout');
      throw new SourceError('bad-response', 'the answer could not be read');
    }
  } catch (error) {
    if (error instanceof SourceError) throw error;
    if (timedOut) throw new SourceError('timeout');
    throw new SourceError('offline', error instanceof Error ? error.message : undefined);
  } finally {
    clearTimeout(timer);
  }
}

export const getJson = (url: string, options?: SourceOptions): Promise<unknown> => getBody(url, 'json', options);

export async function getHtml(url: string, options?: SourceOptions): Promise<string> {
  const body = await getBody(url, 'html', options);
  if (typeof body !== 'string') throw new SourceError('bad-response', 'the page was not text');
  return body;
}
