import { useEffect, useState } from 'react';
import { browser } from 'wxt/browser';

import { AI_READS_MESSAGE } from '../ai/tasks';
import { PROBLEM_TEXT, type AiProblem } from '../ai/translate';
import { useAiEnabled } from '../ai/useAiEnabled';

type State = { status: 'idle' } | { status: 'working' } | { status: 'done'; text: string } | { status: 'problem'; problem: AiProblem };

/**
 * "What does this read as?" (pc-reader.md 6.9, R8d): the AI says in English what the sentence literally reads as, as
 * written, so the learner can compare it with what they meant. It does not say right or wrong, correct anything or
 * explain; an answer that does is dropped (`readReading`). Never logged, never a review.
 */
export function ReadsAs({ text }: { text: string }) {
  const enabled = useAiEnabled();
  const [state, setState] = useState<State>({ status: 'idle' });
  // Another sentence: the old reading is not about it.
  useEffect(() => setState({ status: 'idle' }), [text]);
  if (!enabled) return null;

  const ask = async () => {
    setState({ status: 'working' });
    try {
      const answer = (await browser.runtime.sendMessage({ type: AI_READS_MESSAGE, text })) as { ok: true; value: string } | { ok: false; problem: AiProblem } | null;
      if (!answer) setState({ status: 'idle' });
      else if (answer.ok) setState({ status: 'done', text: answer.value });
      else setState({ status: 'problem', problem: answer.problem });
    } catch {
      setState({ status: 'problem', problem: 'failed' });
    }
  };

  return (
    <section className="card reads-as">
      <h2 className="section-title">What it reads as</h2>
      {state.status === 'idle' && (
        <p className="muted">
          Write a sentence of your own and see what it says, word for word, as written.{' '}
          <button className="link" onClick={() => void ask()}>
            ✦ Read it back in English
          </button>
        </p>
      )}
      {state.status === 'working' && <p className="muted">✦ Reading it…</p>}
      {state.status === 'done' && (
        <>
          <p title="By the AI on this PC; it may be off">
            <span className="ai-mark">✦ </span>“{state.text}”
          </p>
          <p className="muted">Is that what you meant? This doesn’t say whether the Japanese is right, only what it says as written.</p>
        </>
      )}
      {state.status === 'problem' && (
        <p className="muted">
          ✦ {state.problem === 'failed' ? 'No plain reading came out this time.' : PROBLEM_TEXT[state.problem]}{' '}
          <button className="link" onClick={() => void ask()}>
            Try again
          </button>
        </p>
      )}
    </section>
  );
}
