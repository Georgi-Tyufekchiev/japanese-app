import { getDatabase } from '@/services/db/connection';
import type { RetentionKind } from '@/services/db/fsrsParameters';
import { toWord } from '@/services/db/queries';
import {
  getCalibration,
  getCardForecast,
  getLearningProfile,
  getReviewTime,
  getWritingForecast,
  type LearningProfile,
  type ReviewTime,
} from '@/services/db/stats';
import { getWordKnowledge } from '@/services/db/wordStates';
import type { Calibration } from '@/services/srs/calibration';
import type { Word, WordRow } from '@/types/kanji';

import { readTally } from '../overlay/wordTally';
import { computeCoverage, type Coverage } from './coverage';
import { loadWatchLog } from './watchStore';
import { watchKey } from './watchLog';

/** The kinds of review Stats reports on, in the order it shows them. */
export const KINDS: readonly RetentionKind[] = ['writing', 'kanji', 'word', 'production'];

export const KIND_NAMES: Record<RetentionKind, string> = {
  writing: 'Writing',
  kanji: 'Kanji cards',
  word: 'Word cards',
  production: 'English → Japanese',
};

/** How many top unknown words the page lists. */
export const TOP_WORDS = 12;
export const FORECAST_DAYS = 14;

export interface Insights {
  coverage: Coverage;
  /** A source's title (a video's, a song's), by the key the tally uses; missing for one the watch log never saw. */
  titles: Map<string, string>;
  topWords: { word: Word; lines: number; cumulative: number }[];
  calibration: Record<RetentionKind, Calibration>;
  time: Record<RetentionKind, ReviewTime>;
  profile: Record<RetentionKind, LearningProfile>;
  /** Already-scheduled reviews per day (tomorrow onwards), flashcards and writing separately. */
  forecast: { date: string; cards: number; writing: number }[];
}

/** Everything the Stats page's learning sections show, read in one go. */
export async function loadInsights(now: Date = new Date()): Promise<Insights> {
  const tally = await readTally();
  const knowledge = await getWordKnowledge(Object.keys(tally).map(Number));
  const coverage = computeCoverage(tally, (id) => knowledge.get(id) === 'known');
  const watch = await loadWatchLog();
  const titles = new Map(Object.values(watch.entries).map((e) => [watchKey(e), e.show ? `${e.show} · ${e.title}` : e.title]));

  const top = coverage.gain.slice(0, TOP_WORDS);
  const rows = top.length
    ? await getDatabase().getAllAsync<WordRow>(
        'SELECT w.* FROM json_each(?) j JOIN words w ON w.id = j.value ORDER BY j.key',
        JSON.stringify(top.map((g) => g.wordId)),
      )
    : [];
  const byId = new Map(rows.map((row) => [row.id, toWord(row)]));
  const topWords = top.flatMap((g) => {
    const word = byId.get(g.wordId);
    return word ? [{ word, lines: g.lines, cumulative: g.cumulative }] : [];
  });

  const [calibrations, times, profiles, cards, writing] = await Promise.all([
    Promise.all(KINDS.map((kind) => getCalibration(kind, 90, now))),
    Promise.all(KINDS.map((kind) => getReviewTime(kind, 14, now))),
    Promise.all(KINDS.map((kind) => getLearningProfile(kind, 90, now))),
    getCardForecast(FORECAST_DAYS, now),
    getWritingForecast(FORECAST_DAYS, now),
  ]);
  return {
    coverage,
    titles,
    topWords,
    calibration: Object.fromEntries(KINDS.map((kind, i) => [kind, calibrations[i]])) as Insights['calibration'],
    time: Object.fromEntries(KINDS.map((kind, i) => [kind, times[i]])) as Insights['time'],
    profile: Object.fromEntries(KINDS.map((kind, i) => [kind, profiles[i]])) as Insights['profile'],
    forecast: cards.map((day, i) => ({ date: day.date, cards: day.count, writing: writing[i].count })),
  };
}

/**
 * Minutes the already-scheduled reviews of the next days will take, at the median time per review of each kind
 * (null when neither kind has a median yet). Card reviews use the kanji and word cards' medians, weighted evenly.
 */
export function forecastMinutes(
  forecast: Insights['forecast'],
  time: Insights['time'],
): { date: string; minutes: number }[] | null {
  const cardSeconds = [time.kanji.medianSeconds, time.word.medianSeconds].filter((s): s is number => s !== null);
  const cardMedian = cardSeconds.length ? cardSeconds.reduce((a, b) => a + b, 0) / cardSeconds.length : null;
  const writingMedian = time.writing.medianSeconds;
  if (cardMedian === null && writingMedian === null) return null;
  return forecast.map((day) => ({
    date: day.date,
    minutes: ((day.cards * (cardMedian ?? writingMedian ?? 0) + day.writing * (writingMedian ?? cardMedian ?? 0)) / 60),
  }));
}
