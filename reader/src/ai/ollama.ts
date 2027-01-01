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
  /** A read of what Ollama has installed (GET): loads nothing. */
  get(path: '/api/tags' | '/api/version', timeoutMs?: number): Promise<Posted>;
  /**
   * A call that loads the model: counted as running, stoppable, and followed by the unload when none is left. Calls are
   * sent one at a time in the order asked; `owner` says who may stop it.
   */
  run(path: string, body: { model: string }, owner?: string): Promise<Posted>;
  /** Stops that owner's calls, waiting ones included (no owner: every call). They answer `cancelled`. */
  cancel(owner?: string): void;
  /** How many calls are running or waiting their turn now. */
  readonly running: number;
}

export function createOllama(graceMs = UNLOAD_GRACE_MS): Ollama {
  let running = 0;
  const controllers = new Map<AbortController, string>();
  /** A call is at Ollama now; the ones behind it, in the order asked. */
  let busy = false;
  const waiting: (() => void)[] = [];
  /** The models asked since the last unload (the learner may change the model between two runs). */
  const used = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | null = null;

  /** Waits for the calls asked before this one. False: stopped while waiting, so it never had a turn. */
  function turn(stop: AbortSignal): Promise<boolean> {
    return new Promise((resolve) => {
      const go = () => {
        stop.removeEventListener('abort', leave);
        resolve(true);
      };
      const leave = () => {
        waiting.splice(waiting.indexOf(go), 1);
        resolve(false);
      };
      waiting.push(go);
      stop.addEventListener('abort', leave, { once: true });
    });
  }

  function passTurn(): void {
    const next = waiting.shift();
    if (next) next();
    else busy = false;
  }

  /** A GET when there is no body. */
  async function send(path: string, body: unknown, timeoutMs: number, stop?: AbortSignal): Promise<Posted> {
    let response: Response;
    const timeout = AbortSignal.timeout(timeoutMs);
    try {
      response = await fetch(`${OLLAMA_URL}${path}`, {
        ...(body === undefined ? { method: 'GET' } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
        credentials: 'omit',
        signal: stop ? AbortSignal.any([timeout, stop]) : timeout,
      });
    } catch {
      return { problem: stop?.aborted ? 'cancelled' : timeout.aborted ? 'timeout' : 'unreachable' };
    }
    // 403: the extension's origin isn't in OLLAMA_ORIGINS. 404: the model isn't pulled.
    if (response.status === 403) return { problem: 'refused' };
    if (response.status === 404) return { problem: 'no-model' };
    if (!response.ok) return { problem: 'failed' };
    try {
      return { json: await response.json() };
    } catch {
      return { problem: stop?.aborted ? 'cancelled' : timeout.aborted ? 'timeout' : 'failed' };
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
    get: (path, timeoutMs = TIMEOUT_MS) => send(path, undefined, timeoutMs),
    async run(path, body, owner = 'reader') {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      running += 1;
      const controller = new AbortController();
      controllers.set(controller, owner);
      // Sent at once when nothing else is at Ollama; its 90 s start only when it is sent.
      let mine = !busy;
      busy = true;
      try {
        if (!mine) mine = await turn(controller.signal);
        if (controller.signal.aborted) return { problem: 'cancelled' };
        used.add(body.model);
        return await send(path, body, TIMEOUT_MS, controller.signal);
      } finally {
        controllers.delete(controller);
        running -= 1;
        if (mine) passTurn();
        afterRun();
      }
    },
    cancel(owner) {
      for (const [controller, by] of controllers) if (owner === undefined || by === owner) controller.abort();
    },
    get running() {
      return running;
    },
  };
}

/** The background script's one connection to Ollama. */
export const ollama = createOllama();
