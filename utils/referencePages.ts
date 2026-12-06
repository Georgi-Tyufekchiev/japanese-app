import { CONNECTOR_PATTERN_IDS } from '@/utils/connectors';
import { GIVING_PATTERN_IDS } from '@/utils/giving';
import { NUMBER_USE_PATTERN_IDS } from '@/utils/numberUsage';
import { PARTICLE_PATTERN_IDS } from '@/utils/particles';
import { QUESTION_PATTERN_IDS } from '@/utils/questions';
import { ENDING_PATTERN_IDS } from '@/utils/sentenceEndings';
import { VERB_FORM_PATTERN_IDS } from '@/utils/verbForms';

/**
 * The reference pages of the Lessons tab (its Reference block): where each lives, what it is for, and the patterns it
 * covers, so a pattern's sheet can point to the page.
 */
export interface ReferencePage {
  key: 'particles' | 'questions' | 'connectors' | 'giving' | 'endings' | 'verbs' | 'kosoado' | 'numbers';
  title: string;
  blurb: string;
  /** A few examples for the page's tile, in the style of the Words tab's (これ・それ・あれ). */
  examples: string;
  route: '/lessons/particles' | '/lessons/questions' | '/lessons/connectors' | '/lessons/giving' | '/lessons/endings' | '/lessons/verbs' | '/lessons/kosoado' | '/lessons/numbers';
  patternIds: readonly string[];
}

export const REFERENCE_PAGES: readonly ReferencePage[] = [
  {
    key: 'particles',
    title: 'Particles',
    blurb: 'The particles by job, and は・が, に・で, へ・に side by side',
    examples: 'は・が・を・に・で',
    route: '/lessons/particles',
    patternIds: PARTICLE_PATTERN_IDS,
  },
  {
    key: 'questions',
    title: 'Making questions',
    blurb: 'Question words, the ways to ask, か・も・でも, and answering',
    examples: '何・どこ・〜か',
    route: '/lessons/questions',
    patternIds: QUESTION_PATTERN_IDS,
  },
  {
    key: 'connectors',
    title: 'Connectors',
    blurb: 'Sentence starters like それで and ところで, and the endings that join clauses',
    examples: 'それで・ところで・〜から',
    route: '/lessons/connectors',
    patternIds: CONNECTOR_PATTERN_IDS,
  },
  {
    key: 'giving',
    title: 'Giving & receiving',
    blurb: 'Who gives to whom, the polite verbs, and doing a favour',
    examples: 'あげる・くれる・もらう',
    route: '/lessons/giving',
    patternIds: GIVING_PATTERN_IDS,
  },
  {
    key: 'endings',
    title: 'Sentence endings',
    blurb: 'ね, よ and かな, and guessing and hearsay',
    examples: 'ね・よ・でしょう・らしい',
    route: '/lessons/endings',
    patternIds: ENDING_PATTERN_IDS,
  },
  {
    key: 'verbs',
    title: 'Verb forms',
    blurb: 'The three groups, the main forms, and your own verbs',
    examples: '書く・食べる・する・来る',
    route: '/lessons/verbs',
    patternIds: VERB_FORM_PATTERN_IDS,
  },
  {
    key: 'kosoado',
    title: 'こそあど',
    blurb: 'これ・それ・あれ, ここ・そこ・あそこ and the pronouns',
    examples: 'これ・それ・あれ',
    route: '/lessons/kosoado',
    patternIds: ['kore-sore', 'koko-soko'],
  },
  {
    key: 'numbers',
    title: 'Counters & numbers',
    blurb: 'Counting things, times, dates and prices',
    examples: '3本・4時・8日・800円',
    route: '/lessons/numbers',
    patternIds: NUMBER_USE_PATTERN_IDS,
  },
];

/** The reference page that covers a grammar pattern, if any. */
export const referencePageFor = (patternId: string): ReferencePage | undefined =>
  REFERENCE_PAGES.find((page) => page.patternIds.includes(patternId));
