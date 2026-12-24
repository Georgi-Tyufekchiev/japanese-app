import type { Word } from '@/types/kanji';
import type { ReadingGroup } from '@/utils/readingGroups';

/** A reading group's key: its place in "In words" and the hero's link to it. */
export function groupKey(group: ReadingGroup): string {
  return `${group.type}:${group.reading ?? ''}`;
}

/** The longest pair of glosses shown together under a word; past it only the first, whole. */
const PAIR_MAX = 48;

/**
 * The one definition under a word on the kanji page: the first sense's first gloss, with its second while the two stay
 * short. Never cut; the other senses are on the word's own page.
 */
export function wordDefinition(word: Pick<Word, 'senses' | 'meaning'>): string {
  const [first, second] = word.senses[0]?.glosses ?? [word.meaning];
  if (first === undefined) return word.meaning;
  const both = second === undefined ? first : `${first}; ${second}`;
  return both.length <= PAIR_MAX ? both : first;
}
