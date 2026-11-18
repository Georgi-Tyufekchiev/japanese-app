import type { SentenceBreakdown } from '@/services/db/breakdown';

import { AI_TRANSLATE_MESSAGE, translationPrompt, type AiAnswer, type AiProblem } from './translate';

export type PrepareProgress = { done: number; total: number; failed: number };
export type PrepareResult = PrepareProgress & { problem: AiProblem | null; stopped: boolean };

/** The lines "Translate lines without English" makes English for: those with words to read and no English of their own. */
export function linesToPrepare(lines: readonly (SentenceBreakdown | null)[], english: readonly (string | null | undefined)[]): SentenceBreakdown[] {
  const seen = new Set<string>();
  const wanted: SentenceBreakdown[] = [];
  lines.forEach((line, i) => {
    if (!line || line.pieces.length === 0 || english[i] || seen.has(line.text)) return;
    seen.add(line.text);
    wanted.push(line);
  });
  return wanted;
}

/**
 * Translate lines without English (breakdown.md 5 Q6, "When translations are made"), run on the learner's click only:
 * every line's English, one after another (the model does one at a time anyway), each kept by the background script so
 * the cards show it afterwards. A line that gets no usable English is skipped; a problem with Ollama itself (off, not
 * running, refused, no model) ends it; so does a Stop (`cancelled`, from `shouldStop` or the background). Whichever way it
 * ends, the background script frees the model (`ollama.ts`): nothing is left to do here.
 */
export async function prepareLines(
  lines: readonly SentenceBreakdown[],
  ask: (message: { type: typeof AI_TRANSLATE_MESSAGE; text: string; prompt: string }) => Promise<AiAnswer | null>,
  onProgress: (progress: PrepareProgress) => void,
  shouldStop: () => boolean,
): Promise<PrepareResult> {
  const progress: PrepareProgress = { done: 0, total: lines.length, failed: 0 };
  onProgress({ ...progress });
  for (const line of lines) {
    if (shouldStop()) return { ...progress, problem: null, stopped: true };
    let answer: AiAnswer | null;
    try {
      answer = await ask({ type: AI_TRANSLATE_MESSAGE, text: line.text, prompt: translationPrompt(line) });
    } catch {
      return { ...progress, problem: 'failed', stopped: false };
    }
    if (!answer || (!answer.ok && answer.problem === 'cancelled')) return { ...progress, problem: null, stopped: true };
    if (!answer.ok && answer.problem !== 'failed') return { ...progress, problem: answer.problem, stopped: false };
    if (answer.ok) progress.done += 1;
    else progress.failed += 1;
    onProgress({ ...progress });
  }
  return { ...progress, problem: null, stopped: false };
}
