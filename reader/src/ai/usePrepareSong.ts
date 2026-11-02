import { useCallback, useEffect, useRef, useState } from 'react';
import { browser } from 'wxt/browser';

import type { SentenceBreakdown } from '@/services/db/breakdown';

import { linesToPrepare, prepareLines, type PrepareProgress, type PrepareResult } from './prepare';
import { AI_SETTINGS_KEY, readAiSettings, type AiAnswer } from './translate';

export type PrepareState =
  | { status: 'hidden' }
  | { status: 'ready'; count: number }
  | { status: 'running'; progress: PrepareProgress }
  | { status: 'finished'; result: PrepareResult };

/** Whether the learner has turned the local AI on (Settings), kept up to date while the page is open. */
function useAiEnabled(): boolean {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    let live = true;
    const read = () =>
      browser.storage.local
        .get(AI_SETTINGS_KEY)
        .then((stored) => live && setEnabled(readAiSettings(stored[AI_SETTINGS_KEY]).enabled))
        .catch(() => undefined);
    void read();
    const changed = (_: unknown, area: string) => area === 'local' && void read();
    browser.storage.onChanged.addListener(changed);
    return () => {
      live = false;
      browser.storage.onChanged.removeListener(changed);
    };
  }, []);
  return enabled;
}

/**
 * Prepare this song: the state for the button, and `start` / `stop`. Hidden when the AI is off or every line has
 * English; a new song (other lines) cancels a run in progress.
 */
export function usePrepareSong(
  lines: readonly (SentenceBreakdown | null)[],
  english: readonly (string | null | undefined)[],
): { state: PrepareState; start: () => void; stop: () => void } {
  const enabled = useAiEnabled();
  const [run, setRun] = useState<PrepareState | null>(null);
  const stopped = useRef(false);
  const runId = useRef(0);
  const wanted = linesToPrepare(lines, english);

  // Other lines: the run belongs to the song it started on.
  useEffect(() => {
    stopped.current = true;
    runId.current += 1;
    setRun(null);
  }, [lines]);

  const start = useCallback(() => {
    const todo = linesToPrepare(lines, english);
    if (todo.length === 0) return;
    stopped.current = false;
    const mine = ++runId.current;
    setRun({ status: 'running', progress: { done: 0, total: todo.length, failed: 0 } });
    const ask = (message: object) => browser.runtime.sendMessage(message) as Promise<AiAnswer | null>;
    void prepareLines(
      todo,
      ask,
      (progress) => mine === runId.current && !stopped.current && setRun({ status: 'running', progress }),
      () => stopped.current,
    ).then((result) => {
      if (mine === runId.current) setRun({ status: 'finished', result });
    });
  }, [lines, english]);

  const stop = useCallback(() => {
    stopped.current = true;
  }, []);

  if (!enabled || lines.length === 0) return { state: { status: 'hidden' }, start, stop };
  if (run) return { state: run, start, stop };
  return { state: wanted.length > 0 ? { status: 'ready', count: wanted.length } : { status: 'hidden' }, start, stop };
}
