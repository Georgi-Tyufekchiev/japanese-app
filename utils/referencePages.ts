import { CONNECTOR_PATTERN_IDS } from '@/utils/connectors';
import { QUESTION_PATTERN_IDS } from '@/utils/questions';

/**
 * The reference pages of Words → Grammar (its Reference block): where each lives, what it is for, and the patterns it
 * covers, so a pattern's sheet can point to the page.
 */
export interface ReferencePage {
  key: 'questions' | 'connectors' | 'kosoado' | 'numbers';
  title: string;
  blurb: string;
  /** A few examples for the page's tile, in the style of the Words tab's (これ・それ・あれ). */
  examples: string;
  route: '/words/questions' | '/words/connectors' | '/words/kosoado' | '/words/numbers';
  patternIds: readonly string[];
}

export const REFERENCE_PAGES: readonly ReferencePage[] = [
  {
    key: 'questions',
    title: 'Making questions',
    blurb: 'Question words, the ways to ask, and a statement turned into a question',
    examples: '何・どこ・〜か',
    route: '/words/questions',
    patternIds: QUESTION_PATTERN_IDS,
  },
  {
    key: 'connectors',
    title: 'Connectors',
    blurb: 'Sentence starters like それで and ところで, and the endings that join clauses',
    examples: 'それで・ところで・〜から',
    route: '/words/connectors',
    patternIds: CONNECTOR_PATTERN_IDS,
  },
  {
    key: 'kosoado',
    title: 'こそあど',
    blurb: 'これ・それ・あれ, ここ・そこ・あそこ and the pronouns',
    examples: 'これ・それ・あれ',
    route: '/words/kosoado',
    patternIds: ['kore-sore', 'koko-soko'],
  },
  {
    key: 'numbers',
    title: 'Counters & numbers',
    blurb: 'Counting things, times, dates and prices',
    examples: '3本・4時・8日・800円',
    route: '/words/numbers',
    patternIds: [],
  },
];

/** The reference page that covers a grammar pattern, if any. */
export const referencePageFor = (patternId: string): ReferencePage | undefined =>
  REFERENCE_PAGES.find((page) => page.patternIds.includes(patternId));
