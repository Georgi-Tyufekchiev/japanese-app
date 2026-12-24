import type { WordRow } from '@/types/kanji';
import { surfaceFurigana, type Piece, type WordMatch } from '@/utils/sentence';
import { saysCanBe, settleContext } from '@/utils/songContext';
import { halfWidth, kanjiNumeral } from '@/utils/songNumbers';
import { settleReadings, taking } from '@/utils/songReadings';

import { getDatabase } from './connection';
import { toWord } from './queries';
import { withWholeWords } from './setPhrases';

/**
 * What the dictionary has to say about the words of a song line before the line's rules (docs/songs.md 11.10).
 * Days and minutes: 2日, １０分 are cut into a number and a counter, or come with a few of their entries only. Each
 * becomes one word piece with every entry of its spelling in kanji, so that `utils/songNumbers.ts` can choose.
 * Headwords: 段々 is an entry's own word, and only another spelling of ギザギザ.
 */

interface Found {
  at: number;
  size: number;
  text: string;
  /** The spelling in kanji the dictionary is asked about: 二日, 十分. */
  form: string;
}

const spelled = (number: string, counter: string): string => {
  const n = /^\d{1,2}$/.test(number) ? Number(number) : 0;
  return n > 0 ? kanjiNumeral(n) + counter : number + counter;
};

function found(pieces: readonly Piece[]): Found[] {
  const out: Found[] = [];
  for (let at = 0; at < pieces.length; at++) {
    const [piece, next] = [pieces[at], pieces[at + 1]];
    // 1 + 日, 六 + 分, 1 + 日中 (一日中)
    if (piece.kind !== 'punctuation' && piece.kind !== 'grammar' && /^(?:[0-9０-９]{1,2}|[一二三四五六七八九十]{1,3})$/.test(piece.text) && next?.kind === 'word' && /^(?:日|分|日中)$/.test(next.text) && piece.start + piece.text.length === next.start) {
      const number = halfWidth(piece.text);
      if (next.text === '日中' && number !== '1' && number !== '一') continue;
      out.push({ at, size: 2, text: piece.text + next.text, form: spelled(number, next.text) });
      continue;
    }
    // 十分です is one piece too
    const whole = piece.kind === 'word' ? /^([0-9０-９]{1,2}|[一二三四五六七八九十]{1,3})([日分])(?:です|でした|だ)?$/.exec(piece.text) : null;
    if (whole) out.push({ at, size: 1, text: piece.text, form: spelled(halfWidth(whole[1]), whole[2]) });
  }
  return out;
}

/** The lines with their days and minutes as the dictionary has them; one query for all. */
export async function withNumberWords(lines: readonly (readonly Piece[])[]): Promise<Piece[][]> {
  const wanted = lines.map(found);
  const forms = [...new Set(wanted.flat().map((f) => f.form))];
  if (forms.length === 0) return lines.map((pieces) => [...pieces]);
  const list = JSON.stringify(forms);
  const rows = await getDatabase().getAllAsync<WordRow & { form: string }>(
    `SELECT *, word AS form FROM words WHERE word IN (SELECT value FROM json_each(?))
     UNION SELECT w.*, f.form AS form FROM word_forms f JOIN words w ON w.id = f.word_id WHERE f.form IN (SELECT value FROM json_each(?))
     ORDER BY usage DESC, id`,
    list,
    list,
  );
  return lines.map((pieces, n) => {
    const out: Piece[] = [...pieces];
    for (const { at, size, text, form } of [...wanted[n]].reverse()) {
      const entries = rows.filter((row) => row.form === form).map(toWord);
      const piece = out[at];
      const held: WordMatch[] = size === 1 && piece.kind === 'word' ? [piece.match, ...piece.alternatives] : [];
      const steps = held[0]?.steps ?? [];
      const more = entries.filter((word) => !held.some((m) => m.word.id === word.id)).map((word) => ({ word, steps }));
      const [match, ...alternatives] = [...held, ...more];
      if (!match) continue;
      if (size === 1 && piece.kind === 'word') out[at] = { ...piece, alternatives };
      else out.splice(at, size, { kind: 'word', text, start: piece.start, match, furigana: surfaceFurigana(match.word, text), alternatives });
    }
    return out;
  });
}

/** The other words written as the piece is and read otherwise, when it may be one of them that the text names. */
function namesakes(piece: Piece): WordMatch[] {
  if (piece.kind !== 'word' || piece.match.steps.length > 0 || !/\p{Script=Han}/u.test(piece.text)) return [];
  const { word, reading } = piece.match.word;
  // only where the pick is a word usually in kana (…99): 身体 からだ and 香 かおり stay what they are
  if (word !== piece.text || piece.match.word.id % 100 !== 99) return [];
  return piece.alternatives.filter((m) => m.steps.length === 0 && m.word.word === word && m.word.reading !== reading);
}

/** A word whose own headword the text is, instead of one that only may be spelled so. */
export async function withHeadwords(lines: readonly (readonly Piece[])[]): Promise<Piece[][]> {
  const ids = lines.flat().flatMap((p) => (p.kind === 'word' && namesakes(p).length > 0 ? [p.match.word.id, ...namesakes(p).map((m) => m.word.id)] : []));
  if (ids.length === 0) return lines.map((pieces) => [...pieces]);
  const rows = await getDatabase().getAllAsync<{ id: number; word: string }>('SELECT id, word FROM words WHERE id IN (SELECT value FROM json_each(?))', JSON.stringify(ids));
  const headwords = new Map(rows.map((row) => [row.id, row.word]));
  return lines.map((pieces) =>
    pieces.map((piece) => {
      if (piece.kind !== 'word' || headwords.get(piece.match.word.id) === piece.text) return piece;
      return taking(
        piece,
        namesakes(piece).find((m) => headwords.get(m.word.id) === piece.text),
      );
    }),
  );
}

const IRU = 157798099;

/** いる among the words of a kana いれる: the dictionary's forms of it have no potential, so the breakdown does not. */
export async function withCanBe(lines: readonly (readonly Piece[])[]): Promise<Piece[][]> {
  const lacks = (p: Piece): boolean => saysCanBe(p) && p.kind === 'word' && ![p.match, ...p.alternatives].some((m) => m.word.id === IRU);
  if (!lines.some((pieces) => pieces.some(lacks))) return lines.map((pieces) => [...pieces]);
  const row = await getDatabase().getFirstAsync<WordRow>('SELECT * FROM words WHERE id = ?', IRU);
  return lines.map((pieces) =>
    pieces.map((p) => (row && p.kind === 'word' && lacks(p) ? { ...p, alternatives: [...p.alternatives, { word: toWord(row), steps: p.match.steps }] } : p)),
  );
}

/**
 * The pieces of broken-down lines as a song shows them, before set phrases: whole words, the dictionary's words for days
 * and headwords, then the reading and the word the line says. The one chain, also for the Tatoeba links.
 */
export async function correctedPieces(breakdowns: readonly { pieces: readonly Piece[] }[]): Promise<Piece[][]> {
  const whole = await withWholeWords(breakdowns.map((b) => b.pieces));
  return (await withCanBe(await withHeadwords(await withNumberWords(whole)))).map((pieces) => settleContext(settleReadings(pieces)));
}
