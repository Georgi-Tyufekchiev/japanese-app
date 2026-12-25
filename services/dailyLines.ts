import { breakDownTexts } from '@/services/db/breakdown';
import { getDatabase } from '@/services/db/connection';
import { getWordsByIds } from '@/services/db/dailyWords';
import { getWordExamples } from '@/services/db/examples';
import { getSavedLines } from '@/services/db/savedLines';
import { listSongs, type Song } from '@/services/db/songs';
import { getSongTranslation } from '@/services/db/songTranslations';
import { localDateString } from '@/services/srs/dates';
import type { Word } from '@/types/kanji';
import {
  lineIndexOf,
  lineTranslation,
  lyricCandidates,
  lyricLink,
  markFromPieces,
  markWord,
  onSavedClock,
  sentenceWordCandidates,
  songMatchLines,
  type DailyLyric,
  type DailySentence,
} from '@/utils/dailyLines';
import { isAiExample } from '@/utils/exampleRanking';
import { shortGlossMax } from '@/utils/gapGame';

/** Sentence of the day and Lyric of the day (docs/widgets.md, last section): read-only, no schema of its own. */

/** How many candidates one pick tries before it says there is none (each costs a few queries). */
const MAX_TRIES = 12;
/** The sentences read for a word: the best of them that is human is taken. */
const EXAMPLES_READ = 6;
const MEANING_MAX = 40;

const meaningOf = (word: Word): string => shortGlossMax(word.meaning, MEANING_MAX);

async function myWordIds(): Promise<number[]> {
  const rows = await getDatabase().getAllAsync<{ word_id: number }>('SELECT word_id FROM my_words ORDER BY word_id');
  return rows.map((r) => r.word_id);
}

/**
 * The sentence of the day: a human sentence (a Tatoeba one, never an AI-written line) with a My words word in it. The
 * day alone picks the word (`dailyRotation` over My words by id); a word with no such sentence falls to the next one.
 * Null with no My words, or none with a sentence.
 */
export async function getSentenceOfTheDay(at: Date = new Date()): Promise<DailySentence | null> {
  const ids = sentenceWordCandidates(await myWordIds(), localDateString(at), MAX_TRIES);
  for (const wordId of ids) {
    const example = (await getWordExamples(wordId, EXAMPLES_READ)).find((e) => !isAiExample(e.sentence.flags) && e.sentence.english.trim() !== '');
    if (!example) continue;
    const [word] = await getWordsByIds([wordId]);
    if (!word) continue;
    const { japanese } = example.sentence;
    const mark = markFromPieces(japanese, example.pieces, example.highlight) ?? markWord(japanese, { word: example.sentence.surface, reading: word.reading });
    return {
      wordId,
      word: word.word,
      reading: word.reading,
      meaning: meaningOf(word),
      ...mark,
      english: example.sentence.english.trim(),
      pieces: example.pieces,
      sentenceId: example.sentence.id,
    };
  }
  return null;
}

/** The song a saved line came from: its video id (YouTube) or its LRCLIB id (`lrclib:<id>`). */
function songOf(songs: readonly Song[], line: { sourceKind: string; sourceRef: string }): Song | null {
  if (line.sourceKind === 'youtube') return songs.find((s) => s.videoId === line.sourceRef) ?? null;
  return songs.find((s) => `lrclib:${s.lrclibId}` === line.sourceRef) ?? null;
}

/**
 * The lyric of the day: a line saved from a song (with its word), picked by `dailyRotation` over those lines, oldest
 * first. A line whose song is gone, or whose word is, falls to the next. The translation is the song's human one when
 * the line is found in it. Null when no saved line fits.
 */
export async function getLyricOfTheDay(at: Date = new Date()): Promise<DailyLyric | null> {
  const lines = lyricCandidates(await getSavedLines(), localDateString(at), MAX_TRIES);
  if (lines.length === 0) return null;
  const songs = await listSongs();
  for (const line of lines) {
    const song = songOf(songs, line);
    if (!song || line.wordId === null) continue;
    const [word] = await getWordsByIds([line.wordId]);
    if (!word) continue;
    const songLines = onSavedClock(songMatchLines(song), song);
    const translation = lineTranslation(songLines, await getSongTranslation(song.id).catch(() => null), line.text, line.startMs);
    const [broken] = await breakDownTexts([line.text]);
    return {
      wordId: word.id,
      pieces: broken?.pieces ?? [],
      word: word.word,
      reading: word.reading,
      meaning: meaningOf(word),
      ...markWord(line.text, word),
      translation: translation?.text ?? null,
      translationBy: translation?.by ?? null,
      songId: song.id,
      songTitle: song.title,
      artist: song.artist,
      startMs: line.startMs,
      link: lyricLink(song.id, line.startMs, lineIndexOf(songLines, line.text, line.startMs)),
    };
  }
  return null;
}
