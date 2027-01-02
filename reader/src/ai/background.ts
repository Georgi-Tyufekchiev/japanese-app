import { browser } from 'wxt/browser';

import { contextBlock, contextHash, trimContext } from './context';
import { ollama } from './ollama';
import {
  AI_SETTINGS_KEY,
  chatBody,
  KEEP_ALIVE,
  modelOptions,
  readAiSettings,
  readTranslation,
  RETRY_NOTE,
  translationKey,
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
  readsPrompt,
  readExample,
  readReading,
  readsKey,
  type Example,
  type ExampleRequest,
  type ReadsRequest,
} from './tasks';

/**
 * The background script's side of the local AI (docs/breakdown.md 5 Q6, 10.6): it talks to Ollama through `ollama.ts`
 * (host permission for 127.0.0.1:11434; a page's own origin would be refused), and keeps the translations, made once
 * per line, model and prompt version. It only answers a request a page made on the learner's click; it never starts one,
 * and `ollama.ts` frees the model once the last of them has ended.
 */

export async function loadAiSettings(): Promise<AiSettings> {
  try {
    return readAiSettings((await browser.storage.local.get(AI_SETTINGS_KEY))[AI_SETTINGS_KEY]);
  } catch {
    return readAiSettings(null);
  }
}

/** Who may stop what: a line's translation is its own, so one card's Stop leaves the others running. */
const lineOwner = (text: string, context: unknown) => JSON.stringify([text, trimContext(context)]);
// Register before the first storage read so an immediate Stop also covers a cold start.
const active = new Map<string, Set<AbortController>>();

/**
 * A call that loads the model, kept awake: Chrome ends an idle background script after half a minute, and a large model
 * takes longer than that to load.
 */
async function runModel(body: { model: string }, owner: string) {
  const awake = setInterval(() => void browser.runtime.getPlatformInfo?.()?.catch(() => undefined), 20_000);
  try {
    return await ollama.run('/api/chat', body, owner);
  } finally {
    clearInterval(awake);
  }
}

/** Lines being translated now: asking twice (the card closed and opened again) waits for the same answer. */
const pending = new Map<string, Promise<AiAnswer>>();

export async function translateLine(request: AiTranslateRequest): Promise<AiAnswer> {
  const owner = lineOwner(request.text, request.context);
  const calls = active.get(owner) ?? new Set<AbortController>();
  const call = new AbortController();
  calls.add(call);
  active.set(owner, calls);
  try {
    return await translateActive(request, owner, call.signal);
  } finally {
    calls.delete(call);
    if (!calls.size) active.delete(owner);
  }
}

async function translateActive(request: AiTranslateRequest, owner: string, signal: AbortSignal): Promise<AiAnswer> {
  const settings = await loadAiSettings();
  if (!settings.enabled) return { ok: false, problem: 'off' };
  const context = request.context ?? null;
  const key = translationKey(settings.model, request.text, await contextHash(context));
  try {
    const kept = (await browser.storage.local.get(key))[key];
    if (typeof kept === 'string') return { ok: true, translation: kept, model: settings.model };
  } catch {
    // Storage unavailable: ask the model.
  }
  if (signal.aborted) return { ok: false, problem: 'cancelled' };
  const running = pending.get(key);
  if (running) return running;
  const answer = (async (): Promise<AiAnswer> => {
    const prompt = `${request.prompt}${contextBlock(context)}`;
    const asked = { text: request.text, context };
    // A refused answer is asked once more; then there is none.
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const body = chatBody(settings, attempt ? `${prompt}${RETRY_NOTE}` : prompt, 42 + attempt);
      const result = await runModel(body, owner);
      if (signal.aborted) return { ok: false, problem: 'cancelled' };
      if ('problem' in result) return { ok: false, problem: result.problem };
      const translation = readTranslation(result.json, asked);
      if (!translation) continue;
      const made = { [key]: translation };
      await browser.storage.local.set(made).catch(() => undefined);
      return { ok: true, translation, model: settings.model };
    }
    return { ok: false, problem: 'failed' };
  })().finally(() => pending.delete(key));
  pending.set(key, answer);
  return answer;
}

/** Settings' "Test": is Ollama there, does it let us in, and does it have the model? */
export async function testOllama(): Promise<{ ok: true } | { ok: false; problem: AiProblem }> {
  const settings = await loadAiSettings();
  const result = await ollama.post('/api/show', { model: settings.model }, 10_000);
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
  body: (settings: AiSettings) => { model: string },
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
    const result = await runModel(body(settings), 'reader');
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

/**
 * Stops what the AI is doing now (a Stop button); the model is freed once the stopped calls have ended. With `text`, only
 * that line's translation. A song being prepared has its own Stop (`song/background.ts`) and is left alone.
 */
export function cancelAi(text?: string, context?: unknown): void {
  const targets = text ? [lineOwner(text, context)] : active.keys();
  for (const owner of targets) {
    for (const call of active.get(owner) ?? []) call.abort();
    ollama.cancel(owner);
  }
  if (!text) ollama.cancel('reader');
}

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
  return keptTask(readsKey(settings.model, request.text), (s) => taskBody(s, READS_SYSTEM, readsPrompt(request), READS_SCHEMA, 42), readReading);
}
