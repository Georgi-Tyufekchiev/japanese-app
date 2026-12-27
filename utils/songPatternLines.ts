import { clearFinds } from './clearPatterns';
import { getPattern, patternTitleParts } from './grammarPatterns';
import { costOf, newCount, type FeedLine, type FeedSong, type Knowledge, type Reach } from './reelsFeed';
import { isHumanTranslation } from './learningEvidence';
import { songPhrases } from './reelsPhrases';
import { stripRuby } from './ruby';
import { cardEnglish, type CardEnglish } from './songEnglish';
import { normaliseRepeat } from './songLines';

/**
 * A lesson's grammar in the learner's own songs, for the lesson page (docs/songs.md 13.9). The same whole phrases Reels
 * shows, the ones nearest to the learner first. Pure; the database side is `services/db/songPatternLines.ts`.
 */

export interface PatternSong extends FeedSong {
  choices?: ReadonlyMap<number, { text: string; japanese: string; by: 'manual' | 'accepted' }>;
  title: string;
  artist: string;
  /** The stored line translation, by line number (`source` 'machine': Apple's, shown with ✦). */
  translation?: { lines: Readonly<Record<number, string>>; source: string };
  /** The PC's AI English by line number: shown with ✦ where no person's is, never used to make the phrases. */
  hints?: Readonly<Record<number, string>>;
}

export interface SongPatternLine {
  key: string;
  slug: string;
  title: string;
  artist: string;
  patternId: string;
  /** The line's number in the song, for `/reels?songId=N&line=i`. */
  line: number;
  text: string;
  segments: { text: string; reading?: string }[];
  /** Where the pattern is, in the segments' joined text (UTF-16 units). */
  marks: { start: number; end: number }[];
  english: string | null;
  machine: boolean;
}

/** Lines a lesson shows at most, "Show all" included. */
export const SONG_PATTERN_LINES = 8;

/** A longer line is a verse, not an example. */
const MAX_CHARS = 30;
/** A line with no English waits behind ones a little harder. */
const NO_ENGLISH = 2;

interface Found {
  song: PatternSong;
  line: FeedLine;
  english: CardEnglish | {text: string; by: 'manual' | 'accepted'} | null;
  cost: number;
  nNew: number;
}

/** The pattern as the learner sees it named: 〜ている. */
export function patternName(id: string): string {
  const title = stripRuby(getPattern(id)?.title ?? '');
  const { pattern, gloss } = patternTitleParts(title);
  return pattern ?? gloss ?? '';
}

function shown({ song, line, english }: Found, patternId: string): SongPatternLine {
  const segments: SongPatternLine['segments'] = [];
  const marks: SongPatternLine['marks'] = [];
  let at = 0;
  const finds = clearFinds(patternId, line.pieces);
  line.pieces.forEach((piece, i) => {
    const parts = piece.furigana.length > 0 ? piece.furigana : [{ text: piece.surface, reading: null }];
    const start = at;
    for (const part of parts) {
      segments.push({ text: part.text, ...(part.reading ? { reading: part.reading } : {}) });
      at += part.text.length;
    }
    if (finds.some((f) => f.from <= i && i <= f.to)) marks.push({ start, end: at });
  });
  return {
    key: `${song.slug}:${line.i}`,
    slug: song.slug,
    title: song.title,
    artist: song.artist,
    patternId,
    line: line.i,
    text: line.text,
    segments,
    marks,
    english: english?.text ?? null,
    machine: !!english && english.by !== 'human' && english.by !== 'manual',
  };
}

/** The lines with these patterns: each pattern in turn, another song each time while there is one, no line twice. */
export function pickSongPatternLines(songs: readonly PatternSong[], patternIds: readonly string[], knowledge: Knowledge, reach: Reach, max = SONG_PATTERN_LINES): SongPatternLine[] {
  const found = new Map<string, Found[]>(patternIds.map((id) => [id, []]));
  for (const song of songs) {
    const own = song.translation;
    for (const line of songPhrases(song.lines, isHumanTranslation(own) ? own?.lines : undefined)) {
      if (!line.jp || line.weak || Array.from(line.text).length > MAX_CHARS) continue;
      const tagged = new Set(line.pieces.flatMap((p) => p.patterns ?? []).filter((id) => found.has(id)));
      const ids = [...tagged].filter((id) => clearFinds(id, line.pieces).length > 0);
      if (ids.length === 0) continue;
      const choice = song.choices?.get(line.i);
      const english = choice?.japanese === line.text ? choice : cardEnglish(line, own, song.hints);
      const entry: Found = { song, line, english, cost: costOf(line, knowledge, reach) + (english ? 0 : NO_ENGLISH), nNew: newCount(line, knowledge) };
      for (const id of ids) found.get(id)?.push(entry);
    }
  }
  const rank = (f: Found): number => (f.english ? (f.english.by === 'human' ? 0 : 1) : 2);
  for (const list of found.values()) list.sort((a, b) => a.cost - b.cost || rank(a) - rank(b) || a.nNew - b.nNew || a.line.text.length - b.line.text.length);
  const out: SongPatternLine[] = [];
  const texts = new Set<string>();
  const usedSongs = new Set<string>();
  for (let more = true; more && out.length < max; ) {
    more = false;
    for (const id of patternIds) {
      const left = (found.get(id) ?? []).filter((f) => !texts.has(normaliseRepeat(f.line.text)));
      const next = left.find((f) => !usedSongs.has(f.song.slug) && f.cost === left[0].cost) ?? left[0];
      if (!next || out.length >= max) continue;
      more = true;
      texts.add(normaliseRepeat(next.line.text));
      usedSongs.add(next.song.slug);
      out.push(shown(next, id));
    }
  }
  return out;
}
