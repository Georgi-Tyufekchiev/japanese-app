import { useEffect, useState } from 'react';
import { browser } from 'wxt/browser';

import type { SentenceBreakdown } from '@/services/db/breakdown';

import { AI_TRANSLATE_MESSAGE, AI_WARM_MESSAGE, translationPrompt, type AiAnswer } from './translate';

export type AiTranslationState = { status: 'idle' | 'working' } | { status: 'done'; translation: string } | { status: 'problem'; answer: AiAnswer & { ok: false } };

/**
 * The AI's English for a line that has none of its own (pc-reader.md 6.9 Q6), asked of the background script when the
 * card opens. `idle` while there is nothing to ask (the line has English, or no line). Off in Settings: stays quiet.
 */
export function useAiTranslation(line: SentenceBreakdown | null, wanted: boolean): AiTranslationState {
  const [state, setState] = useState<AiTranslationState>({ status: 'idle' });
  useEffect(() => {
    if (!line || !wanted) {
      setState({ status: 'idle' });
      return;
    }
    let live = true;
    setState({ status: 'working' });
    const message = { type: AI_TRANSLATE_MESSAGE, text: line.text, prompt: translationPrompt(line) };
    browser.runtime
      .sendMessage(message)
      .then((answer: AiAnswer | null) => {
        if (!live) return;
        if (!answer) setState({ status: 'idle' });
        else if (answer.ok) setState({ status: 'done', translation: answer.translation });
        else setState({ status: 'problem', answer });
      })
      // The background script went away mid-request (or the extension was reloaded): say so rather than show nothing.
      .catch(() => live && setState({ status: 'problem', answer: { ok: false, problem: 'failed' } }));
    return () => {
      live = false;
    };
  }, [line, wanted]);
  return state;
}

/** Loads the model while the learner watches something without English, so the first card doesn't wait for it. */
export function useAiWarm(active: boolean): void {
  useEffect(() => {
    if (active) void browser.runtime.sendMessage({ type: AI_WARM_MESSAGE }).catch(() => undefined);
  }, [active]);
}
