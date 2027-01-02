import type { SentenceBreakdown } from '@/services/db/breakdown';

import type { About } from './prepare';
import { PROBLEM_TEXT } from './translate';
import { usePrepareSong, type PrepareState } from './usePrepareSong';

/** The button for the whole script: its lines without English, translated one after another, with a count and a Stop. */
function TranslateLinesView({ state, onStart, onStop }: { state: PrepareState; onStart: () => void; onStop: () => void }) {
  if (state.status === 'hidden') return null;
  // Songs and many videos have no English: say so, rather than nothing, and where the translating is turned on.
  if (state.status === 'off')
    return (
      <span className="panel-hint" lang="en" title="Turn it on in Study → Settings → Translation by AI">
        No English for {state.count === 1 ? '1 line' : `${state.count} lines`} · ✦ AI translation is off in Settings
      </span>
    );
  if (state.status === 'covered')
    return (
      <span className="panel-hint" lang="en" title="Only lines without English are translated">
        ✦ Every line has English
      </span>
    );
  if (state.status === 'ready')
    return (
      <button
        className="button small quiet"
        lang="en"
        title="Translate every line without English"
        onClick={onStart}
      >
        ✦ Translate {state.count === 1 ? '1 line' : `${state.count} lines`}
      </button>
    );
  if (state.status === 'running')
    return (
      <span className="panel-hint" lang="en">
        ✦{' '}
        <span className="panel-count">
          {state.progress.done + state.progress.failed} / {state.progress.total}
        </span>{' '}
        <button className="button small quiet" onClick={onStop}>
          Stop
        </button>
      </span>
    );
  const { result } = state;
  return (
    <span className="panel-hint" lang="en">
      {result.problem
        ? `✦ ${PROBLEM_TEXT[result.problem]}`
        : `✦ ${result.done} of ${result.total} translated${result.failed > 0 ? `, ${result.failed} not translated` : ''}${result.stopped ? ' (stopped)' : ''}`}
      {(result.stopped || result.failed > 0 || result.problem !== null) && (
        <button className="button small quiet" title="Translate remaining lines again" onClick={onStart}>
          {result.stopped ? 'Resume' : 'Retry'}
        </button>
      )}
    </span>
  );
}

/**
 * "Translate lines without English", for a transcript or a song (breakdown.md 5 Q6): the one place a whole script is
 * translated, and only on this click. With the AI off, a quiet note of how many lines have no English; a quiet note
 * when every line has English; nothing runs before it.
 */
export function TranslateLinesButton({
  lines,
  english,
  context,
}: {
  lines: readonly (SentenceBreakdown | null)[];
  english: readonly (string | null | undefined)[];
  /** Translate each line with its neighbours and this title; pass it only where the line cards get `contextAt` too. */
  context?: About;
}) {
  const { state, start, stop } = usePrepareSong(lines, english, context);
  return <TranslateLinesView state={state} onStart={start} onStop={stop} />;
}
