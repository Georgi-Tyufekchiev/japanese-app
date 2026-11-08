import type { ExampleSet } from '@/components/ReferenceItem';
import { getPatternExamples, getPatternInSavedLines, getProbeExamples, getProbeInSavedLines } from '@/services/db';
import { getPattern } from '@/utils/grammarPatterns';
import type { TextProbe } from '@/utils/referenceProbe';

/** Loaders for a reference page item (utils/questions.ts, utils/connectors.ts): corpus sentences, then the saved lines. */
export const forProbe = (probe: TextProbe) => async (): Promise<ExampleSet> => {
  const [corpus, saved] = await Promise.all([getProbeExamples(probe, 3), getProbeInSavedLines(probe, 2)]);
  return { corpus, saved };
};

export const forPattern = (patternId: string) => async (): Promise<ExampleSet> => {
  const pattern = getPattern(patternId);
  if (!pattern) return { corpus: [], saved: [] };
  const [corpus, saved] = await Promise.all([getPatternExamples(pattern, 3), getPatternInSavedLines(pattern, 2)]);
  return { corpus, saved };
};
