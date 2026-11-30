import type { FuriganaSegment } from '@/types/kanji';
import { parseRubyText } from '@/utils/ruby';

/**
 * Layout of a note that mixes English and Japanese with furigana (`components/RubyNote.tsx`): the text (ruby bracket
 * syntax, utils/ruby.ts) cut into atoms that a wrapping row can place, so English wraps at spaces, Japanese at any
 * character, and the readings sit over their kanji. Pure, so it is tested without a screen.
 */

/** One piece of the row: an English word (or other non-Japanese run), one Japanese character, or an annotated base. */
export interface NoteAtom {
  text: string;
  /** The reading over `text`, for a ruby base. */
  reading?: string;
  /** A space follows the atom (so the line may break after it). */
  space: boolean;
  /** Written in Japanese (kana, kanji, Japanese punctuation); English words and numbers are not. */
  japanese: boolean;
}

/** Atoms that must stay on one line: an opening bracket with what it opens, a closing mark with what it closes. */
export interface NoteGroup {
  atoms: NoteAtom[];
  /** A space follows the group. */
  space: boolean;
}

/** Kana, kanji, Japanese and full-width punctuation. */
const JAPANESE = /[、-ヿ㐀-䶿一-鿿豈-﫿＀-￯]/u;
/** A mark that starts nothing new: it stays with the character before it (、。）」, : ; ? !). */
const CLOSING = /^[)\]}）］｝」』】〉》、。，．,.;:!?！？”’]/u;
/** A mark that opens something: it stays with the character after it. */
const OPENING = /[([{（［｛「『【〈《“‘〜]$/u;

/** Whether the text has a ruby annotation at all; without one a note is drawn as plain text. */
export function hasRuby(segments: readonly FuriganaSegment[]): boolean {
  return segments.some((segment) => segment.reading !== undefined);
}

/** The atoms of a note, in order. */
export function noteAtoms(segments: readonly FuriganaSegment[]): NoteAtom[] {
  const atoms: NoteAtom[] = [];
  /** The English run being collected. */
  let run = '';
  const flush = () => {
    if (run) atoms.push({ text: run, space: false, japanese: false });
    run = '';
  };
  for (const segment of segments) {
    if (segment.reading !== undefined) {
      flush();
      atoms.push({ text: segment.text, reading: segment.reading, space: false, japanese: true });
      continue;
    }
    for (const ch of Array.from(segment.text)) {
      if (/\s/u.test(ch)) {
        flush();
        if (atoms.length > 0) atoms[atoms.length - 1].space = true;
      } else if (JAPANESE.test(ch)) {
        flush();
        atoms.push({ text: ch, space: false, japanese: true });
      } else {
        run += ch;
      }
    }
  }
  flush();
  return atoms;
}

/** Atoms joined where a line must not break between them. */
export function noteGroups(text: string | readonly FuriganaSegment[]): NoteGroup[] {
  const segments = typeof text === 'string' ? parseRubyText(text) : text;
  const groups: NoteGroup[] = [];
  let previous: NoteAtom | null = null;
  for (const atom of noteAtoms(segments)) {
    const last = groups[groups.length - 1];
    const glued = previous !== null && !previous.space && (CLOSING.test(atom.text) || OPENING.test(previous.text));
    if (last && glued) {
      last.atoms.push(atom);
      last.space = atom.space;
    } else {
      groups.push({ atoms: [atom], space: atom.space });
    }
    previous = atom;
  }
  return groups;
}
