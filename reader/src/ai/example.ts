import { AI_EXAMPLE_MESSAGE, checkExample, MAX_TRIES, type CheckPiece, type Example, type ExampleRequest } from './tasks';
import type { AiProblem } from './translate';

export interface ExampleWord {
  id: number;
  word: string;
  reading: string;
  meaning: string;
}

export type ExampleResult<D> =
  | { ok: true; example: Example; detail: D; tries: number }
  | { ok: false; problem: AiProblem | 'none-passed' };

type Ask = (request: ExampleRequest) => Promise<{ ok: true; value: Example } | { ok: false; problem: AiProblem } | null>;
type Analyse<D> = (japanese: string) => Promise<{ pieces: CheckPiece[]; detail: D }>;

/**
 * An example sentence for a word that the code accepts (pc-reader.md 6.9, R8b): the model writes, the breakdown must
 * cover it, it must hold the word, and at most one other word may be new to the learner. A refused sentence is named
 * to the model on the next try (up to `MAX_TRIES`); if none passes there is no example, never a doubtful one.
 */
export async function findExample<D>(word: ExampleWord, ask: Ask, analyse: Analyse<D>): Promise<ExampleResult<D>> {
  const avoid: string[] = [];
  for (let attempt = 0; attempt < MAX_TRIES; attempt += 1) {
    const answer = await ask({ type: AI_EXAMPLE_MESSAGE, word: word.word, reading: word.reading, meaning: word.meaning, attempt, avoid: [...avoid] });
    if (!answer) return { ok: false, problem: 'failed' };
    if (!answer.ok) {
      // A try that gave nothing usable is skipped; Ollama itself being off or missing ends it.
      if (answer.problem === 'failed') continue;
      return { ok: false, problem: answer.problem };
    }
    const { pieces, detail } = await analyse(answer.value.japanese);
    if (checkExample(pieces, word.id).ok) return { ok: true, example: answer.value, detail, tries: attempt + 1 };
    avoid.push(answer.value.japanese);
  }
  return { ok: false, problem: 'none-passed' };
}
