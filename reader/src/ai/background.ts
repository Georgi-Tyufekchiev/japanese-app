import { browser } from 'wxt/browser';

import {
  AI_SETTINGS_KEY,
  chatBody,
  KEEP_ALIVE,
  modelOptions,
  OLLAMA_URL,
  readAiSettings,
  readTranslation,
  translationKey,
  warmBody,
  type AiAnswer,
  type AiProblem,
  type AiSettings,
  type AiTranslateRequest,
} from './translate';
import {
  EXAMPLE_SCHEMA,
  EXAMPLE_SYSTEM,
  examplePrompt,
  exampleKey,
  READS_SCHEMA,
  READS_SYSTEM,
  readExample,
  readReading,
  readsKey,
  type Example,
  type ExampleRequest,
  type ReadsRequest,
} from './tasks';

/**
 * The background script's side of the local AI (docs/pc-reader.md 6.9 Q6, 10.6): the only place that talks to Ollama
 * (host permission for 127.0.0.1:11434; a page's own origin would be refused), and the keeper of the translations, made
 * once per line, model and prompt version.
 */

/** Long enough for loading 26B from disk (about 35 s) and then the line. */
const TIMEOUT_MS = 90_000;

export async function loadAiSettings(): Promise<AiSettings> {
  try {
    return readAiSettings((await browser.storage.local.get(AI_SETTINGS_KEY))[AI_SETTINGS_KEY]);
  } catch {
    return readAiSettings(null);
  }
}

/** Ollama's answer to a POST, or why there is none. */
async function post(path: string, body: unknown, timeoutMs = TIMEOUT_MS): Promise<{ json: unknown } | { problem: AiProblem }> {
  let response: Response;
  try {
    response = await fetch(`${OLLAMA_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      credentials: 'omit',
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    return { problem: 'unreachable' };
  }
  // 403: the extension's origin isn't in OLLAMA_ORIGINS. 404: the model isn't pulled.
  if (response.status === 403) return { problem: 'refused' };
  if (response.status === 404) return { problem: 'no-model' };
  if (!response.ok) return { problem: 'failed' };
  try {
    return { json: await response.json() };
  } catch {
    return { problem: 'failed' };
  }
}

/** Lines being translated now: asking twice (the card closed and opened again) waits for the same answer. */
const pending = new Map<string, Promise<AiAnswer>>();

export async function translateLine(request: AiTranslateRequest): Promise<AiAnswer> {
  const settings = await loadAiSettings();
  if (!settings.enabled) return { ok: false, problem: 'off' };
  const key = translationKey(settings.model, request.text);
  try {
    const kept = (await browser.storage.local.get(key))[key];
    if (typeof kept === 'string') return { ok: true, translation: kept, model: settings.model };
  } catch {
    // Storage unavailable: ask the model.
  }
  const running = pending.get(key);
  if (running) return running;
  const answer = (async (): Promise<AiAnswer> => {
    const result = await post('/api/chat', chatBody(settings, request.prompt));
    if ('problem' in result) return { ok: false, problem: result.problem };
    const translation = readTranslation(result.json);
    if (!translation) return { ok: false, problem: 'failed' };
    await browser.storage.local.set({ [key]: translation }).catch(() => undefined);
    return { ok: true, translation, model: settings.model };
  })().finally(() => pending.delete(key));
  pending.set(key, answer);
  return answer;
}

let warmedAt = 0;
const WARM_EVERY_MS = 5 * 60_000;

/** Loads the model ahead of the first line (a panel without English opened). At most once in five minutes. */
export async function warmModel(): Promise<void> {
  const settings = await loadAiSettings();
  if (!settings.enabled || Date.now() - warmedAt < WARM_EVERY_MS) return;
  warmedAt = Date.now();
  await post('/api/chat', warmBody(settings));
}

/** Settings' "Test": is Ollama there, does it let us in, and does it have the model? */
export async function testOllama(): Promise<{ ok: true } | { ok: false; problem: AiProblem }> {
  const settings = await loadAiSettings();
  const result = await post('/api/show', { model: settings.model }, 10_000);
  return 'problem' in result ? { ok: false, problem: result.problem } : { ok: true };
}

/** The same chat call for any job: a system line, one user line, a JSON schema, a seed that may differ per try. */
function taskBody(settings: AiSettings, system: string, user: string, schema: object, seed: number) {
  return {
    model: settings.model,
    stream: false,
    think: false,
    format: schema,
    keep_alive: KEEP_ALIVE,
    options: { ...modelOptions(settings), seed },
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
  };
}

type TaskAnswer<T> = { ok: true; value: T; model: string } | { ok: false; problem: AiProblem };

/** Runs a job once and keeps its answer by key (the same input gives the same output), asking twice at once shares one call. */
async function keptTask<T>(
  key: string,
  body: (settings: AiSettings) => unknown,
  read: (json: unknown) => T | null,
): Promise<TaskAnswer<T>> {
  const settings = await loadAiSettings();
  if (!settings.enabled) return { ok: false, problem: 'off' };
  const storageKey = `${key}`;
  try {
    const kept = (await browser.storage.local.get(storageKey))[storageKey];
    if (kept !== undefined) return { ok: true, value: kept as T, model: settings.model };
  } catch {
    // Storage unavailable: ask the model.
  }
  const running = pendingTasks.get(storageKey) as Promise<TaskAnswer<T>> | undefined;
  if (running) return running;
  const answer = (async (): Promise<TaskAnswer<T>> => {
    const result = await post('/api/chat', body(settings));
    if ('problem' in result) return { ok: false, problem: result.problem };
    const value = read(result.json);
    if (value === null) return { ok: false, problem: 'failed' };
    await browser.storage.local.set({ [storageKey]: value }).catch(() => undefined);
    return { ok: true, value, model: settings.model };
  })().finally(() => pendingTasks.delete(storageKey));
  pendingTasks.set(storageKey, answer);
  return answer;
}

const pendingTasks = new Map<string, Promise<unknown>>();

/** A written example sentence for a word (R8b); the page checks it against the breakdown and asks again if refused. */
export async function writeExample(request: ExampleRequest): Promise<TaskAnswer<Example>> {
  const settings = await loadAiSettings();
  return keptTask(
    exampleKey(settings.model, request),
    (s) => taskBody(s, EXAMPLE_SYSTEM, examplePrompt(request), EXAMPLE_SCHEMA, 42 + request.attempt),
    readExample,
  );
}

/** What a learner's sentence literally reads as (R8d). */
export async function readSentence(request: ReadsRequest): Promise<TaskAnswer<string>> {
  const settings = await loadAiSettings();
  return keptTask(readsKey(settings.model, request.text), (s) => taskBody(s, READS_SYSTEM, request.text, READS_SCHEMA, 42), readReading);
}
