import type { ThemeChoice } from '../ui/theme';
import { RAIL } from './sections';

/**
 * What Ctrl+K can do besides finding things (docs/pc-redesign.md P8, docs/pc-reader.md 7.5): start a round, open the
 * pages that open in a tab, set the theme, show the keys. These are the actions the letter keys of Today and Practice
 * and the rail's Alt + number reached; they are data, so the palette's search, its tests and the Keys panel agree.
 */
export type RoundId = 'writing' | 'main' | 'mine' | 'mix' | 'production' | 'list' | 'tricky' | 'compounds' | 'reading' | 'listening' | 'cloze';

export type ActionTarget =
  | { kind: 'round'; round: RoundId }
  | { kind: 'page'; href: string }
  | { kind: 'theme'; choice: ThemeChoice }
  | { kind: 'keys' };

export interface PaletteAction {
  id: string;
  /** What the row says: a verb first. */
  label: string;
  /** One quiet line after it. */
  detail: string;
  /** What the round is called when it has nothing to start ("Nothing to start in Flashcards right now"). */
  what: string;
  /** Other words that find it, besides the words of its label. */
  words: readonly string[];
  target: ActionTarget;
}

const round = (id: RoundId, label: string, what: string, detail: string, words: readonly string[]): PaletteAction => ({
  id: `round:${id}`,
  label,
  what,
  detail,
  // "start" finds every round, whether its label says Start or Practise.
  words: ['start', ...words],
  target: { kind: 'round', round: id },
});

/** The rounds, in the order Today and Practice list them. */
const ROUNDS: readonly PaletteAction[] = [
  round('main', 'Start flashcards', 'Flashcards', 'Today’s, or practice once none are left', ['cards', 'review', 'kanji', 'deck']),
  round('mine', 'Start My words', 'My words', 'Today’s, or practice once none are left', ['cards', 'review', 'deck']),
  round('writing', 'Start writing', 'Writing', 'With the pen: today’s, or practice once none are left', ['kanji', 'pen', 'review']),
  round('mix', 'Start mixed review', 'Mixed review', 'Kanji and words from your lists together', ['cards', 'practice']),
  round('production', 'Practise English → Japanese', 'English → Japanese', 'Cards you answer by producing the word', ['production', 'produce', 'cards']),
  round('list', 'Practise a list’s words', 'A list’s words', 'The list chosen on Practice', ['vocabulary', 'review']),
  round('tricky', 'Practise tricky kanji', 'Tricky kanji', 'A writing round of the kanji that keep slipping', ['writing', 'trouble']),
  round('compounds', 'Start Compounds', 'Compounds', 'Write words kanji by kanji', ['drill', 'writing', 'practise']),
  round('reading', 'Start Readings', 'Readings', 'Choose how a word is read', ['drill', 'practise']),
  round('listening', 'Start Listening', 'Listening', 'Hear a word, choose it', ['drill', 'practise']),
  round('cloze', 'Start Fill the gap', 'Fill the gap', 'A kanji is hidden: choose the one that fits', ['drill', 'cloze', 'practise']),
];

/** The rail's pages that open in a tab (Local video, Text reader), one place with the rail. */
const PAGES: readonly PaletteAction[] = RAIL.flatMap((group) => group.items).flatMap((item) =>
  item.kind === 'page'
    ? [
        {
          id: `page:${item.id}`,
          label: `Open ${item.label}`,
          what: item.label,
          detail: item.id === 'player' ? 'Watch a video file from this computer' : 'Paste Japanese text or open a .txt file',
          words: item.id === 'player' ? ['player', 'watch', 'file', 'subtitles'] : ['read', 'paste', 'txt', 'article'],
          target: { kind: 'page', href: item.href } as const,
        },
      ]
    : [],
);

const THEMES: readonly PaletteAction[] = (
  [
    ['dark', 'Dark theme', 'Easy on the eyes in the evening'],
    ['light', 'Light theme', 'Paper colours'],
    ['system', 'Theme as Windows is set', 'Follow the system’s light or dark'],
  ] as const
).map(([choice, label, detail]) => ({
  id: `theme:${choice}`,
  label,
  what: label,
  detail,
  words: ['theme', 'colour', 'color', 'mode', ...(choice === 'system' ? ['auto', 'system'] : [])],
  target: { kind: 'theme', choice },
}));

const KEYS: PaletteAction = {
  id: 'keys',
  label: 'Show keyboard shortcuts',
  what: 'Keys',
  detail: 'Every key, in Study and on a video',
  words: ['keys', 'help'],
  target: { kind: 'keys' },
};

export const PALETTE_ACTIONS: readonly PaletteAction[] = [...ROUNDS, ...PAGES, ...THEMES, KEYS];

const wordsOf = (action: PaletteAction): string[] => [...action.label.toLowerCase().split(/[^\p{L}\p{N}]+/u), ...action.words];

/**
 * The actions a query names: every word typed starts a word of the label or one of its other words ("fla" finds Start
 * flashcards, "dark" the dark theme, "start" every round). Nothing typed lists them all. Only English: Japanese finds
 * kanji and words, never an action.
 */
export function findActions(query: string, options: { inRound?: boolean } = {}): PaletteAction[] {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  // While a round runs, starting another one from the palette would leave a request waiting behind it.
  const pool = options.inRound ? PALETTE_ACTIONS.filter((a) => a.target.kind !== 'round') : PALETTE_ACTIONS;
  if (tokens.length === 0) return [...pool];
  return pool.filter((action) => {
    const words = wordsOf(action);
    return tokens.every((token) => words.some((word) => word.startsWith(token)));
  });
}
