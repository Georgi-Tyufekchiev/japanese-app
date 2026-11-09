import type { FuriganaSegment } from '@/types/kanji';

import { parseRubyText } from './ruby';
import type { Piece, SungReading } from './sentence';

/** A reading the text itself gives for a stretch of it (UTF-16 offsets, end exclusive): 運命[さだめ], 漢字(かんじ). */
export interface ReadingHint {
  start: number;
  end: number;
  reading: string;
}

/** A reading is kana (the long mark too); anything else in brackets is the lyricist's note. */
const KANA_READING = /^[ぁ-ゖァ-ヺー]+$/;
const toHiragana = (text: string) => text.replace(/[ァ-ヶ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60));
const end = (piece: Piece) => piece.start + piece.text.length;
/** What the segments say when read out: the readings, and the plain text where there is none (okurigana). */
const readOut = (segments: readonly FuriganaSegment[]) => toHiragana(segments.map((s) => s.reading ?? s.text).join(''));

/**
 * Lyrics and learners write the sung or intended reading in brackets right after the kanji, as in the app's own
 * ruby syntax (運命[さだめ]、本気[マジ]). Returns the text without the brackets, trimmed, and where each reading
 * sat in it. Text with no usable bracket comes back as it was (trimmed).
 */
export function extractBracketReadings(input: string): { text: string; hints: ReadingHint[] } {
  if (!/[[［]/.test(input)) return { text: input.trim(), hints: [] };
  const hints: ReadingHint[] = [];
  let text = '';
  for (const segment of parseRubyText(input)) {
    if (segment.reading === undefined) {
      text += segment.text;
    } else if (KANA_READING.test(segment.reading)) {
      hints.push({ start: text.length, end: text.length + segment.text.length, reading: segment.reading });
      text += segment.text;
    } else {
      // 君[Chorus], 夢[x2]: a note, not a reading.
      text += `${segment.text}[${segment.reading}]`;
    }
  }
  const lead = text.length - text.trimStart().length;
  const trimmed = text.trim();
  return {
    text: trimmed,
    hints: hints
      .map((h) => ({ ...h, start: h.start - lead, end: h.end - lead }))
      .filter((h) => h.start >= 0 && h.end <= trimmed.length),
  };
}

/**
 * The readings a text gives (brackets in lyrics, a subtitle file's 漢字(かんじ), Netflix ruby) put into its
 * breakdown (docs/breakdown.md 2): the text knows how this line is read, the dictionary only guesses.
 * - A reading over exactly one piece becomes its furigana; for a word, an alternative read that way is taken instead.
 * - A reading over several whole pieces (a name the dictionary split, 山田太郎 → 山田 + 太郎) makes them one piece,
 *   not a dictionary word: it counts neither for nor against the words known.
 * - A reading over the kanji inside one piece (生[い]きて, 行[ゆ]く) replaces that kanji's furigana.
 * - A reading that cuts through a piece is left out.
 * When the sung reading is not the one the dictionary gave, the piece says so in `sung` (the sentence card's note).
 */
export function applyReadingHints<T extends { text: string; pieces: Piece[] }>(
  line: T,
  hints: readonly ReadingHint[] | undefined,
): T {
  if (!hints || hints.length === 0) return line;
  let pieces = line.pieces;
  for (const hint of hints) {
    const text = line.text.slice(hint.start, hint.end);
    const first = pieces.findIndex((p) => p.start === hint.start);
    const last = pieces.findIndex((p) => end(p) === hint.end);
    if (first >= 0 && last >= first) {
      if (pieces.slice(first, last + 1).some((p) => p.kind === 'punctuation')) continue;
      const furigana = [{ text, reading: hint.reading }];
      const only = pieces[first];
      let replaced: Piece;
      if (first === last && only.kind === 'word') {
        const reading = toHiragana(hint.reading);
        const usual = readOut(only.furigana);
        const better =
          only.match.word.reading === reading ? null : only.alternatives.find((m) => toHiragana(m.word.reading) === reading);
        if (better) {
          replaced = { ...only, match: better, alternatives: [only.match, ...only.alternatives.filter((m) => m !== better)], furigana };
        } else {
          replaced = { ...only, furigana, sung: sungWith(only.sung, text, hint.reading, usual) };
        }
      } else if (first === last && only.kind === 'grammar') {
        replaced = { ...only, furigana, sung: sungWith(only.sung, text, hint.reading, readOut(only.furigana)) };
      } else if (first === last && only.kind === 'unknown' && only.name) {
        // A name stays a name; the file's reading is no longer a guess.
        replaced = { ...only, furigana, name: { ...only.name, readings: [toHiragana(hint.reading)] } };
      } else {
        replaced = { kind: 'unknown', text, start: hint.start, furigana };
      }
      pieces = [...pieces.slice(0, first), replaced, ...pieces.slice(last + 1)];
      continue;
    }
    const inside = pieces.findIndex((p) => p.kind !== 'punctuation' && p.start <= hint.start && hint.end <= end(p));
    if (inside < 0) continue;
    const piece = pieces[inside];
    if (piece.kind === 'punctuation') continue;
    const swapped = swapSegmentReading(piece.furigana, hint.start - piece.start, hint.end - piece.start, hint.reading);
    if (!swapped) continue;
    const { furigana, usual } = swapped;
    const sung = sungWith(piece.sung, text, hint.reading, usual);
    pieces = [...pieces.slice(0, inside), { ...piece, furigana, sung }, ...pieces.slice(inside + 1)];
  }
  return pieces === line.pieces ? line : { ...line, pieces };
}

/** The piece's list of sung readings with this one added, when it differs from the usual reading. */
function sungWith(known: SungReading[] | undefined, text: string, reading: string, usual: string): SungReading[] | undefined {
  if (!usual || toHiragana(reading) === usual) return known;
  return [...(known ?? []), { text, reading, usual }];
}

/**
 * The furigana with the kanji segments spanning exactly [from, to) given one reading, and what they read before.
 * The dictionary splits 本気 into 本/ほん + 気/き; a reading over the whole word joins them.
 */
function swapSegmentReading(
  segments: readonly FuriganaSegment[],
  from: number,
  to: number,
  reading: string,
): { furigana: FuriganaSegment[]; usual: string } | null {
  let at = 0;
  let firstIndex = -1;
  for (let i = 0; i < segments.length; i += 1) {
    const segment = segments[i];
    const segmentEnd = at + segment.text.length;
    if (at === from) firstIndex = i;
    if (firstIndex >= 0 && segment.reading === undefined) return null;
    if (firstIndex >= 0 && segmentEnd === to) {
      const covered = segments.slice(firstIndex, i + 1);
      const joined = { text: covered.map((s) => s.text).join(''), reading };
      return {
        furigana: [...segments.slice(0, firstIndex), joined, ...segments.slice(i + 1)],
        usual: toHiragana(covered.map((s) => s.reading).join('')),
      };
    }
    at = segmentEnd;
  }
  return null;
}
