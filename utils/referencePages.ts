import { CONNECTOR_PATTERN_IDS, STARTERS } from '@/utils/connectors';
import { GIVING_PATTERN_IDS } from '@/utils/giving';
import { NUMBER_USE_PATTERN_IDS } from '@/utils/numberUsage';
import { PARTICLE_PATTERN_IDS } from '@/utils/particles';
import { QUESTION_PATTERN_IDS, QUESTION_WORDS } from '@/utils/questions';
import { findProbe } from '@/utils/referenceProbe';
import type { Piece } from '@/utils/sentence';
import { ENDING_PATTERN_IDS } from '@/utils/sentenceEndings';
import { VERB_FORM_PATTERN_IDS } from '@/utils/verbForms';

/**
 * The reference pages of the Lessons tab (the Topics of its Reference page): where each lives, what it is for, and the patterns it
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

/** A reference page's item that a piece of a broken-down sentence is: a question word or a sentence starter. */
export interface ReferenceLink {
  page: ReferencePage;
  /** The item's own head: 何, それで. */
  head: string;
}

const PAGE_BY_KEY = (key: ReferencePage['key']): ReferencePage => REFERENCE_PAGES.find((page) => page.key === key)!;

/**
 * Which pieces of a sentence are a question word (Making questions) or a sentence starter that opens it (Connectors),
 * by the pages' own probes, keyed by the piece's `start`. A starter the breakdown split (それ + で) links on each piece.
 */
export function referenceLinksByPiece(sentence: { text: string; pieces: readonly Piece[] }): Map<number, ReferenceLink> {
  const links = new Map<number, ReferenceLink>();
  const add = (page: ReferencePage, head: string, probe: Parameters<typeof findProbe>[1]) => {
    for (const index of findProbe(sentence, probe)) {
      const start = sentence.pieces[index].start;
      if (!links.has(start)) links.set(start, { page, head });
    }
  };
  const questions = PAGE_BY_KEY('questions');
  for (const word of QUESTION_WORDS) add(questions, word.text, word.probe);
  const connectors = PAGE_BY_KEY('connectors');
  for (const starter of STARTERS) add(connectors, starter.text, starter.probe);
  return links;
}
