import type { Word, WordRow } from '@/types/kanji';
import { deinflect, matchesConjugation } from '@/utils/deinflect';
import { katakanaToHiragana } from '@/utils/kana';
import { GRAMMAR_BY_TEXT } from '@/utils/grammar';
import { surfaceFurigana, type Piece } from '@/utils/sentence';
import { ruledWord } from '@/utils/songContext';

import { kanaMixedIn, spellingFurigana } from './breakdown';
import { getDatabase } from './connection';
import { toWord } from './queries';
import { recut } from './songCuts';

/**
 * Set phrases in a song line (docs/songs.md 11.10): 手に入れる "to obtain", 気がする, 夢を見る. The breakdown keeps their
 * words apart on purpose (each can be tapped and saved), but their meaning is not the sum of them, so the line's breakdown
 * says what the whole means. A phrase is a word, a particle and a verb or adjective that the dictionary has as one expression.
 */
export interface SetPhrase {
  /** The first of its three pieces. */
  first: number;
  word: Word;
  steps: string[];
}

export interface PhrasedLine {
  pieces: Piece[];
  phrases: SetPhrase[];
}

export const SET_PHRASE_PIECES = 3;
const PIECES = SET_PHRASE_PIECES;
const LINKS = new Set(['を', 'に', 'が', 'と', 'で', 'も', 'の']);

/** The places in `pieces` where a phrase could begin. */
function starts(pieces: readonly Piece[]): number[] {
  const found: number[] = [];
  for (let i = 0; i + PIECES <= pieces.length; i++) {
    const [noun, link, verb] = [pieces[i], pieces[i + 1], pieces[i + 2]];
    if (noun.kind === 'word' && link.kind === 'grammar' && LINKS.has(link.text) && verb.kind === 'word' && verb.match.word.conjugation) found.push(i);
  }
  return found;
}

/** 手に入れる read as 入(はい)れる, or 穴が空いた as 空(す)いた: the phrase's own reading says which word its verb is. */
function readAsIn(piece: Piece, phrase: Word): Piece {
  if (piece.kind !== 'word' || phrase.reading.endsWith(piece.match.word.reading)) return piece;
  const match = piece.alternatives.find((m) => phrase.reading.endsWith(m.word.reading) && phrase.word.endsWith(m.word.word));
  if (!match) return piece;
  return { ...piece, match, furigana: surfaceFurigana(match.word, piece.text), alternatives: [piece.match, ...piece.alternatives.filter((m) => m !== match)] };
}

const KANJI = /[\p{Script=Han}々]/u;
const kanaOf = (piece: Piece): string => (piece.kind === 'punctuation' ? piece.text : piece.furigana.map((f) => f.reading || f.text).join(''));

/** 重なり合う + たび cut as 重なり合うた + び. */
function everyTime(pieces: readonly Piece[], times: Word | undefined): Piece[] {
  return pieces.map((piece, i): Piece => {
    const after = pieces[i + 1];
    if (times && piece.kind === 'word' && /うた$/.test(piece.text) && after?.text === 'び') {
      const text = piece.text.slice(0, -1);
      return { ...piece, text, match: { word: piece.match.word, steps: piece.match.steps.slice(0, -1) }, furigana: surfaceFurigana(piece.match.word, text) };
    }
    const before = pieces[i - 1];
    if (times && piece.text === 'び' && before?.kind === 'word' && /うた$/.test(before.text))
      return { kind: 'word', text: 'たび', start: piece.start - 1, match: { word: times, steps: [] }, furigana: [{ text: 'たび', reading: '' }], alternatives: [] };
    return piece;
  });
}

/** Two pieces that may be one word: 踏み + 出そう, 振り + むく, 最大 + 級, 何度 + も. */
function mayBeOne(a: Piece, b: Piece | undefined): boolean {
  if (!b) return false;
  if (a.text === 'あ' && b.text === 'とは') return true;
  // み + つけたら
  if (a.text === 'み' && b.kind === 'word' && b.match.word.conjugation !== null) return true;
  // がん + ばれなくて
  if (a.kind === 'word' && a.text.length > 1 && !KANJI.test(a.text + b.text)) return b.kind === 'word' && b.match.word.conjugation !== null;
  if (a.kind !== 'word' || !KANJI.test(a.text)) return false;
  return b.kind === 'word' ? KANJI.test(b.text) || b.match.word.conjugation !== null : b.kind === 'grammar' && b.text === 'も' && /^[何幾]/.test(a.text);
}

/** おんなじ cut as おん + な + じ: kana words (not a particle first: も + おん + な is no もおんな) in a row with a single letter among them, long enough to be sure of. */
const inPieces = (run: readonly Piece[]): boolean =>
  run.length === 3 && run[0].kind === 'word' && run.every((p) => p.kind !== 'punctuation' && !KANJI.test(p.text)) && run.some((p) => p.kind === 'word' && p.text.length === 1) && run.reduce((n, p) => n + p.text.length, 0) >= 4;
/** The same cut as おんな + じ: a longer kana word with a stray letter after it. */
const withStray = (a: Piece, b: Piece | undefined): boolean =>
  a.kind === 'word' && a.text.length >= 3 && !KANJI.test(a.text) && a.match.steps.length === 0 && !!b && b.kind !== 'punctuation' && b.kind !== 'grammar' && /^[ぁ-ゖ]$/.test(b.text);
/** 出してください cut as だ + してください: する never follows だ. */
const doneAfterIs = (a: Piece, b: Piece | undefined): boolean => a.kind === 'grammar' && a.text === 'だ' && b?.kind === 'word' && b.match.word.reading === 'する' && b.text.startsWith('し');
/** どうやって asks how it is done, not what is done (どう + やって). */
const howDone = (a: Piece, b: Piece | undefined): boolean => a.text + b?.text === HOW;
const HOW = 'どうやって';
/** コワ + い: katakana the breakdown does not know, with the い of an adjective. */
const katakanaI = (a: Piece, b: Piece | undefined): boolean => a.kind === 'unknown' && /^[ァ-ヶー]{2,}$/.test(a.text) && b?.text === 'い';
/** How a word's letters may be read: 振り is ぶり or ふり. */
const readingsOf = (piece: Piece): string[] =>
  piece.kind === 'word' && piece.match.steps.length === 0 ? [...new Set([kanaOf(piece), ...piece.alternatives.filter((m) => m.steps.length === 0 && m.word.word === piece.text).map((m) => m.word.reading)])] : [kanaOf(piece)];

/** 必要ない cut as 必要な + い. */
const isNoneCut = (a: Piece, b: Piece | undefined): boolean => a.kind === 'word' && b?.text === 'い' && a.text.endsWith('な') && a.match.steps.at(-1)?.startsWith('な:') === true;
const NONE = '無い';

/** 雨のあとは comes out cut as あ + とは. */
const AFTER = '後';
/** Kana alone are made one word only when that word is this common. */
const COMMON = 20;
const NOT = GRAMMAR_BY_TEXT.get('じゃない');
const BECAUSE = GRAMMAR_BY_TEXT.get('から');
/** …じゃないから cut as じゃないか + ら. */
function notBecause(pieces: readonly Piece[]): Piece[] {
  return pieces.flatMap((piece, i): Piece[] => {
    if (!NOT || !BECAUSE) return [piece];
    if (piece.text === 'じゃないか' && pieces[i + 1]?.text === 'ら') return [{ kind: 'grammar', text: NOT.text, start: piece.start, grammar: NOT, furigana: [{ text: NOT.text, reading: '' }] }];
    if (piece.text === 'ら' && pieces[i - 1]?.text === 'じゃないか') return [{ kind: 'grammar', text: BECAUSE.text, start: piece.start - 1, grammar: BECAUSE, furigana: [{ text: BECAUSE.text, reading: '' }] }];
    return [piece];
  });
}

/** 振りむく for 振り向く: the same letters first, the rest in kana, and the word is read as the two pieces are. */
function spelledSo(pair: { text: string; kana: readonly { term: string }[] }, term: string, word: Word): boolean {
  const kanji = /^[\p{Script=Han}々]+[ぁ-ん]+/u.exec(pair.text)?.[0];
  if (!kanji || word.conjugation === null) return false;
  let same = 0;
  while (same < term.length && term[same] === word.word[same]) same++;
  return same > 0 && KANJI.test(term.slice(0, same)) && !KANJI.test(term.slice(same)) && word.reading.endsWith(term.slice(same)) && pair.kana.some((k) => k.term === word.reading);
}

/** The lines with the words the breakdown cut in two made whole again, when the dictionary has them. */
export async function withWholeWords(lines: readonly (readonly Piece[])[]): Promise<Piece[][]> {
  const again = await recut(lines);
  const every = again.some((pieces) => pieces.some((p) => p.text === 'び'))
    ? (await getDatabase().getAllAsync<WordRow>("SELECT * FROM words WHERE word = '度' AND reading = 'たび'")).map(toWord)[0]
    : undefined;
  const cut = again.map((pieces) => everyTime(notBecause(pieces), every));
  const pairs = cut.map((pieces) =>
    pieces.flatMap((a, at) => {
      const run = pieces.slice(at, at + 3);
      const b = pieces[at + 1];
      if (inPieces(run) || withStray(a, b) || doneAfterIs(a, b) || howDone(a, b)) {
        const parts = inPieces(run) ? run : run.slice(0, 2);
        const text = parts.map((p) => p.text).join('');
        return [{ at, size: parts.length, text, spelled: deinflect(text), kana: doneAfterIs(a, b) ? deinflect(text) : [{ term: text }], allKana: true }];
      }
      if (katakanaI(a, b)) {
        const text = a.text + b.text;
        const kana = deinflect(katakanaToHiragana(text));
        return [{ at, size: 2, text, spelled: kana, kana, allKana: false }];
      }
      if (!isNoneCut(a, b) && !mayBeOne(a, b)) return [];
      return [{ at, size: 2, text: a.text + b.text, spelled: deinflect(a.text + b.text), kana: readingsOf(a).flatMap((r) => deinflect(r + b.text)), allKana: false }];
    }),
  );
  const all = pairs.flat();
  if (all.length === 0) return cut;
  const terms = JSON.stringify([AFTER, NONE, ...new Set(all.flatMap((p) => p.spelled.map((r) => r.term)))]);
  const readings = JSON.stringify([...new Set(all.flatMap((p) => (KANJI.test(p.text.slice(-3)) ? [] : p.kana.map((r) => r.term))))]);
  const rows = await getDatabase().getAllAsync<WordRow>(
    'SELECT * FROM words WHERE word IN (SELECT value FROM json_each(?)) UNION SELECT * FROM words WHERE reading IN (SELECT value FROM json_each(?))',
    terms,
    readings,
  );
  const other = all.filter((p) => p.allKana).map((p) => p.text);
  // おんなじ is only a second spelling of 同じ.
  const forms = other.length === 0 ? [] : await getDatabase().getAllAsync<WordRow & { form: string }>(
    'SELECT w.*, f.form AS form FROM word_forms f JOIN words w ON w.id = f.word_id WHERE f.form IN (SELECT value FROM json_each(?))',
    JSON.stringify([...new Set(other)]),
  );
  const words = [...rows.map(toWord), ...forms.map((row) => ({ ...toWord(row), word: row.form, furigana: [{ text: row.form, reading: '' }] }))].filter((w) => w.word === HOW || !w.senses[0]?.pos.includes('exp'));
  return cut.map((pieces, n) => {
    const out: Piece[] = [];
    for (let i = 0; i < pieces.length; i++) {
      const pair = pairs[n].find((p) => p.at === i);
      // 何度 + も is one word; 何人 + も is not the law's なにびとも
      const asRead = (w: Word): boolean => pieces[i + 1]?.text !== 'も' || w.reading === `${kanaOf(pieces[i])}も`;
      const hit = pair?.spelled
        .flatMap((r) =>
          words
            .filter(asRead)
            .filter((w) => matchesConjugation(r.type, w.conjugation))
            .flatMap((w) => (w.word === r.term || (w.reading === r.term && (pair.allKana || (w.common !== false && w.usage >= COMMON))) || spelledSo(pair, r.term, w) ? [w] : kanaMixedIn(r.term, w) ? [{ ...w, word: r.term, furigana: spellingFurigana(r.term, w.reading) }] : []))
            .map((word) => ({ word, steps: r.steps })),
        )
        .sort((a, b) => a.steps.length - b.steps.length || b.word.usage - a.word.usage)[0];
      const after = pair?.text === 'あとは' ? words.find((w) => w.word === AFTER && w.reading === 'あと') : undefined;
      const topic = GRAMMAR_BY_TEXT.get('は');
      if (pair && after && topic) {
        out.push({ kind: 'word', text: 'あと', start: pieces[i].start, match: { word: after, steps: [] }, furigana: [{ text: 'あと', reading: '' }], alternatives: [] });
        out.push({ kind: 'grammar', text: 'は', start: pieces[i].start + 2, grammar: topic, furigana: [{ text: 'は', reading: '' }] });
        i++;
        continue;
      }
      const none = pair && isNoneCut(pieces[i], pieces[i + 1]) ? words.find((w) => w.word === NONE) : undefined;
      const needed = pieces[i];
      if (none && needed.kind === 'word') {
        const text = needed.text.slice(0, -1);
        out.push({ ...needed, text, match: { word: needed.match.word, steps: [] }, furigana: surfaceFurigana(needed.match.word, text) });
        out.push({ kind: 'word', text: 'ない', start: needed.start + text.length, match: { word: none, steps: [] }, furigana: [{ text: 'ない', reading: '' }], alternatives: [] });
        i++;
        continue;
      }
      if (!pair || !hit) {
        out.push(pieces[i]);
        continue;
      }
      out.push({ kind: 'word', text: pair.text, start: pieces[i].start, match: hit, furigana: surfaceFurigana(hit.word, pair.text), alternatives: [] });
      i += pair.size - 1;
    }
    return out;
  });
}

const negated = (word: Word): number => (word.word.endsWith('しない') ? 1 : 0);

/**
 * The set phrases of several lines, with one query for all of them; none at all when the caller hands over `fetched`, the
 * rows it has read for these lines (with the other spelling each was found by, or null).
 */
export async function withSetPhrases(lines: readonly (readonly Piece[])[], fetched?: readonly (WordRow & { form: string | null })[]): Promise<PhrasedLine[]> {
  const found = lines.map((pieces) =>
    starts(pieces).map((first) => {
      const text = pieces.slice(first, first + PIECES).map((p) => p.text).join('');
      return { first, readings: deinflect(text) };
    }),
  );
  const terms = [...new Set(found.flatMap((line) => line.flatMap((c) => c.readings.map((r) => r.term))))];
  const byTerm = new Map<string, Word[]>();
  if (terms.length > 0) {
    const list = JSON.stringify(terms);
    const wanted = new Set(terms);
    const rows = fetched?.flatMap((row) => (wanted.has(row.form ?? row.word) ? [{ ...row, form: row.form ?? row.word }] : [])) ?? await getDatabase().getAllAsync<WordRow & { form: string }>(
      `SELECT *, word AS form FROM words WHERE word IN (SELECT value FROM json_each(?))
       UNION ALL
       SELECT w.*, f.form AS form FROM word_forms f JOIN words w ON w.id = f.word_id
        WHERE f.form IN (SELECT value FROM json_each(?)) AND f.form <> w.word`,
      list,
      list,
    );
    for (const row of rows) {
      const word = toWord(row);
      if (!word.senses[0]?.pos.includes('exp') || !word.conjugation) continue;
      const written = row.form === word.word ? word : { ...word, word: row.form, furigana: spellingFurigana(row.form, word.reading) };
      byTerm.set(row.form, [...(byTerm.get(row.form) ?? []), written]);
    }
  }
  return lines.map((line, n) => {
    const pieces = [...line];
    const phrases: SetPhrase[] = [];
    let free = 0;
    for (const { first, readings } of found[n]) {
      if (first < free) continue;
      const hits = readings
        .flatMap((r) => (byTerm.get(r.term) ?? []).filter((word) => matchesConjugation(r.type, word.conjugation)).map((word) => ({ first, word, steps: r.steps })))
        // 気にしない has an entry of its own ("not caring"); as the verb's negative it says more
        .sort((a, b) => negated(a.word) - negated(b.word) || a.steps.length - b.steps.length || b.word.usage - a.word.usage);
      const last = first + PIECES - 1;
      // 壁に絵をかけた is no 絵を描く: a phrase of another verb than the line's rule took is not this one
      const ruled = ruledWord(line, last);
      const hit = hits.find((h) => !ruled || readAsIn(pieces[last], h.word) === pieces[last]);
      if (!hit) continue;
      phrases.push(hit);
      pieces[last] = readAsIn(pieces[last], hit.word);
      free = last + 1;
    }
    return { pieces, phrases };
  });
}
