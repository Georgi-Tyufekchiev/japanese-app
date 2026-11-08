import { CONNECTOR_PATTERN_IDS } from '@/utils/connectors';
import { QUESTION_PATTERN_IDS } from '@/utils/questions';

/**
 * The reference pages at the head of Words → Grammar (reminders in the style of こそあど): where each lives, what it is
 * for, and the patterns it covers, so a pattern's sheet can point to the page.
 */
export interface ReferencePage {
  key: 'questions' | 'connectors';
  title: string;
  blurb: string;
  route: '/words/questions' | '/words/connectors';
  patternIds: readonly string[];
}

export const REFERENCE_PAGES: readonly ReferencePage[] = [
  {
    key: 'questions',
    title: 'Making questions',
    blurb: 'Question words, the ways to ask, and a statement turned into a question',
    route: '/words/questions',
    patternIds: QUESTION_PATTERN_IDS,
  },
  {
    key: 'connectors',
    title: 'Connectors',
    blurb: 'Sentence starters like それで and ところで, and the endings that join clauses',
    route: '/words/connectors',
    patternIds: CONNECTOR_PATTERN_IDS,
  },
];

/** The reference page that covers a grammar pattern, if any. */
export const referencePageFor = (patternId: string): ReferencePage | undefined =>
  REFERENCE_PAGES.find((page) => page.patternIds.includes(patternId));
