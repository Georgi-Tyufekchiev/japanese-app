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

/** One pattern as a point; null for an id that is no pattern. */
export function grammarPoint(id: string, lesson: number | null): GrammarPoint | null {
  const pattern = getPattern(id);
  if (!pattern) return null;
  return { id, title: stripRuby(pattern.title).split(' — ')[0], meaning: stripRuby(pattern.meaning), isNew: !grammarMet(pattern, lesson) };
}

/** The pattern a particle or an ending opens when it is tapped, the first one found on it. */
export function pieceGrammar(piece: SongPiece, lesson: number | null): GrammarPoint | null {
  const id = piece.kind === 'grammar' ? piece.patterns?.[0] : undefined;
  return id ? grammarPoint(id, lesson) : null;
}

/** What a tap opens: every sung Japanese piece. Marks and English words stand for themselves. */
export const isTappable = (piece: SongPiece | null | undefined): boolean => !!piece && piece.kind !== 'punct' && hasJapanese(piece.surface);
