import { OLLAMA_URL, unloadBody, type AiProblem } from './translate';

/**
 * The only place that calls Ollama (host permission for 127.0.0.1:11434), and the keeper of the model's memory
 * (docs/breakdown.md 5, "When translations are made"): nothing here starts on its own. Every call is the learner's click,
 * and once the last running one has ended (done, failed or stopped) the model is unloaded (`keep_alive: 0`), so the
 * 7 to 18 GB it takes goes back to Windows. A request that is still going when its page closes finishes, then the
 * same unload runs. Pure of the browser: `fetch` and timers only, so the tests drive it with fakes.
 */

/** Long enough for loading 26B from disk (about 35 s) and then the line. */
export const TIMEOUT_MS = 90_000;
/** Between one job and the next (a batch's lines, an example's retries) the model stays; after this much quiet it goes. */
export const UNLOAD_GRACE_MS = 3_000;
const UNLOAD_TIMEOUT_MS = 10_000;

export type Posted = { json: unknown } | { problem: AiProblem };

export interface Ollama {
  /** A call that doesn't load a model (Settings' Test). */
  post(path: string, body: unknown, timeoutMs?: number): Promise<Posted>;
  /** A call that loads the model: counted as running, stoppable, and followed by the unload when none is left. */
  run(path: string, body: { model: string }): Promise<Posted>;
  /** Stops every running call. They answer `cancelled`; the unload follows as for any run. */
  cancel(): void;
  /** How many calls are running now. */
  readonly running: number;
}

export function createOllama(graceMs = UNLOAD_GRACE_MS): Ollama {
  let running = 0;
  const controllers = new Set<AbortController>();
  /** The models asked since the last unload (the learner may change the model between two runs). */
  const used = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | null = null;

  async function send(path: string, body: unknown, timeoutMs: number, stop?: AbortSignal): Promise<Posted> {
    let response: Response;
    try {
      const timeout = AbortSignal.timeout(timeoutMs);
      response = await fetch(`${OLLAMA_URL}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        credentials: 'omit',
        signal: stop ? AbortSignal.any([timeout, stop]) : timeout,
      });
    } catch {
      return { problem: stop?.aborted ? 'cancelled' : 'unreachable' };
    }
    // 403: the extension's origin isn't in OLLAMA_ORIGINS. 404: the model isn't pulled.
    if (response.status === 403) return { problem: 'refused' };
    if (response.status === 404) return { problem: 'no-model' };
    if (!response.ok) return { problem: 'failed' };
    try {
      return { json: await response.json() };
    } catch {
      return { problem: stop?.aborted ? 'cancelled' : 'failed' };
    }
  }

  /** Frees every model asked since the last unload. A failure is ignored: the keep-alive net frees it within minutes. */
  async function unload(): Promise<void> {
    const models = [...used];
    used.clear();
    await Promise.all(models.map((model) => send('/api/generate', unloadBody(model), UNLOAD_TIMEOUT_MS)));
  }

  function afterRun(): void {
    if (running > 0 || used.size === 0) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      if (running === 0) void unload();
    }, graceMs);
  }

  return {
    post: (path, body, timeoutMs = TIMEOUT_MS) => send(path, body, timeoutMs),
    async run(path, body) {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      running += 1;
      used.add(body.model);
      const controller = new AbortController();
      controllers.add(controller);
      try {
        return await send(path, body, TIMEOUT_MS, controller.signal);
      } finally {
        controllers.delete(controller);
        running -= 1;
        afterRun();
      }
    },
    cancel() {
      for (const controller of controllers) controller.abort();
    },
    get running() {
      return running;
    },
  };
}

/** The background script's one connection to Ollama. */
export const ollama = createOllama();
