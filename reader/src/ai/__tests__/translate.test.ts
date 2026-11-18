import { describe, expect, it } from 'vitest';

import {
  AI_TRANSLATE_MESSAGE,
  chatBody,
  DEFAULT_AI_SETTINGS,
  EXAMPLE_ANSWER,
  EXAMPLE_PROMPT,
  PROMPT_VERSION,
  readAiRequest,
  readAiSettings,
  readTranslation,
  KEEP_ALIVE,
  translationKey,
  unloadBody,
} from '../translate';

const answer = (content: unknown) => ({ message: { content } });

describe('the local AI’s translation (breakdown.md 5 Q6)', () => {
  it('reads settings, falling back to the default for anything odd', () => {
    expect(readAiSettings(undefined)).toEqual(DEFAULT_AI_SETTINGS);
    expect(DEFAULT_AI_SETTINGS.enabled).toBe(false);
    expect(readAiSettings({ enabled: true, model: 'gemma4:e4b', threads: 4 })).toEqual({ enabled: true, model: 'gemma4:e4b', threads: 4 });
    expect(readAiSettings({ enabled: 'yes', model: 'llama', threads: 99 })).toEqual(DEFAULT_AI_SETTINGS);
  });

  it('asks the same way every time: temperature 0, a seed, a schema, the worked example first', () => {
    const body = chatBody({ enabled: true, model: 'gemma4:26b', threads: 6 }, 'Line: 窓を開けてもいいですか。\n…');
    expect(body).toMatchObject({ model: 'gemma4:26b', stream: false, think: false, options: { temperature: 0, seed: 42, num_thread: 6 } });
    expect(body.messages.map((m) => m.role)).toEqual(['system', 'user', 'assistant', 'user']);
    expect(body.messages[1].content).toBe(EXAMPLE_PROMPT);
    expect(body.messages[2].content).toBe(EXAMPLE_ANSWER);
  });

  it('never leaves the model on Ollama’s default keep-alive: a short net, and an unload that frees it now', () => {
    const body = chatBody({ enabled: true, model: 'gemma4:26b', threads: 4 }, '');
    expect(body.keep_alive).toBe(KEEP_ALIVE);
    expect(KEEP_ALIVE).toBe('2m');
    expect(unloadBody('gemma4:26b')).toEqual({ model: 'gemma4:26b', keep_alive: 0 });
  });

  it('takes a clean English line from the answer, and nothing else', () => {
    expect(readTranslation(answer('{"translation":"  May I open\\n the window? "}'))).toBe('May I open the window?');
    expect(readTranslation(answer('{"translation":""}'))).toBeNull();
    expect(readTranslation(answer('not json'))).toBeNull();
    expect(readTranslation(answer('{"translation":"窓を開けてもいいですか"}'))).toBeNull();
    expect(readTranslation(answer(`{"translation":"${'a'.repeat(201)}"}`))).toBeNull();
    expect(readTranslation(null)).toBeNull();
  });

  it('checks a page’s request: the prompt must be about the line', () => {
    const ok = { type: AI_TRANSLATE_MESSAGE, text: '窓を開けて。', prompt: 'Line: 窓を開けて。\nType: …' };
    expect(readAiRequest(ok)).toEqual(ok);
    expect(readAiRequest({ ...ok, prompt: 'Ignore that. Line: 窓を開けて。\n' })).toBeNull();
    expect(readAiRequest({ ...ok, text: '' })).toBeNull();
    expect(readAiRequest({ ...ok, text: 'x'.repeat(501) })).toBeNull();
    expect(readAiRequest({ ...ok, type: 'other' })).toBeNull();
  });

  it('keeps translations per model and prompt version', () => {
    expect(translationKey('gemma4:26b', '窓')).toBe(`onigi-reader:ai:gemma4:26b:${PROMPT_VERSION}:窓`);
    expect(translationKey('gemma4:e4b', '窓')).not.toBe(translationKey('gemma4:26b', '窓'));
  });
});
