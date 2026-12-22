import { grammarMet } from './exampleRanking';
import { getPattern } from './grammarPatterns';
import { hasJapanese } from './songLines';
import type { SongPiece } from './reelsFeed';
import { stripRuby } from './ruby';

/**
 * The grammar of a song line for the reels (docs/songs.md 11.8): the patterns the breakdown found in it, as the learner
 * reads them. Nothing of its own: titles and meanings are `utils/grammarPatterns.ts`, "new" is the lesson rule (`grammarMet`).
 */
export interface GrammarPoint {
  id: string;
  /** 〜ても: the pattern's title without its English half. */
  title: string;
  meaning: string;
  /** Past the learner's lesson. */
  isNew: boolean;
}

/** In almost every line, and told by a tap on the particle or by the phrase's part in the breakdown. */
const EVERYWHERE = new Set([
  'wa-topic', 'ga-subject', 'wo-object', 'ni-target', 'de-place', 'he-direction', 'to-and', 'mo-also', 'no-possessive', 'ne-yo', 'desu',
  'adjectives', 'noun-modification', 'kore-sore', 'koko-soko', 'position-words', 'yoku-zenzen', 'totemo-amari', 'mou-mada', 'aru-iru',
]);
/** Shown on a card itself. */
const ON_CARD = 2;
/** A longer title is a list of forms (いただく / くださる / 差し上げる): it does not fit a card. */
const CARD_TITLE_MAX = 12;

/** One pattern as a point; null for an id that is no pattern. */
export function grammarPoint(id: string, lesson: number | null): GrammarPoint | null {
  const pattern = getPattern(id);
  if (!pattern) return null;
  return { id, title: stripRuby(pattern.title).split(' — ')[0], meaning: stripRuby(pattern.meaning), isNew: !grammarMet(pattern, lesson) };
}

/** The patterns of a line, each once, in the order they come; without the ones every line has. */
export function lineGrammar(pieces: readonly SongPiece[], lesson: number | null): GrammarPoint[] {
  const ids = new Set(pieces.flatMap((p) => p.patterns ?? []).filter((id) => !EVERYWHERE.has(id)));
  return [...ids].map((id) => grammarPoint(id, lesson)).filter((p): p is GrammarPoint => p !== null);
}

/** The two that say most about the line, for the card: the ones not met yet, then the later ones of the book. */
export function cardGrammar(points: readonly GrammarPoint[]): GrammarPoint[] {
  const rank = (p: GrammarPoint): number => (p.isNew ? 1000 : 0) + (5 - (getPattern(p.id)?.level ?? 5)) * 100 + (getPattern(p.id)?.mnn ?? 0);
  return points
    .filter((p) => hasJapanese(p.title) && Array.from(p.title).length <= CARD_TITLE_MAX)
    .sort((a, b) => rank(b) - rank(a))
    .slice(0, ON_CARD);
}

/** The pattern a particle or an ending opens when it is tapped, the first one found on it. */
export function pieceGrammar(piece: SongPiece, lesson: number | null): GrammarPoint | null {
  const id = piece.kind === 'grammar' ? piece.patterns?.[0] : undefined;
  return id ? grammarPoint(id, lesson) : null;
}

/** What a tap opens: every sung Japanese piece. Marks and English words stand for themselves. */
export const isTappable = (piece: SongPiece | null | undefined): boolean => !!piece && piece.kind !== 'punct' && hasJapanese(piece.surface);
