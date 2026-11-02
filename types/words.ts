import type { JlptFilter } from '@/types/kanji';

/** How a verb or adjective conjugates, as the learner sees it (from words.conjugation). */
export type WordGroup = 'u-verb' | 'ru-verb' | 'irregular' | 'suru-verb' | 'suru-noun' | 'i-adjective' | 'na-adjective';

/** 'all' is every verb, adjective and adverb, except nouns that take する, which are many and mostly nouns. */
export type WordGroupFilter = 'all' | 'verb' | 'adjective' | 'adverb' | WordGroup;
export type WordKanjiFilter = 'all' | 'started';
/**
 * Known-word tracking: known, or still new / learning ('not-known'); 'met' is learning or known, or in a list (the
 * words in the learner's study), and 'new' / 'learning' are the single states (Onigi Reader's Words table).
 */
export type WordKnownFilter = 'all' | 'known' | 'not-known' | 'met' | 'learning' | 'new';

export interface WordFilters {
  group: WordGroupFilter;
  jlpt: JlptFilter;
  /** 'started': only words whose kanji the learner has all started writing (kana-only words included). */
  kanji: WordKanjiFilter;
  /** A custom list id, 'mine' for My words (a list of any kind of word, too), or 'all'. */
  list: number | 'mine' | 'all';
  known: WordKnownFilter;
}

export const NO_WORD_FILTERS: WordFilters = { group: 'all', jlpt: 'all', kanji: 'all', list: 'all', known: 'all' };
