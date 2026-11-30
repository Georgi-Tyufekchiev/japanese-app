import { useCallback, useEffect, useRef, useState } from 'react';
import { browser } from 'wxt/browser';

import type { SentenceBreakdown } from '@/services/db/breakdown';

import { keptTranslationFor } from './kept';
import { AI_CANCEL_MESSAGE, AI_TRANSLATE_MESSAGE, translationPrompt, type AiAnswer, type AiProblem } from './translate';
import { useAiEnabled } from './useAiEnabled';

/**
 * `hidden`: nothing to offer (the AI is off, or no line). `offer`: a line without English, shown with a Translate button.
 * `done`: the AI's English, made before or just now (kept, marked ✦).
 */
export type AiTranslationState =
  | { status: 'hidden' }
  | { status: 'offer' }
  | { status: 'working' }
  | { status: 'done'; translation: string }
  | { status: 'problem'; problem: AiProblem };

/** An answer is for the line it was asked for: a late one must not land on whatever line is showing now. */
export const answerIsForLine = (shown: string | null, asked: string): boolean => shown === asked;

/**
 * The AI's English for a line that has none of its own (breakdown.md 5 Q6). **It asks nothing by itself**: a translation
 * made before is read from storage (never from Ollama), and otherwise `ask` runs only when the learner clicks Translate;
 * `stop` ends it. Pass null for a line that has English (or none): `hidden`.
 */
export function useAiTranslation(line: SentenceBreakdown | null): AiTranslationState & { ask: () => void; stop: () => void } {
  const enabled = useAiEnabled();
  const text = line?.text ?? null;
  const shown = useRef<string | null>(text);
  shown.current = text;
  const [kept, setKept] = useState<string | null>(null);
  const [asking, setAsking] = useState<{ status: 'idle' | 'working' } | { status: 'problem'; problem: AiProblem }>({ status: 'idle' });

  // Another line: nothing asked for it yet. A kept translation is looked up now and again whenever storage changes
  // (Translate lines, in the transcript, keeps its answers while a card is open).
  useEffect(() => {
    setAsking({ status: 'idle' });
    setKept(null);
    if (!text || !enabled) return;
    let live = true;
    const read = () =>
      void keptTranslationFor(text).then((found) => {
        if (live && found) setKept(found.translation);
      });
    read();
    const changed = (_: unknown, area: string) => area === 'local' && read();
    browser.storage.onChanged.addListener(changed);
    return () => {
      live = false;
      browser.storage.onChanged.removeListener(changed);
    };
  }, [text, enabled]);

  const ask = useCallback(() => {
    if (!line) return;
    const asked = line.text;
    setAsking({ status: 'working' });
    browser.runtime
      .sendMessage({ type: AI_TRANSLATE_MESSAGE, text: asked, prompt: translationPrompt(line) })
      .then((answer: AiAnswer | null) => {
        if (!answerIsForLine(shown.current, asked)) return;
        if (answer?.ok) setKept(answer.translation);
        setAsking(!answer || answer.ok || answer.problem === 'cancelled' ? { status: 'idle' } : { status: 'problem', problem: answer.problem });
      })
      // The background script went away mid-request (or the extension was reloaded): say so rather than show nothing.
      .catch(() => answerIsForLine(shown.current, asked) && setAsking({ status: 'problem', problem: 'failed' }));
  }, [line]);

  const stop = useCallback(() => void browser.runtime.sendMessage({ type: AI_CANCEL_MESSAGE }).catch(() => undefined), []);

  const state: AiTranslationState = !line || !enabled
    ? { status: 'hidden' }
    : kept
      ? { status: 'done', translation: kept }
      : asking.status === 'working'
        ? { status: 'working' }
        : asking.status === 'problem'
          ? { status: 'problem', problem: asking.problem }
          : { status: 'offer' };
  return { ...state, ask, stop };
}
