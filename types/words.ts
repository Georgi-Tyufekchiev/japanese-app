import type { JlptFilter } from '@/types/kanji';

/** How a verb or adjective conjugates, as the learner sees it (from words.conjugation). */
export type WordGroup = 'u-verb' | 'ru-verb' | 'irregular' | 'suru-verb' | 'suru-noun' | 'i-adjective' | 'na-adjective';

/** 'all' is every verb, adjective and adverb, except nouns that take する, which are many and mostly nouns. */
export type WordGroupFilter = 'all' | 'verb' | 'adjective' | 'adverb' | WordGroup;
export type WordKanjiFilter = 'all' | 'started';

export interface WordFilters {
  group: WordGroupFilter;
  jlpt: JlptFilter;
  /** 'started': only words whose kanji the learner has all started writing (kana-only words included). */
  kanji: WordKanjiFilter;
  /** A custom list id, or 'all'. */
  list: number | 'all';
}

export const NO_WORD_FILTERS: WordFilters = { group: 'all', jlpt: 'all', kanji: 'all', list: 'all' };
