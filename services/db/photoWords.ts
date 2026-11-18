import type { Word, WordRow } from '@/types/kanji';
import {
  hasJapanese,
  isContentWord,
  matchPhotoCells,
  photoLookupForms,
  pickExample,
  readPhotoLines,
  translationAfter,
  type ExampleLine,
  type PhotoPiece,
} from '@/utils/photoWords';
import type { Piece } from '@/utils/sentence';

import { breakDownTexts } from './breakdown';
import { getDatabase } from './connection';
import { addMyWordsIn } from './myWords';
import { addWordsToListIn, createCustomList, toWord } from './queries';
import { saveLine } from './savedLines';
import { runInTransactionAsync } from './transaction';

/**
 * Words from a photo (a screenshot of a lesson's word table): the words found in its recognised lines, with an
 * example line for each, and adding the chosen ones to My words or a list. The line handling is utils/photoWords.ts.
 */

export interface PhotoExample {
  text: string;
  /** The English after it on the photo, or ''. */
  translation: string;
}

export interface PhotoWord {
  word: Word;
  /** As on the photo (食べる, or 食べます inside a sentence). */
  text: string;
  /** The recognised line it came from. */
  line: number;
  /** A word cell of the table, or a word found inside a longer line (an example sentence). */
  from: 'cell' | 'line';
  /** A longer line on the photo that holds the word, kept with it as a saved line if chosen. */
  example: PhotoExample | null;
}

export interface PhotoWords {
  /** In the order they are on the photo, each word once. */
  words: PhotoWord[];
  /** Japanese lines in which nothing was found, as recognised. */
  missed: string[];
  /** How many lines were English only (skipped). */
  englishLines: number;
}

interface FormRow extends WordRow {
  form: string;
}

const KANJI = /[\p{Script=Han}々〆]/u;
const entryOf = (id: number) => Math.floor(id / 100);

/** The words a broken-down text holds that are worth learning, with how they are written there. */
function contentWords(pieces: readonly Piece[]): { word: Word; text: string }[] {
  return pieces.flatMap((piece) =>
    piece.kind === 'word' && isContentWord(piece.match.word, piece.text) ? [{ word: piece.match.word, text: piece.text }] : [],
  );
}

/** Whether a kana cell is the furigana of a kanji word in the line after it (まいあさ above 毎朝パンを食べます). */
function isFuriganaOf(kana: string, pieces: readonly Piece[]): boolean {
  return pieces.some(
    (p) =>
      p.kind === 'word' &&
      KANJI.test(p.text) &&
      (p.match.word.reading === kana || p.furigana.some((segment) => segment.reading === kana)),
  );
}

/**
 * Finds the dictionary words in the lines read from a photo. Word cells are matched whole through `word_forms`
 * (any word, less common and kana-only ones too), a reading next to a cell picks its entry, and the longer lines
 * are broken down (utils/sentence.ts), keeping their content words. Each word gets the nearest longer line that
 * holds it as its example.
 */
export async function findPhotoWords(lines: readonly string[]): Promise<PhotoWords> {
  const pieces = readPhotoLines(lines);
  const rows = await getDatabase().getAllAsync<FormRow>(
    `SELECT f.form, w.* FROM word_forms f JOIN words w ON w.id = f.word_id
      WHERE f.form IN (SELECT value FROM json_each(?))`,
    JSON.stringify(photoLookupForms(pieces)),
  );
  const byForm = new Map<string, Word[]>();
  for (const row of rows) byForm.set(row.form, [...(byForm.get(row.form) ?? []), toWord(row)]);
  const { matches, readings } = matchPhotoCells(pieces, (form) => byForm.get(form) ?? []);
  const cellWord = new Map(matches.map((m) => [m.piece, m.word]));

  // Sentences, and cells no word matches as a whole (日本語を話す), go through the breakdown.
  const toBreak = pieces.flatMap((piece, i) =>
    piece.kind === 'sentence' || (piece.kind === 'cell' && cellWord.has(i) && cellWord.get(i) === null) ? [i] : [],
  );
  const broken = await breakDownTexts(toBreak.map((i) => (pieces[i] as Extract<PhotoPiece, { text: string }>).text));
  const breakdownOf = new Map(toBreak.map((i, at) => [i, broken[at].pieces]));

  const examples: ExampleLine[] = pieces.flatMap((piece, i) =>
    piece.kind === 'sentence'
      ? [
          {
            piece: i,
            text: piece.text,
            line: piece.line,
            entries: new Set(contentWords(breakdownOf.get(i) ?? []).map((w) => entryOf(w.word.id))),
            translation: translationAfter(pieces, i),
          },
        ]
      : [],
  );

  // Kana cells that are the furigana of the sentence below them: not words of their own.
  const furigana = new Set<number>();
  for (const match of matches) {
    const piece = pieces[match.piece];
    if (piece.kind !== 'cell' || KANJI.test(piece.text)) continue;
    const next = pieces.findIndex((p, i) => i > match.piece && !(p.kind === 'cell' && !KANJI.test(p.text)));
    const below = next >= 0 ? pieces[next] : null;
    if (below?.kind === 'sentence' && below.line > piece.line && isFuriganaOf(piece.text, breakdownOf.get(next) ?? [])) {
      furigana.add(match.piece);
    }
  }

  const found = new Map<number, PhotoWord>();
  const usedLines = new Set<number>();
  const add = (word: Word, text: string, line: number, from: PhotoWord['from']) => {
    usedLines.add(line);
    const known = found.get(word.id);
    if (known) {
      // Found as a word cell after it was seen in a sentence: it is one of the table's words.
      if (from === 'cell') known.from = 'cell';
      return;
    }
    found.set(word.id, { word, text, line, from, example: null });
  };
  pieces.forEach((piece, i) => {
    if (piece.kind === 'english') return;
    if (readings.has(i) || furigana.has(i)) {
      usedLines.add(piece.line);
      return;
    }
    const word = piece.kind === 'cell' ? cellWord.get(i) : undefined;
    if (word) add(word, piece.text, piece.line, 'cell');
    else for (const w of contentWords(breakdownOf.get(i) ?? [])) add(w.word, w.text, piece.line, piece.kind === 'cell' ? 'cell' : 'line');
  });

  const words = [...found.values()];
  for (const photoWord of words) {
    const example = pickExample(photoWord.word, photoWord.text, photoWord.line, examples);
    if (example) {
      photoWord.example = { text: example.text, translation: example.translation };
      usedLines.add(example.line);
    }
  }

  const japaneseLines = new Set(pieces.filter((p) => p.kind !== 'english').map((p) => p.line));
  const missed = [...japaneseLines]
    .filter((line) => !usedLines.has(line))
    .map((line) => lines[line].trim())
    .filter(hasJapanese);
  const englishLines = new Set(pieces.filter((p) => p.kind === 'english' && !japaneseLines.has(p.line)).map((p) => p.line)).size;
  return { words, missed, englishLines };
}

/** Where the words go: My words, a list, or a list made for them. */
export type PhotoDestination = { kind: 'mine' } | { kind: 'list'; listId: number } | { kind: 'newList'; name: string };

/** Which of these words are already in the destination (none for a new list). */
export async function photoWordsAlreadyIn(destination: PhotoDestination, wordIds: readonly number[]): Promise<Set<number>> {
  if (destination.kind === 'newList' || wordIds.length === 0) return new Set();
  const ids = JSON.stringify([...new Set(wordIds)]);
  const rows =
    destination.kind === 'mine'
      ? await getDatabase().getAllAsync<{ word_id: number }>(
          'SELECT word_id FROM my_words WHERE word_id IN (SELECT value FROM json_each(?))',
          ids,
        )
      : await getDatabase().getAllAsync<{ word_id: number }>(
          'SELECT word_id FROM word_list_items WHERE list_id = ? AND word_id IN (SELECT value FROM json_each(?))',
          destination.listId,
          ids,
        );
  return new Set(rows.map((r) => r.word_id));
}

/** The saved lines' source: text the learner brought in (the `text` kind), titled for where it came from. */
export const PHOTO_LINE_SOURCE = 'From a photo';

export interface PhotoAddResult {
  /** Words new to the destination. */
  added: number;
  /** Words that were there already. */
  already: number;
  /** The list they went into (null for My words). */
  listId: number | null;
  /** Example lines saved with their words. */
  examples: number;
}

/**
 * Adds the chosen words to the destination in the photo's order, all or nothing, with each word's example (when
 * given) kept as a saved line for it.
 */
export async function addPhotoWords(
  destination: PhotoDestination,
  items: readonly { wordId: number; example: PhotoExample | null }[],
  now: Date = new Date(),
): Promise<PhotoAddResult> {
  const wordIds = [...new Set(items.map((i) => i.wordId))];
  return runInTransactionAsync(getDatabase(), async (txn) => {
    let listId: number | null = null;
    let added: number;
    if (destination.kind === 'mine') {
      added = await addMyWordsIn(txn, wordIds, now);
    } else {
      if (destination.kind === 'newList') listId = await createCustomList(destination.name);
      else {
        const list = await txn.getFirstAsync<{ id: number }>('SELECT id FROM custom_lists WHERE id = ?', destination.listId);
        if (!list) throw new Error('This list no longer exists.');
        listId = list.id;
      }
      added = await addWordsToListIn(txn, listId, wordIds);
    }
    let examples = 0;
    for (const { wordId, example } of items) {
      if (!example) continue;
      await saveLine(
        {
          text: example.text,
          translation: example.translation,
          translationBy: null,
          card: null,
          wordId,
          sourceKind: 'text',
          sourceRef: PHOTO_LINE_SOURCE,
          sourceTitle: PHOTO_LINE_SOURCE,
          startMs: null,
          endMs: null,
        },
        now,
      );
      examples += 1;
    }
    return { added, already: wordIds.length - added, listId, examples };
  });
}
