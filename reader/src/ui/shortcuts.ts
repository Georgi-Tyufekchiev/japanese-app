/**
 * Every keyboard shortcut of Onigi Reader, as data: Study's Keys panel (?), the overlay's Keys card on a video page and
 * docs/pc-reader.md 7.5 all show this list. A key added in code is added here too.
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
    title: 'Anywhere in Study',
    items: [
      { keys: k('Ctrl+K'), action: 'Search everything: sections, kanji, words, lists; Japanese text opens its breakdown' },
      { keys: k('Alt+1', 'Alt+0'), action: 'Go to a section (Alt+1 Today … Alt+0 Settings, in the rail’s order)' },
      { keys: k('?'), action: 'This list of keys' },
      { keys: k('Esc'), action: 'Close a pane, a menu or this list' },
    ],
  },
  {
    title: 'Review page',
    items: [
      { keys: k('W'), action: 'Writing: today’s, or practice once done' },
      { keys: k('F'), action: 'Flashcards: today’s, or practice once done' },
      { keys: k('M'), action: 'My words: today’s, or practice once done' },
      { keys: k('X'), action: 'Mixed review' },
      { keys: k('V'), action: 'A list’s words' },
      { keys: k('T'), action: 'Tricky kanji' },
      { keys: k('K'), action: 'Compounds' },
      { keys: k('R', 'L', 'C', 'N'), action: 'Reading, Listening, Cloze, Numbers' },
    ],
  },
  {
    title: 'Flashcards',
    items: [
      { keys: k('Space', 'Enter'), action: 'Show the answer (on a new card: Got it)' },
      { keys: k('1', '2', '3', '4'), action: 'Again, Hard, Good, Easy (practice: 1 missed, 2–4 knew it)' },
      { keys: k('U'), action: 'Undo the last rating' },
      { keys: k('P'), action: 'Hear it again' },
      { keys: k('F'), action: 'Furigana hint on the front' },
      { keys: k('Esc'), action: 'End the round' },
    ],
  },
  {
    title: 'Writing',
    where: 'Writing reviews, Compounds, the kanji’s practice board',
    items: [
      { keys: k('Space', 'Enter'), action: 'Reveal, then the next kanji' },
      { keys: k('1', '3'), action: 'Fail, Pass (Compounds: Missed, Right)' },
      { keys: k('U'), action: 'Undo the last grade (writing reviews)' },
      { keys: k('O'), action: 'Outline on / off (counts as a hint)' },
      { keys: k('R'), action: 'Play the stroke order (counts as a hint)' },
      { keys: k('G'), action: 'Grid on / off' },
      { keys: k('Backspace', 'Ctrl+Z'), action: 'Undo a stroke' },
      { keys: k('Delete'), action: 'Clear the canvas' },
      { keys: k('H'), action: 'Compounds on Normal: the hidden kanji’s clue' },
      { keys: k('P'), action: 'Hear the readings again' },
      { keys: k('Esc'), action: 'End the round' },
    ],
  },
  {
    title: 'Drills',
    where: 'Reading, Listening, Cloze, Numbers; a list’s words',
    items: [
      { keys: k('1', '2', '3', '4'), action: 'Choose an answer' },
      { keys: k('Space', 'Enter'), action: 'Next question (a list’s words: show the answer)' },
      { keys: k('1', '3'), action: 'A list’s words: Again, Got it' },
      { keys: k('F'), action: 'A list’s words: furigana on / off' },
      { keys: k('P'), action: 'Hear it again' },
      { keys: k('Esc'), action: 'End the round' },
    ],
  },
  {
    title: 'Words',
    items: [
      { keys: k('/'), action: 'Search' },
      { keys: k('↑', '↓'), action: 'Previous / next word (Shift: extend the selection)' },
      { keys: k('Ctrl+Click', 'Shift+Click'), action: 'Select several words' },
      { keys: k('Ctrl+A'), action: 'Select every word shown' },
      { keys: k('K'), action: 'Mark the selected words known / not known' },
      { keys: k('Ctrl+Enter'), action: 'Save the word’s note' },
      { keys: k('Esc'), action: 'Close the word, then clear the selection' },
    ],
  },
  {
    title: 'Kanji, Grammar, Breakdown',
    items: [
      { keys: k('/'), action: 'Kanji: search' },
      { keys: k('←', '→'), action: 'Kanji: previous / next kanji · Breakdown: previous / next word' },
      { keys: k('Ctrl+Enter'), action: 'Kanji: save the note' },
      { keys: k('↑', '↓'), action: 'Grammar: previous / next pattern' },
      { keys: k('Enter'), action: 'Breakdown: break the sentence down (Shift+Enter: a new line)' },
    ],
  },
  {
    title: 'Garden',
    items: [
      { keys: k('W'), action: 'Water: start today’s reviews' },
      { keys: k('C'), action: 'Pick up the watering can; click plants, then Enter writes them' },
      { keys: k('L'), action: 'Switch between the garden picture and the List view' },
      { keys: k('M'), action: 'Sound on or off: the fountain, rain, crickets, a chime (off until you turn it on)' },
      { keys: k('B'), action: 'The stamp book: a postcard for each station reached' },
      { keys: k('T'), action: 'The gifts Tama brought home (click one to see where it lives)' },
      { keys: k('F'), action: 'A postcard at full width (again: back to the garden)' },
      { keys: k('G'), action: 'The gate; R: the road, at the station Tama is at; Home: the veranda' },
      { keys: k('1', '…', '9'), action: 'Jump to a part of the garden' },
      { keys: k('+', '-'), action: 'Zoom in or out' },
      { keys: k('['), action: 'Previous bed (N5 → N4 …, All first)' },
      { keys: k(']'), action: 'Next bed' },
      { keys: k('Enter'), action: 'Open the selected plant in Kanji' },
      { keys: k('Esc'), action: 'Close the selected plant' },
      { keys: k('S'), action: 'The shop (土産屋): open or close it' },
    ],
  },
  {
    title: 'The shop',
    where: 'Study, in the garden’s side pane',
    items: [
      { keys: k('←', '→'), action: 'Switch tab' },
      { keys: k('↑', '↓'), action: 'Move between items' },
      { keys: k('P'), action: 'Preview the item (nothing is spent)' },
      { keys: k('Enter'), action: 'Buy the item, then confirm' },
      { keys: k('Esc'), action: 'End a preview, then close the shop' },
    ],
  },
];

export const VIDEO_SHORTCUTS: ShortcutGroup = {
  title: 'On a video',
  where: 'YouTube and Netflix, while Onigi Reader shows a Japanese line',
  items: [
    { keys: k('A', 'S', 'D'), action: 'Previous line, same line again, next line' },
    { keys: k('H'), action: 'Shadowing: the line three times, a pause to say it along before each (again: stop)' },
    { keys: k('[', ']'), action: 'A subtitle file’s timing 0.1 s earlier / later (Shift: 1 s); the file is dropped on the video or chosen in the 鬼 menu' },
    { keys: k('Space', '←', '→', '↑', '↓', 'M', 'F', 'N', 'P'), action: 'On the Local video page only: play / pause, 5 s back / forward (Shift: 30 s), volume, mute, full screen, next / previous episode' },
    { keys: k('Q'), action: 'Pause at the end of each line' },
    { keys: k('R'), action: 'Furigana: new words, all, off' },
    { keys: k('W'), action: 'Hide the line until the mouse is over it' },
    { keys: k('G'), action: 'The transcript beside the video (also in the 鬼 menu)' },
    { keys: k('E'), action: 'The English line under the Japanese (the video’s own English subtitles)' },
    { keys: k('B'), action: 'How the line is built: its sentence card in the transcript or lyrics (again: close). Every line’s ⓘ does the same, on Netflix, YouTube and Apple Music' },
    { keys: k('X'), action: 'Save the line on its own (also ＋ at the end of the line): in KanjiApp’s Saved lines, with its grammar' },
    { keys: k('Click'), action: 'A word’s card (pauses the video)' },
    { keys: k('Shift+hover'), action: 'On any other web page (turn it on in the toolbar popup): the sentence under the pointer, broken down, and the word’s card; the card’s keys below work there too' },
    { keys: k('1', '3'), action: 'In a word’s card: not known, known' },
    { keys: k('V'), action: 'In a word’s card: save it as last time for this channel (the first time: choose where)' },
    { keys: k('Shift+V'), action: 'In a word’s card: choose where to save it (My words, lists)' },
    { keys: k('Esc'), action: 'Close the card and play on' },
    { keys: k('Alt+O'), action: 'Onigi Reader off / on (also Off in the badge)' },
  ],
};
