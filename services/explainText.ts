import { breakDownTexts } from '@/services/db/breakdown';
import { loadReelSong } from '@/services/db/songImport';
import { listSongs, songListName } from '@/services/db/songs';
import { getSongTranslation } from '@/services/db/songTranslations';
import type { FuriganaSegment } from '@/types/kanji';
import { explainKey, linesAround } from '@/utils/explain';
import { cutReadings, kanjiRuns } from '@/utils/explainText';
import { isHumanTranslation } from '@/utils/learningEvidence';
import type { SongPiece } from '@/utils/reelsFeed';
import { phraseTranslation, songPhrases } from '@/utils/reelsPhrases';

/** What it takes to read an explanation on the phone, with no request: the readings of its Japanese and the lines around it. */

export interface AroundLine {
  text: string;
  segments: FuriganaSegment[];
  /** Written by a person, else null. */
  english: string | null;
}

export interface LineContext {
  /** The line's own readings as the song has them; empty without the song. */
  line: FuriganaSegment[];
  /** In the order sung. */
  before: AroundLine[];
  after: AroundLine[];
}

export const segmentsOf = (pieces: readonly SongPiece[]): FuriganaSegment[] =>
  pieces.flatMap((piece) =>
    piece.furigana.length > 0 ? piece.furigana.map(({ text, reading }) => (reading ? { text, reading } : { text })) : [{ text: piece.surface }],
  );

/** The line in the song named `title`, as `withContext` (services/explain.ts) finds it; nothing when it is not there. */
export async function lineContext(text: string, title: string | null): Promise<LineContext> {
  const none: LineContext = { line: [], before: [], after: [] };
  if (title === null) return none;
  const key = explainKey(text, null);
  for (const { id } of (await listSongs()).filter((song) => songListName(song) === title)) {
    const song = await loadReelSong(id);
    if (!song) continue;
    const translation = await getSongTranslation(id).catch(() => null);
    const english = isHumanTranslation(translation) ? translation?.lines : undefined;
    const phrases = songPhrases(song.lines, english);
    const texts = phrases.map((phrase) => phrase.text);
    const at = texts.findIndex((other) => explainKey(other, null) === key);
    if (at < 0) continue;
    const around = linesAround(texts, at);
    const read = (n: number): AroundLine => ({ text: phrases[n].text, segments: segmentsOf(phrases[n].pieces), english: phraseTranslation(phrases[n], english) });
    return {
      line: segmentsOf(phrases[at].pieces),
      before: around.before.map((other) => read(texts.slice(0, at).lastIndexOf(other))),
      after: around.after.map((other) => read(texts.indexOf(other, at + 1))),
    };
  }
  return none;
}

/** Runs looked up in the dictionary before; a line's own readings are not kept here, they belong to that line. */
const looked = new Map<string, FuriganaSegment[]>();
const MOST_KEPT = 500;

/**
 * The readings of every run with kanji in `texts`: from the `known` lines where one has it, else from the dictionary. A
 * run that could not be read is left out.
 */
export async function readingsFor(texts: readonly string[], known: readonly (readonly FuriganaSegment[])[]): Promise<Map<string, FuriganaSegment[]>> {
  const found = new Map<string, FuriganaSegment[]>();
  const missing: string[] = [];
  for (const run of new Set(texts.flatMap(kanjiRuns))) {
    let read: FuriganaSegment[] | null = null;
    for (const line of known) read ??= cutReadings(line, run);
    read ??= looked.get(run) ?? null;
    if (read) found.set(run, read);
    else missing.push(run);
  }
  if (missing.length === 0) return found;
  try {
    const broken = await breakDownTexts(missing);
    if (looked.size + missing.length > MOST_KEPT) looked.clear();
    broken.forEach((breakdown, n) => {
      const segments = breakdown.pieces.flatMap((piece): FuriganaSegment[] => (piece.kind === 'punctuation' ? [{ text: piece.text }] : piece.furigana));
      if (segments.map((s) => s.text).join('') !== missing[n]) return;
      looked.set(missing[n], segments);
      found.set(missing[n], segments);
    });
  } catch {
    // Plain text then.
  }
  return found;
}
