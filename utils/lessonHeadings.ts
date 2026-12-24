/**
 * Short English headings for the workbook's lessons (docs/phone-ui-overhaul.md 3): display labels only, never the
 * book's own titles, taken from the approved design study. A later lesson has none until its grammar has been read
 * against the sources, and shows its number alone.
 */
const HEADINGS: readonly string[] = [
  'Introductions',
  'This & that',
  'Places',
  'Telling time',
  'Going places',
  'Daily life',
  'Giving & receiving',
  'Descriptions',
  'Likes & reasons',
  'Where things are',
  'Counting & time',
  'Comparisons',
];

/** The heading of a lesson ("Counting & time"), or null where it has none yet. */
export const lessonHeading = (lesson: number): string | null => HEADINGS[lesson - 1] ?? null;

/** The volume a lesson is in: 1-25 and 26-50. */
export const lessonBook = (lesson: number): string => `Minna no Nihongo ${lesson <= 25 ? 'I' : 'II'}`;
