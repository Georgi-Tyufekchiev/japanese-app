import type { JlptFilter } from '@/types/kanji';

/** How a verb or adjective conjugates, as the learner sees it (from words.conjugation). */
export type WordGroup = 'u-verb' | 'ru-verb' | 'irregular' | 'suru-verb' | 'suru-noun' | 'i-adjective' | 'na-adjective' | 'no-adjective';

/**
 * 'all' is every verb, adjective and adverb when browsing (Onigi Reader), every word when searching;
 * 'noun' is words whose first sense is a noun (the phone's Kind filter offers all, verb, adjective, noun, adverb).
 */
export type WordGroupFilter = 'all' | 'verb' | 'adjective' | 'adverb' | 'noun' | WordGroup;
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

/** The phone's Kind filter has five choices; any finer group (an old filter) maps to the nearest one. */
export type WordKind = 'all' | 'verb' | 'adjective' | 'noun' | 'adverb';

export function wordKindOf(group: WordGroupFilter): WordKind {
  switch (group) {
    case 'verb':
    case 'u-verb':
    case 'ru-verb':
    case 'irregular':
    case 'suru-verb':
      return 'verb';
    case 'adjective':
    case 'i-adjective':
    case 'na-adjective':
    case 'no-adjective':
      return 'adjective';
    case 'noun':
    case 'suru-noun':
      return 'noun';
    case 'adverb':
      return 'adverb';
    default:
      return 'all';
  }
}

export const NO_WORD_FILTERS: WordFilters = { group: 'all', jlpt: 'all', kanji: 'all', list: 'all', known: 'all' };
