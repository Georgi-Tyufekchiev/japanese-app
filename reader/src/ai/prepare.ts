import type { SentenceBreakdown } from '@/services/db/breakdown';

import { contextAt, type LineContext } from './context';
import { AI_TRANSLATE_MESSAGE, translateFields, type AiAnswer, type AiProblem, type AiTranslateRequest } from './translate';

export type PrepareProgress = { done: number; total: number; failed: number };
export type PrepareResult = PrepareProgress & { problem: AiProblem | null; stopped: boolean };

/** One line to translate, with the context it is read in. */
export interface PrepareJob {
  line: SentenceBreakdown;
  context: LineContext | null;
}

/** What a script's lines are read with. `song`: a repeated line once, as where it is first sung. */
export interface About {
  title: string | null;
  song?: boolean;
}

/**
 * The lines "Translate lines without English" makes English for: those with words to read and no English of their own.
 * With `about`, each is read with its neighbours, and a repeated line is done once for each different surrounding.
 */
export function jobsToPrepare(
  lines: readonly (SentenceBreakdown | null)[],
  english: readonly (string | null | undefined)[],
  about?: About,
): PrepareJob[] {
  const texts = lines.map((line) => line?.text);
  const seen = new Set<string>();
  const wanted: PrepareJob[] = [];
  lines.forEach((line, i) => {
    if (!line || line.pieces.length === 0 || english[i]) return;
    const context = about ? contextAt(texts, i, about.title, about.song) : null;
    const key = JSON.stringify([line.text, context]);
    if (seen.has(key)) return;
    seen.add(key);
    wanted.push({ line, context });
  });
  return wanted;
}

export const linesToPrepare = (lines: readonly (SentenceBreakdown | null)[], english: readonly (string | null | undefined)[]): SentenceBreakdown[] =>
  jobsToPrepare(lines, english).map((job) => job.line);

/**
 * Translate lines without English (breakdown.md 5 Q6, "When translations are made"), run on the learner's click only:
 * every line's English, one after another (the model does one at a time anyway), each kept by the background script so
 * the cards show it afterwards. A line that gets no usable English is skipped; a problem with Ollama itself (off, not
 * running, refused, no model) ends it; so does a Stop (`cancelled`, from `shouldStop` or the background). Whichever way it
 * ends, the background script frees the model (`ollama.ts`): nothing is left to do here.
 */
export async function prepareLines(
  lines: readonly (SentenceBreakdown | PrepareJob)[],
  ask: (message: AiTranslateRequest) => Promise<AiAnswer | null>,
  onProgress: (progress: PrepareProgress) => void,
  shouldStop: () => boolean,
): Promise<PrepareResult> {
  const progress: PrepareProgress = { done: 0, total: lines.length, failed: 0 };
  onProgress({ ...progress });
  for (const item of lines) {
    const { line, context } = 'line' in item ? item : { line: item, context: null };
    if (shouldStop()) return { ...progress, problem: null, stopped: true };
    let answer: AiAnswer | null;
    try {
      answer = await ask({ type: AI_TRANSLATE_MESSAGE, ...translateFields(line, context) });
    } catch {
      return { ...progress, problem: 'interrupted', stopped: false };
    }
    if (!answer || (!answer.ok && answer.problem === 'cancelled')) return { ...progress, problem: null, stopped: true };
    if (!answer.ok && answer.problem !== 'failed') return { ...progress, problem: answer.problem, stopped: false };
    if (answer.ok) progress.done += 1;
    else progress.failed += 1;
    onProgress({ ...progress });
  }
  return { ...progress, problem: null, stopped: false };
}
