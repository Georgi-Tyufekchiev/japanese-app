import type { SentenceBreakdown } from '@/services/db/breakdown';

import { PROBLEM_TEXT } from './translate';
import { usePrepareSong, type PrepareState } from './usePrepareSong';

/** The button for the whole script: its lines without English, translated one after another, with a count and a Stop. */
function TranslateLinesView({ state, onStart, onStop }: { state: PrepareState; onStart: () => void; onStop: () => void }) {
  if (state.status === 'hidden') return null;
  if (state.status === 'covered')
    return (
      <span className="panel-hint" lang="en" title="The local AI translates only lines without English, and every line here has it.">
        ✦ Every line has English
      </span>
    );
  if (state.status === 'ready')
    return (
      <button
        className="button small quiet"
        lang="en"
        title="Translate every line without English now, on this PC, so each card opens with its translation. The model is loaded for this and freed when it is done."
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
    </span>
  );
}

/**
 * "Translate lines without English", for a transcript or a song (breakdown.md 5 Q6): the one place a whole script is
 * translated, and only on this click. Hidden when the AI is off; a quiet note when every line has English; nothing
 * runs before it.
 */
export function TranslateLinesButton({ lines, english }: { lines: readonly (SentenceBreakdown | null)[]; english: readonly (string | null | undefined)[] }) {
  const { state, start, stop } = usePrepareSong(lines, english);
  return <TranslateLinesView state={state} onStart={start} onStop={stop} />;
}
