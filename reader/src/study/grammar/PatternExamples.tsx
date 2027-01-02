/**
 * The examples on a pattern's page, the familiar ones first (familiar.ts): the line the learner came from, two of
 * their own sentences, one from the corpus, and the rest behind "More examples".
 */
import { useEffect, useRef, useState } from 'react';

import type { GrammarPattern } from '@/utils/grammarPatterns';

import { useDataStore } from '../dataStore';
import type { Origin } from '../trail';
import { ExampleList } from './ExampleList';
import { familiarExamples, moreExamples, type Familiar } from './familiar';

export const originId = (origin: Origin | undefined): string =>
  !origin ? '' : origin.kind === 'line' ? origin.lineKey : `${origin.lineKey ?? ''}\n${origin.text}`;

/** The sections, drawn from an answer. */
export function ExampleSections({
  found,
  origin,
  open,
  onMore,
}: {
  found: Familiar;
  origin?: Origin;
  /** "More examples" has been asked for. */
  open: boolean;
  onMore: () => void;
}) {
  return (
    <>
      {found.origin && <ExampleList title={origin?.kind === 'text' ? 'Your sentence' : 'Your line'} examples={[found.origin]} empty="" />}
      {found.mine.length > 0 && <ExampleList title="In your own sentences" examples={found.mine} empty="" />}
      <ExampleList title="Another example" examples={found.other ? [found.other] : []} empty="No checked example in the corpus yet." />
      {open && found.more.length > 0 && <ExampleList title="More examples" examples={found.more} empty="" />}
      {(open ? !found.cursor.done : found.more.length > 0 || !found.cursor.done) && (
        <button className="button quiet small more-examples" data-focus="more-examples" onClick={onMore}>
          More examples
        </button>
      )}
    </>
  );
}

export function PatternExamples({ pattern, origin }: { pattern: GrammarPattern; origin?: Origin }) {
  const revision = useDataStore((s) => s.revision);
  const id = `${pattern.id}\n${originId(origin)}`;
  const [loaded, setLoaded] = useState<{ id: string; found: Familiar | 'failed' } | null>(null);
  const [open, setOpen] = useState(false);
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
  if (found === null) return <p className="muted">Finding sentences that really use it…</p>;
  if (found === 'failed')
    return (
      <p className="muted">
        The examples couldn't be read.{' '}
        <button className="link" onClick={() => setAttempt((n) => n + 1)}>
          Try again
        </button>
      </p>
    );
  const more = () => {
    setOpen(true);
    const controller = running.current!;
    void moreExamples(pattern, found, controller.signal).then(
      (next) => !controller.signal.aborted && setLoaded({ id, found: next }),
      () => undefined,
    );
  };
  return <ExampleSections found={found} origin={origin} open={open} onMore={more} />;
}
