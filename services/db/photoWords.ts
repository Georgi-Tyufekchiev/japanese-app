import type { Word, WordRow } from '@/types/kanji';
import {
  hasJapanese,
  isContentWord,
  isKanaSentence,
  matchPhotoCells,
  notePhrase,
  photoLookupForms,
  pickExample,
  readPhotoLines,
  sentenceBounds,
  tableOrder,
  translationAfter,
  type ExampleLine,
  type PhotoPiece,
} from '@/utils/photoWords';
import type { Piece } from '@/utils/sentence';

import { breakDownTexts } from './breakdown';
import { getDatabase } from './connection';
import { addMyWordsIn } from './myWords';
import { addWordsToListIn, createCustomListIn, toWord } from './queries';
import { saveLineIn } from './savedLines';
import { runInTransactionAsync } from './transaction';

/**
 * Words from a photo (a screenshot of a lesson's word table): the words found in its recognised lines, with an
 * example line for each, and adding the chosen ones to My words or a list. The line handling is utils/photoWords.ts.
 */

export interface PhotoExample {
  text: string;
  /** Its translation after it on the photo (text ending like a sentence), or ''; never a table word's gloss. */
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
  /** How many lines had no Japanese (translations, titles, headers in any script): skipped. */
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
 * (any word, less common and kana-only ones too), or by their dictionary form when they are conjugated
 * (おしえます [教えます] -> 教える); a reading next to a cell or before its bracketed spelling picks its entry, and
 * a usage note (かけます（電話を～）) helps. The longer lines are broken down (utils/sentence.ts), keeping their
 * content words, except, when the photo has table words, the kana-only sentences' (a beginners' course's examples,
 * whose breakdown is a guess). Each word gets as its example the line that holds it, in its own row of the table
 * when several do (`pickExample`).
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

  // A usage note with 〜 (電話を～) is broken down with the cell in it: the entry it finds for the cell wins.
  const noted = pieces.flatMap((piece, i) => {
    const phrase = piece.kind === 'cell' ? notePhrase(piece) : null;
    return phrase ? [{ i, phrase }] : [];
  });
  const notes = await breakDownTexts(noted.map((n) => n.phrase));
  const hints = new Map(
    noted.map((n, at) => [n.i, new Set(contentWords(notes[at].pieces).map((w) => entryOf(w.word.id)))] as const),
  );
  const { matches, readings } = matchPhotoCells(pieces, (form) => byForm.get(form) ?? [], hints);
  const cellWord = new Map(matches.map((m) => [m.piece, m.word]));

  // Sentences, and cells no word matches as a whole (日本語を話す), go through the breakdown.
  const toBreak = pieces.flatMap((piece, i) =>
    piece.kind === 'sentence' || (piece.kind === 'cell' && cellWord.has(i) && cellWord.get(i) === null) ? [i] : [],
  );
  const broken = await breakDownTexts(toBreak.map((i) => (pieces[i] as Extract<PhotoPiece, { text: string }>).text));
  const breakdownOf = new Map(toBreak.map((i, at) => [i, broken[at].pieces]));

  const examples: ExampleLine[] = pieces.flatMap((piece, i) => {
    if (piece.kind !== 'sentence') return [];
    const brokenDown = breakdownOf.get(i) ?? [];
    return [
      {
        piece: i,
        text: piece.text,
        line: piece.line,
        entries: new Set(contentWords(brokenDown).map((w) => entryOf(w.word.id))),
        bounds: sentenceBounds(piece.text, piece.breaks ?? [], brokenDown),
        translation: translationAfter(pieces, i),
      },
    ];
  });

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

  // With table words on the photo, the words of its kana-only sentences are left out: those are the examples of a
  // beginners' table, and without kanji their breakdown is a guess (かみ: 紙, 神 or 髪?).
  const hasTable = matches.some((m) => m.word !== null && !furigana.has(m.piece));
  const found = new Map<number, PhotoWord & { cell: number | null; reading: string | null }>();
  const tableEntries = new Set<number>();
  const usedLines = new Set<number>();
  const add = (word: Word, text: string, line: number, from: PhotoWord['from'], cell: number | null, reading: string | null) => {
    usedLines.add(line);
    const known = found.get(word.id);
    if (known) {
      // Found as a word cell after it was seen in a sentence: it is one of the table's words.
      if (from === 'cell' && known.from === 'line') Object.assign(known, { from, text, line, cell, reading });
      return;
    }
    found.set(word.id, { word, text, line, from, example: null, cell, reading });
  };
  pieces.forEach((piece, i) => {
    if (piece.kind === 'english') return;
    if (readings.has(i) || furigana.has(i)) {
      usedLines.add(piece.line);
      return;
    }
    const word = piece.kind === 'cell' ? cellWord.get(i) : undefined;
    if (word && piece.kind === 'cell') {
      tableEntries.add(entryOf(word.id));
      add(word, piece.text, piece.line, 'cell', i, piece.reading);
      return;
    }
    if (piece.kind === 'sentence' && hasTable && isKanaSentence(piece.text)) return;
    for (const w of contentWords(breakdownOf.get(i) ?? [])) {
      add(w.word, w.text, piece.line, piece.kind === 'cell' ? 'cell' : 'line', piece.kind === 'cell' ? i : null, null);
    }
  });

  // A sentence's word that is a table word in another spelling (あげる in a sentence, 上げる on the table) is the
  // table's.
  const all = [...found.values()].filter((w) => w.from === 'cell' || !tableEntries.has(entryOf(w.word.id)));
  const tableCells = all.flatMap((w) => (w.from === 'cell' && w.cell !== null ? [w.cell] : []));
  const order = tableOrder(tableCells, examples);
  const rowOf = new Map([...tableCells].sort((a, b) => a - b).map((cell, row) => [cell, row]));
  const words: PhotoWord[] = all.map(({ cell, reading, ...photoWord }) => {
    const target = { word: photoWord.word, text: photoWord.text, reading, line: photoWord.line, row: rowOf.get(cell ?? -1) ?? 0 };
    const example = pickExample(target, examples, photoWord.from === 'cell' ? order : 'rows');
    if (example) {
      usedLines.add(example.line);
      return { ...photoWord, example: { text: example.text, translation: example.translation } };
    }
    return photoWord;
  });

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
      if (destination.kind === 'newList') listId = await createCustomListIn(txn, destination.name);
      else {
        const list = await txn.getFirstAsync<{ id: number }>('SELECT id FROM custom_lists WHERE id = ?', destination.listId);
        if (!list) throw new Error('This list no longer exists.');
        listId = list.id;
      }
      added = await addWordsToListIn(txn, listId, wordIds, now);
    }
    let examples = 0;
    for (const { wordId, example } of items) {
      if (!example) continue;
      await saveLineIn(
        txn,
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
