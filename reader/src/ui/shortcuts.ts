/**
 * Every keyboard shortcut of Onigi Reader, as data: Study's Keys panel (?), the overlay's Keys card on a video page and
 * docs/pc-reader.md 7.5 all show this list. Few keys is the rule: each means one thing everywhere, and everything else is
 * a click or a Ctrl+K action (study/actions.ts). A key added in code is added here too.
 */

/** One shortcut: its key combinations (alternatives), each a list of keys pressed together, and what it does. */
export interface Shortcut {
  keys: string[][];
  action: string;
}

export interface ShortcutGroup {
  title: string;
  /** Where the keys work, when that isn't obvious from the title. */
  where?: string;
  items: Shortcut[];
}

const k = (...combos: string[]): string[][] => combos.map((combo) => combo.split('+'));

export const STUDY_SHORTCUTS: readonly ShortcutGroup[] = [
  {
    title: 'Everywhere in Study',
    items: [
      { keys: k('Ctrl+K'), action: 'Search and actions' },
      { keys: k('?'), action: 'This list' },
      { keys: k('Esc'), action: 'Close, or end the round' },
      { keys: k('↑', '↓', '←', '→'), action: 'Previous / next item' },
      { keys: k('Enter'), action: 'In a text field: run or check it' },
    ],
  },
  {
    title: 'In a round',
    items: [
      { keys: k('Space'), action: 'Show, then next' },
      { keys: k('1', '2', '3', '4'), action: 'Answer or rate (of two: 1 and 3)' },
      { keys: k('U'), action: 'Undo the last rating' },
      { keys: k('P'), action: 'Hear it again' },
    ],
  },
];

export const VIDEO_SHORTCUTS: ShortcutGroup = {
  title: 'On a video or song',
  items: [
    { keys: k('A', 'S', 'D'), action: 'Previous, same, next line' },
    { keys: k('E'), action: 'English' },
    { keys: k('B'), action: 'The line’s card (again or Esc: close)' },
    { keys: k('X'), action: 'Save the word open, else the line' },
    { keys: k('Space', '←', '→', 'F'), action: 'Local video: play, seek, full screen' },
  ],
};
