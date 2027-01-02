import { useCallback, useEffect, useRef, useState } from 'react';
import { browser } from 'wxt/browser';

import type { SentenceBreakdown } from '@/services/db/breakdown';

import { trimContext, type LineContext } from './context';
import { keptInContext } from './kept';
import { AI_CANCEL_MESSAGE, AI_SETTINGS_KEY, AI_TRANSLATE_MESSAGE, translateFields, type AiAnswer, type AiProblem } from './translate';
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

/** What is held for the line showing; nothing of another's, even before the effects have run for a new line. */
export const forLine = <T>(held: { asked: string | null; value: T } | null, asked: string | null): T | null => (held && held.asked === asked ? held.value : null);

type Asking = { status: 'idle' | 'working' } | { status: 'problem'; problem: AiProblem };

/**
 * The AI's English for a line that has none of its own (breakdown.md 5 Q6). **It asks nothing by itself**: a translation
 * made before is read from storage (never from Ollama), and otherwise `ask` runs only when the learner clicks Translate;
 * `stop` ends it. Pass null for a line that has English (or none): `hidden`.
 */
export function useAiTranslation(
  line: SentenceBreakdown | null,
  context?: LineContext | null,
): AiTranslationState & { ask: () => void; stop: () => void } {
  const enabled = useAiEnabled();
  const text = line?.text ?? null;
  // By value: a caller builds a new object on every render.
  const about = JSON.stringify(trimContext(context));
  const asked = text === null ? null : JSON.stringify([text, about]);
  const shown = useRef<string | null>(asked);
  shown.current = asked;
  const [heldKept, setKept] = useState<{ asked: string | null; value: string } | null>(null);
  const [heldAsking, setAsking] = useState<{ asked: string | null; value: Asking } | null>(null);
  const kept = forLine(heldKept, asked);
  const asking: Asking = forLine(heldAsking, asked) ?? { status: 'idle' };

  // Another line: nothing asked for it yet. A kept translation is looked up now and again whenever storage changes
  // (Translate lines, in the transcript, keeps its answers while a card is open).
  useEffect(() => {
    setAsking(null);
    setKept(null);
    if (!text || !enabled) return;
    let live = true;
    const read = () =>
      void keptInContext(text, JSON.parse(about) as LineContext | null).then((found) => {
        if (live && found) setKept({ asked, value: found.translation });
      });
    read();
    const changed = (changes: object, area: string) => {
      if (area !== 'local') return;
      // Another model: its English, or the button again.
      if (AI_SETTINGS_KEY in changes) setKept(null);
      read();
    };
    browser.storage.onChanged.addListener(changed);
    return () => {
      live = false;
      browser.storage.onChanged.removeListener(changed);
    };
  }, [text, about, asked, enabled]);

  const ask = useCallback(() => {
    if (!line || asked === null) return;
    setAsking({ asked, value: { status: 'working' } });
    browser.runtime
      .sendMessage({ type: AI_TRANSLATE_MESSAGE, ...translateFields(line, JSON.parse(about) as LineContext | null) })
      .then((answer: AiAnswer | null) => {
        if (!answerIsForLine(shown.current, asked)) return;
        if (answer?.ok) setKept({ asked, value: answer.translation });
        setAsking(!answer || answer.ok || answer.problem === 'cancelled' ? null : { asked, value: { status: 'problem', problem: answer.problem } });
      })
      // The background script went away mid-request (or the extension was reloaded): say so rather than show nothing.
      .catch(() => answerIsForLine(shown.current, asked) && setAsking({ asked, value: { status: 'problem', problem: 'interrupted' } }));
  }, [line, about, asked]);

  const stop = useCallback(() => void browser.runtime.sendMessage({ type: AI_CANCEL_MESSAGE, text, context: JSON.parse(about) }).catch(() => undefined), [text, about]);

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
