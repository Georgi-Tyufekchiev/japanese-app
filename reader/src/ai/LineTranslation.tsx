import type { SentenceBreakdown } from '@/services/db/breakdown';

import type { LineContext } from './context';
import { CARD_PROBLEM_TEXT } from './translate';
import { useAiTranslation } from './useAiTranslation';

/**
 * Where a line card's translation goes, for a line with no English of its own (breakdown.md 5 Q6): the AI's, marked ✦,
 * when it was made before; otherwise a quiet **Translate** button. The model is asked only when it is clicked, and freed
 * when the answer is in (`ollama.ts`). Nothing at all when the AI is off in Settings.
 */
export function LineTranslation({ line, context }: { line: SentenceBreakdown; context?: LineContext | null }) {
  const ai = useAiTranslation(line, context);
  if (ai.status === 'hidden') return null;
  if (ai.status === 'done')
    return (
      <p className="line-card-english" title="✦ AI translation; may be wrong">
        <span className="line-card-ai-mark">✦</span> “{ai.translation}”
      </p>
    );
  return (
    <p className="line-card-ai">
      {ai.status === 'working' ? (
        <>
          ✦ Translating on this PC…{' '}
          <button className="button small quiet" onClick={ai.stop}>
            Stop
          </button>
        </>
      ) : (
        <>
          {ai.status === 'problem' && CARD_PROBLEM_TEXT[ai.problem] && <>✦ {CARD_PROBLEM_TEXT[ai.problem]} </>}
          <button
            className="button small quiet"
            lang="en"
            title="Translate this line with the AI on this PC"
            onClick={ai.ask}
          >
            {ai.status === 'problem' ? '✦ Try again' : '✦ Translate'}
          </button>
        </>
      )}
    </p>
  );
}
