import type { ExampleSet } from '@/components/ReferenceItem';
import { getPatternExamples, getPatternInSavedLines, getProbeExamples, getProbeInSavedLines } from '@/services/db';
import { getPattern } from '@/utils/grammarPatterns';
import type { TextProbe } from '@/utils/referenceProbe';

/** Loaders for a reference page item (utils/questions.ts, utils/connectors.ts): corpus sentences, then the saved lines. */
export const forProbe = (probe: TextProbe) => async (): Promise<ExampleSet> => {
  const [corpus, saved] = await Promise.all([getProbeExamples(probe, 3), getProbeInSavedLines(probe, 2)]);
  return { corpus, saved };
};

/** `search`: only sentences containing one of these spellings (one verb of a pattern that finds several, utils/giving.ts). */
export const forPattern = (patternId: string, search?: string[]) => async (): Promise<ExampleSet> => {
  const found = getPattern(patternId);
  if (!found) return { corpus: [], saved: [] };
  const pattern = search ? { ...found, search, searchRoles: undefined } : found;
  const [corpus, saved] = await Promise.all([getPatternExamples(pattern, 3), getPatternInSavedLines(pattern, 2)]);
  return { corpus, saved };
};
