import { useEffect, useRef, useState } from 'react';

import type { GrammarPattern } from '@/utils/grammarPatterns';

import { useDataStore } from '../dataStore';
import type { Origin } from '../trail';
import { familiarExamples, moreExamples, originId, type Familiar } from './familiar';

export interface FamiliarState {
  /** Null while they are read. */
  found: Familiar | 'failed' | null;
  retry: () => void;
  /** Reads further for "More examples". */
  more: () => void;
}

/** A pattern's familiar examples. One per page: its list and its practice are handed the same answer, read once. */
export function useFamiliar(pattern: GrammarPattern, origin?: Origin): FamiliarState {
  const revision = useDataStore((s) => s.revision);
  const id = `${pattern.id}\n${originId(origin)}`;
  const [loaded, setLoaded] = useState<{ id: string; found: Familiar | 'failed' } | null>(null);
  const [attempt, setAttempt] = useState(0);
  // What is on the page, so that a refresh leaves it where it is.
  const shown = useRef<{ id: string; keys: string[] }>({ id: '', keys: [] });
  const running = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    running.current = controller;
    const keep = shown.current.id === id ? shown.current.keys : [];
    familiarExamples(pattern, { origin, keep, signal: controller.signal }).then(
      (found) => {
        if (controller.signal.aborted) return;
        shown.current = { id, keys: [...found.mine, ...(found.other ? [found.other] : [])].map((e) => e.key) };
        setLoaded({ id, found });
      },
      () => !controller.signal.aborted && setLoaded({ id, found: 'failed' }),
    );
    return () => controller.abort();
    // The origin is named by `id`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pattern, id, revision, attempt]);

  const found = loaded?.id === id ? loaded.found : null;
  const more = () => {
    const controller = running.current;
    if (!controller || found === null || found === 'failed') return;
    void moreExamples(pattern, found, controller.signal).then(
      (next) => !controller.signal.aborted && setLoaded({ id, found: next }),
      () => undefined,
    );
  };
  return { found, retry: () => setAttempt((n) => n + 1), more };
}
