/**
 * Every keyboard shortcut of Onigi Reader, as data: Study's Keys panel (?), the overlay's Keys card on a video page and
 * docs/pc-reader.md 7.5 all show this list. A key added in code is added here too. Few keys is the rule (docs/pc-redesign.md
 * P8): what is done once a day, like starting a round, is a click or a Ctrl+K action (study/actions.ts), not a key.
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

/** Key combos written as 'Ctrl+K'; a lone '+' is the key itself ('+', 'Ctrl++'), not a separator. */
const splitCombo = (combo: string): string[] =>
  combo === '+' ? ['+'] : combo.endsWith('++') ? [...combo.slice(0, -2).split('+'), '+'] : combo.split('+');
const k = (...combos: string[]): string[][] => combos.map(splitCombo);

export const STUDY_SHORTCUTS: readonly ShortcutGroup[] = [
  {
    title: 'Anywhere in Study',
    items: [
      { keys: k('Ctrl+K'), action: 'Search, or run an action' },
      { keys: k('?'), action: 'All keys' },
      { keys: k('Esc'), action: 'Close a pane, menu or this list' },
    ],
  },
  {
    title: 'Flashcards',
    items: [
      { keys: k('Space', 'Enter'), action: 'Show the answer (new card: Got it)' },
      { keys: k('1', '2', '3', '4'), action: 'Forgot, Slow, Fine, Instant (practice, or already rated today: 1 forgot, 2–4 fine)' },
      { keys: k('U'), action: 'Undo the last rating' },
      { keys: k('P'), action: 'Hear it again' },
      { keys: k('F'), action: 'Furigana hint' },
      { keys: k('Esc'), action: 'End the round' },
    ],
  },
  {
    title: 'Writing',
    where: 'Writing reviews, Compounds, a kanji’s practice board',
    items: [
      { keys: k('Space', 'Enter'), action: 'Reveal, then next kanji' },
      { keys: k('1', '3'), action: 'Fail, Pass (Compounds: Forgot, Fine)' },
      { keys: k('U'), action: 'Undo the last grade' },
      { keys: k('O'), action: 'Outline on / off (a hint)' },
      { keys: k('R'), action: 'Play the strokes (a hint)' },
      { keys: k('G'), action: 'Grid on / off' },
      { keys: k('Backspace', 'Ctrl+Z'), action: 'Undo a stroke' },
      { keys: k('Delete'), action: 'Clear the canvas' },
      { keys: k('H'), action: 'Compounds on Normal: the clue' },
      { keys: k('P'), action: 'Hear the readings' },
      { keys: k('Esc'), action: 'End the round' },
    ],
  },
  {
    title: 'Drills',
    where: 'Readings, Listening, Fill the gap; a list’s words',
    items: [
      { keys: k('1', '2', '3', '4'), action: 'Choose an answer' },
      { keys: k('Space', 'Enter'), action: 'Next question (list words: show the answer)' },
      { keys: k('1', '3'), action: 'List words: Forgot, Fine' },
      { keys: k('F'), action: 'List words: furigana on / off' },
      { keys: k('P'), action: 'Hear it again' },
      { keys: k('Esc'), action: 'End the round' },
    ],
  },
  {
    title: 'Listen',
    where: 'Counters & numbers, Listen',
    items: [
      { keys: k('Enter'), action: 'Check, then next' },
      { keys: k('R'), action: 'Play again' },
      { keys: k('S'), action: 'Play slower' },
      { keys: k('Esc'), action: 'Close' },
    ],
  },
  {
    title: 'Words',
    items: [
      { keys: k('/'), action: 'Search' },
      { keys: k('↑', '↓'), action: 'Previous / next word (Shift: extend selection)' },
      { keys: k('Ctrl+Click', 'Shift+Click'), action: 'Select several' },
      { keys: k('Ctrl+A'), action: 'Select all shown' },
      { keys: k('K'), action: 'Mark known / not known' },
      { keys: k('Ctrl+Enter'), action: 'Save the note' },
      { keys: k('Esc'), action: 'Close the word, then clear selection' },
    ],
  },
  {
    title: 'Kanji, Grammar, Breakdown',
    items: [
      { keys: k('/'), action: 'Kanji: search' },
      { keys: k('←', '→'), action: 'Kanji, Breakdown: previous / next' },
      { keys: k('Ctrl+Enter'), action: 'Kanji: save the note' },
      { keys: k('↑', '↓'), action: 'Grammar: previous / next pattern' },
      { keys: k('Enter'), action: 'Breakdown: run it (Shift+Enter: new line)' },
    ],
  },
  {
    title: 'Journey',
    items: [
      { keys: k('←', '→'), action: 'Next / previous station' },
      { keys: k('Home', 'End'), action: 'First station / where Tama is' },
      { keys: k('Enter'), action: 'Open the station’s postcard' },
      { keys: k('R'), action: 'Back to Tama, panes closed' },
      { keys: k('B'), action: 'The stamp book' },
      { keys: k('T'), action: 'The souvenirs' },
      { keys: k('F'), action: 'Postcard at full width (again: back)' },
      { keys: k('+', '-'), action: 'Zoom the map (0: whole road)' },
      { keys: k('M'), action: 'Sound on / off (off by default)' },
      { keys: k('Esc'), action: 'Close the postcard, then the pane' },
    ],
  },
];

export const VIDEO_SHORTCUTS: ShortcutGroup = {
  title: 'On a video',
  where: 'YouTube and Netflix, with a Japanese line showing',
  items: [
    { keys: k('A', 'S', 'D'), action: 'Previous, same, next line' },
    { keys: k('H'), action: 'Shadowing: three times, a pause before each (again: stop)' },
    { keys: k('[', ']'), action: 'Subtitle timing 0.1 s earlier / later (Shift: 1 s)' },
    { keys: k('Space', '←', '→', '↑', '↓', 'M', 'F', 'N', 'P'), action: 'Local video only: play, seek (Shift: 30 s), volume, mute, full screen, episodes' },
    { keys: k('Q'), action: 'Pause at the end of each line' },
    { keys: k('R'), action: 'Furigana: new words, all, off' },
    { keys: k('W'), action: 'Hide the line until hovered' },
    { keys: k('G'), action: 'The transcript beside the video' },
    { keys: k('E'), action: 'The video’s English under the Japanese' },
    { keys: k('B'), action: 'The line’s sentence card (again or Esc: close)' },
    { keys: k('X'), action: 'Save the line (also ＋)' },
    { keys: k('Click'), action: 'A word’s card (pauses)' },
    { keys: k('Shift+hover'), action: 'Other pages (on in Settings): the sentence broken down, and the word’s card' },
    { keys: k('1', '3'), action: 'Word card: not known, known' },
    { keys: k('V'), action: 'Word card: save as last time for this channel' },
    { keys: k('Shift+V'), action: 'Word card: choose where to save' },
    { keys: k('Esc'), action: 'Close the card and play on' },
    { keys: k('Alt+Shift+U'), action: 'Any page: underline unknown words (again: remove)' },
    { keys: k('Alt+O'), action: 'Onigi Reader off / on' },
  ],
};
