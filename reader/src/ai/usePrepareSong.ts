import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { browser } from 'wxt/browser';

import type { SentenceBreakdown } from '@/services/db/breakdown';

import { jobsToPrepare, prepareLines, type About, type PrepareProgress, type PrepareResult } from './prepare';
import { AI_CANCEL_MESSAGE, type AiAnswer, type AiTranslateRequest } from './translate';
import { useAiEnabled } from './useAiEnabled';

export type PrepareState =
  | { status: 'hidden' }
  /** The AI is off, and some lines have no English: the panel says how many and where the AI is turned on. */
  | { status: 'off'; count: number }
  /** The AI is on, but every line already has English: nothing to translate, and the panel says so. */
  | { status: 'covered' }
  | { status: 'ready'; count: number }
  | { status: 'running'; progress: PrepareProgress }
  | { status: 'finished'; result: PrepareResult };

/**
 * Translate lines without English: the state for the button, and `start` / `stop`. Nothing runs until `start`. With
 * the AI off, only a count of the lines without English (hidden when there are none); a new song (other lines) cancels
 * a run in progress.
 */
export function usePrepareSong(
  lines: readonly (SentenceBreakdown | null)[],
  english: readonly (string | null | undefined)[],
  /** Present: each line is translated with its neighbours (and the title), as the cards that ask the same way. */
  about?: About,
): { state: PrepareState; start: () => void; stop: () => void } {
  const enabled = useAiEnabled();
  const [run, setRun] = useState<PrepareState | null>(null);
  const stopped = useRef(false);
  const runId = useRef(0);
  const running = useRef(false);
  /** The line being translated now: Stop ends that one, not a card's. */
  const asking = useRef<AiTranslateRequest | null>(null);
  const title = about?.title;
  const song = about?.song;
  // Kept while the transcript is the same: a panel draws again at every line, and 2,000 lines take a while to go through.
  const wanted = useMemo(() => jobsToPrepare(lines, english, title === undefined ? undefined : { title, song }), [lines, english, title, song]);
  const cancel = useCallback(() => {
    if (asking.current)
      void browser.runtime
        .sendMessage({ type: AI_CANCEL_MESSAGE, text: asking.current.text, context: asking.current.context })
        .catch(() => undefined);
  }, []);

  // Stop the outgoing request on a transcript change or unmount. A later run cannot revive the old loop.
  useEffect(() => {
    setRun(null);
    return () => {
      if (running.current && !stopped.current) cancel();
      stopped.current = true;
      running.current = false;
      asking.current = null;
      runId.current += 1;
    };
  }, [lines, title, song, cancel]);

  const start = useCallback(() => {
    const todo = jobsToPrepare(lines, english, title === undefined ? undefined : { title, song });
    if (todo.length === 0) return;
    stopped.current = false;
    running.current = true;
    const mine = ++runId.current;
    setRun({ status: 'running', progress: { done: 0, total: todo.length, failed: 0 } });
    const ask = (message: AiTranslateRequest) => {
      asking.current = message;
      return browser.runtime.sendMessage(message) as Promise<AiAnswer | null>;
    };
    void prepareLines(
      todo,
      ask,
      (progress) => mine === runId.current && !stopped.current && setRun({ status: 'running', progress }),
      // A newer transcript owns the hook now. Do not let clearing `stopped` for its run revive this one.
      () => mine !== runId.current || stopped.current,
    ).then((result) => {
      if (mine === runId.current) {
        running.current = false;
        asking.current = null;
      }
      if (mine === runId.current) setRun({ status: 'finished', result });
    });
  }, [lines, english, title, song]);

  // Stop: no more lines, and the line being translated is cut short (the model is then freed by the background script).
  const stop = useCallback(() => {
    stopped.current = true;
    cancel();
  }, [cancel]);

  if (lines.length === 0) return { state: { status: 'hidden' }, start, stop };
  if (!enabled) return { state: wanted.length > 0 ? { status: 'off', count: wanted.length } : { status: 'hidden' }, start, stop };
  if (run && !(run.status === 'finished' && wanted.length === 0)) return { state: run, start, stop };
  return { state: wanted.length > 0 ? { status: 'ready', count: wanted.length } : { status: 'covered' }, start, stop };
}
