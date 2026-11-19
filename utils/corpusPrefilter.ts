/**
 * A cheap necessary condition for a long list of texts to look for (a pattern like "number + counter" lists dozens):
 * a few characters such that every text contains at least one of them. A sentence with none of these characters can't
 * contain any of the texts, so the corpus search tests them first and only runs the long list on what is left. The
 * answer is the same as without it; only rows that could not match are skipped sooner.
 */

/** How common a character is in sentences, roughly: the script decides. Rare characters make a better filter. */
function commonness(char: string): number {
  if (/[ぁ-ゟ]/.test(char)) return 10; // hiragana: particles and endings, in most sentences
  if (/[0-9０-９]/.test(char)) return 1;
  return 2; // kanji, katakana, the rest
}

/**
 * Characters such that each of `texts` contains at least one: chosen greedily, the one covering the most texts for its
 * commonness first. Empty when `texts` is empty; null when one of them is empty (it is in every sentence, so nothing
 * can be filtered out). Deterministic (ties go to the earliest character).
 */
export function coveringChars(texts: readonly string[]): string[] | null {
  const left = new Set(texts.map((_, i) => i));
  const chars = texts.map((text) => [...new Set(Array.from(text))]);
  const chosen: string[] = [];
  while (left.size > 0) {
    const gain = new Map<string, number>();
    for (const i of left) for (const char of chars[i]) gain.set(char, (gain.get(char) ?? 0) + 1);
    let best = '';
    let bestScore = -1;
    for (const [char, count] of gain) {
      const score = count / commonness(char);
      if (score > bestScore) {
        best = char;
        bestScore = score;
      }
    }
    if (best === '') return null;
    chosen.push(best);
    for (const i of [...left]) if (chars[i].includes(best)) left.delete(i);
  }
  return chosen;
}
