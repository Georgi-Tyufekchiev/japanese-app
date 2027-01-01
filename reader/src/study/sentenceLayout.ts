import type { FoundSetPhrase, SentenceBreakdown } from '@/services/db/breakdown';
import { stripRuby } from '@/utils/ruby';
import type { Piece } from '@/utils/sentence';

/** How a broken-down text is laid out (SentenceStudy): its sentences, its unwrappable units. Pure. */

// As `sentenceCards` splits, so the nth card is the nth sentence's.
const SENTENCE_END = /^[。！？!?…]+$/;
const OPENING = /[「『（【〔〈《｛{“‘([［]/;

export interface SentencePart {
  /** The card's pieces: a card's `phrase.first` counts from `start`. */
  start: number;
  end: number;
  /** The pieces written under it: closing brackets that would open the next sentence stay with this one. */
  from: number;
  to: number;
}

export function sentenceParts(pieces: readonly Piece[]): SentencePart[] {
  const groups: { start: number; end: number }[] = [];
  let start = 0;
  pieces.forEach((piece, index) => {
    if (index + 1 === pieces.length || (piece.kind === 'punctuation' && SENTENCE_END.test(piece.text))) {
      groups.push({ start, end: index + 1 });
      start = index + 1;
    }
  });
  const parts: SentencePart[] = [];
  for (const group of groups) {
    const last = parts[parts.length - 1];
    if (!pieces.slice(group.start, group.end).some((p) => p.kind !== 'punctuation')) {
      // Punctuation alone has no card: it is written with the sentence before it.
      if (last) last.to = group.end;
      continue;
    }
    let from = parts.length === 0 ? 0 : group.start;
    while (last && pieces[from].kind === 'punctuation' && !OPENING.test(pieces[from].text)) last.to = ++from;
    parts.push({ ...group, from, to: group.end });
  }
  return parts;
}

/**
 * One sentence of a breakdown as if it had been broken down alone: its pieces and its phrases counted from its own
 * start (the card and the AI's prompt read them so). A phrase whose head is outside it ends the sentence.
 */
export function ownBreakdown(breakdown: SentenceBreakdown, part: SentencePart): SentenceBreakdown {
  const pieces = breakdown.pieces.slice(part.start, part.end);
  const joined = pieces.map((p) => p.text).join('');
  const text = joined.trim();
  const base = pieces[0].start + (joined.length - joined.trimStart().length);
  const end = base + text.length;
  const all = breakdown.phrases ?? [];
  const first = all.findIndex((p) => p.start >= base && p.start < end);
  const phrases = all
    .filter((p) => p.start >= base && p.start < end)
    .map((p) => ({ start: p.start - base, end: p.end - base, head: p.head >= first && all[p.head].start < end ? p.head - first : -1 }));
  const setPhrases = (breakdown.setPhrases ?? [])
    .filter((p) => p.start >= part.start && p.end < part.end)
    .map((p) => ({ ...p, start: p.start - part.start, end: p.end - part.start }));
  return {
    ...(setPhrases.length > 0 ? { setPhrases } : {}),
    text,
    pieces: pieces.map((p) => ({ ...p, start: p.start - base })),
    kanji: breakdown.kanji,
    ...(breakdown.phrases ? { phrases } : {}),
  };
}

/** A piece with the punctuation that must not leave it: 「 before, 」。 after. `index` is null for punctuation alone. */
export interface Unit {
  before: string;
  index: number | null;
  after: string;
}

export function lineUnits(pieces: readonly Piece[], from: number, to: number): Unit[] {
  const units: Unit[] = [];
  let before = '';
  for (let index = from; index < to; index += 1) {
    const piece = pieces[index];
    if (piece.kind !== 'punctuation') {
      units.push({ before, index, after: '' });
      before = '';
      continue;
    }
    const at = piece.text.search(OPENING);
    const closing = at < 0 ? piece.text : piece.text.slice(0, at);
    const last = units[units.length - 1];
    if (last && !before) last.after += closing;
    else before += closing;
    if (at >= 0) before += piece.text.slice(at);
  }
  if (before) units.push({ before, index: null, after: '' });
  return units;
}

/** Units side by side that a set phrase (気になる) joins under one English; `phrase` is null for any other unit. */
export function groupUnits(units: readonly Unit[], setPhrases: readonly FoundSetPhrase[] = []): { phrase: FoundSetPhrase | null; units: Unit[] }[] {
  const groups: { phrase: FoundSetPhrase | null; units: Unit[] }[] = [];
  for (const unit of units) {
    const phrase = setPhrases.find((p) => unit.index !== null && unit.index >= p.start && unit.index <= p.end) ?? null;
    const last = groups[groups.length - 1];
    if (phrase && last?.phrase === phrase) last.units.push(unit);
    else groups.push({ phrase, units: [unit] });
  }
  return groups;
}

/** The pieces of each phrase of a card (indexes into the whole breakdown), punctuation left out. */
export function phraseRanges(pieces: readonly Piece[], part: SentencePart, phrases: readonly { first: number }[]): number[][] {
  return phrases.map((phrase, n) => {
    const end = n + 1 < phrases.length ? part.start + phrases[n + 1].first : part.end;
    const own: number[] = [];
    for (let i = part.start + phrase.first; i < end; i += 1) if (pieces[i].kind !== 'punctuation') own.push(i);
    return own;
  });
}

const bare = (text: string) => stripRuby(text).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** The notes that say something the grammar links beside them don't: one that only repeats a link's meaning is left out. */
export function notesBeyond(notes: readonly string[], meanings: readonly string[]): string[] {
  const shown = new Set(meanings.map(bare));
  return notes.filter((note) => !shown.has(bare(note.replace(/^[^:：]*[:：]/, ''))));
}

/** Whether there is anything Japanese to break down. */
export const hasJapanese = (text: string): boolean => /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}々]/u.test(text);
