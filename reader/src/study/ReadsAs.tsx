import { useRef, useState } from 'react';
import { browser } from 'wxt/browser';

import type { SentenceBreakdown } from '@/services/db/breakdown';

import { AI_READS_MESSAGE } from '../ai/tasks';
import { PROBLEM_TEXT, wordRows, type AiProblem } from '../ai/translate';
import { useAiEnabled } from '../ai/useAiEnabled';
import { InfoButton } from '../ui/InfoButton';

type State = { status: 'idle' } | { status: 'working' } | { status: 'done'; text: string } | { status: 'problem'; problem: AiProblem };

/**
 * "What does this read as?" (breakdown.md 5, R8d): the AI says in English what the sentence literally reads as, as
 * written, so the learner can compare it with what they meant. It does not say right or wrong, correct anything or
 * explain; an answer that does is dropped (`readReading`). Never logged, never a review.
 */
export function ReadsAs({ line }: { line: SentenceBreakdown }) {
  const { text } = line;
  /** A late answer for an earlier sentence must not show under this one. */
  const shown = useRef(text);
  shown.current = text;
  const enabled = useAiEnabled();
  // Held with its sentence, so another sentence never shows it, not for one frame.
  const [held, setHeld] = useState<{ text: string; state: State } | null>(null);
  const state: State = held?.text === text ? held.state : { status: 'idle' };
  const setState = (next: State) => setHeld({ text, state: next });
  if (!enabled) return null;

  const ask = async () => {
    setState({ status: 'working' });
    try {
      const message = { type: AI_READS_MESSAGE, text, words: wordRows(line) };
      const answer = (await browser.runtime.sendMessage(message)) as { ok: true; value: string } | { ok: false; problem: AiProblem } | null;
      if (shown.current !== text) return;
      if (!answer) setState({ status: 'idle' });
      else if (answer.ok) setState({ status: 'done', text: answer.value });
      else setState({ status: 'problem', problem: answer.problem });
    } catch {
      if (shown.current === text) setState({ status: 'problem', problem: 'interrupted' });
    }
  };

  return (
    <section className="card reads-as">
      <div className="settings-heading">
        <h2 className="section-title">What it reads as</h2>
        <InfoButton label="What it reads as">
          The AI says what your sentence reads as, word for word. It doesn’t say whether the Japanese is right.
        </InfoButton>
      </div>
      {state.status === 'idle' && (
        <p className="muted">
          <button className="link" onClick={() => void ask()}>
            ✦ Read it back in English
          </button>
        </p>
      )}
      {state.status === 'working' && <p className="muted">✦ Reading it…</p>}
      {state.status === 'done' && (
        <>
          <p title="✦ AI reading; may be off">
            <span className="ai-mark">✦ </span>“{state.text}”
          </p>
          <p className="muted">Is that what you meant?</p>
        </>
      )}
      {state.status === 'problem' && (
        <p className="muted">
          ✦ {state.problem === 'failed' ? 'No reading this time.' : PROBLEM_TEXT[state.problem]}{' '}
          <button className="link" onClick={() => void ask()}>
            Try again
          </button>
        </p>
      )}
    </section>
  );
}
