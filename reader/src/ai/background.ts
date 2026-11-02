import { browser } from 'wxt/browser';

import {
  AI_SETTINGS_KEY,
  chatBody,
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
