import type { KanjiSummary } from '@/types/kanji';

import { clipMarked, clipText, type DailyLyric, type DailySentence } from './dailyLines';
import { giftsFor } from './gifts';
import { catState, legsWalked, tamaPose, tamaShortLine, tamaStatus, type JourneyFacts, type TamaPose } from './journey';

/** Version of the JSON read by the widget (targets/widget/Snapshot.swift); bump on breaking changes. */
export const WIDGET_SNAPSHOT_VERSION = 1;

/** How many days the snapshot covers (today first), so the widget stays right past midnight. */
export const WIDGET_DAYS = 3;

export interface WidgetKanji {
  literal: string;
  meaning: string;
  onyomi: string | null;
  kunyomi: string | null;
  jlpt: number | null;
}

/** Tama's basket on the widgets (docs/journey.md), with Yuki once Yuki has come home. */
export interface WidgetTama {
  /** The picture: the basket (targets/widget/art/tama-<pose>.png), or Tama on the road when `away`. */
  pose: TamaPose;
  /** The station Tama is walking to while away, shown at the end of the road. */
  toward: string | null;
  title: string;
  detail: string;
  /** A few words for the small widget. */
  line: string;
  yuki: boolean;
  /** Where a tap leads: the postcard when Tama is back, else Tama's journey. */
  link: string;
}

/** The line of the day's longest text on the widgets (the line is cut around the marked word). */
export const WIDGET_LINE_MAX = 120;

/** Sentence of the day on the widgets (docs/widgets.md): a human Tatoeba sentence with a My words word marked. */
export interface WidgetSentence {
  word: string;
  reading: string;
  meaning: string;
  /** The Japanese sentence in three parts: `marked` is the word. */
  before: string;
  marked: string;
  after: string;
  english: string;
  /** Where a tap leads: the word's page. */
  link: string;
}

/** Lyric of the day on the widgets (docs/widgets.md): a saved song line, its word marked. */
export interface WidgetLyric {
  word: string;
  reading: string;
  meaning: string;
  before: string;
  marked: string;
  after: string;
  /** The line's human English (never the machine's), with who it is from; both null without one. */
  translation: string | null;
  translationBy: string | null;
  songTitle: string;
  artist: string;
  /** Where a tap leads: Reels on the song at the line (`/reels?songId=N&at=MS`). */
  link: string;
}

export interface WidgetDay {
  /** Local date YYYY-MM-DD. */
  date: string;
  kanji: WidgetKanji | null;
  /** Missing in snapshots from before Tama joined the widgets. */
  tama: WidgetTama | null;
  /** Missing in snapshots from before the sentence of the day; null with no My words word that has a sentence. */
  sentence: WidgetSentence | null;
  /** Missing in snapshots from before the lyric of the day; null with no saved song line. */
  lyric: WidgetLyric | null;
  /** Writing and flashcards (both decks) left that day (due + new). */
  writing: number;
  flashcards: number;
  /** Reviews done that day (today only). */
  done: number;
  streak: number;
  /** Whether the day already counts for the streak. */
  studied: boolean;
}

export interface WidgetSnapshot {
  version: number;
  updatedAt: string;
  days: WidgetDay[];
}

/** The plan fields a widget day needs (a subset of `TodayPlan`). */
export interface WidgetDayPlan {
  writing: { due: number; fresh: number };
  flashcards: { due: number; fresh: number };
  myWords: { due: number; fresh: number };
  done: { writing: number; flashcards: number };
  streak: { days: number; activeToday: boolean };
}

/** Up to `count` readings, without the dictionary's okurigana dot (は.れる → はれる). */
function readingText(readings: string[], count = 2): string | null {
  const shown = readings.slice(0, count).map((r) => r.replace('.', ''));
  return shown.length > 0 ? shown.join('、') : null;
}

export function widgetKanji(kanji: KanjiSummary): WidgetKanji {
  return {
    literal: kanji.literal,
    meaning: kanji.meanings.slice(0, 2).join(', '),
    onyomi: readingText(kanji.onyomi),
    kunyomi: readingText(kanji.kunyomi),
    jlpt: kanji.jlpt,
  };
}

export function widgetTama(journey: JourneyFacts): WidgetTama {
  const state = catState(journey);
  const { title, detail } = tamaStatus(state, journey.leftToday);
  return {
    pose: tamaPose(state),
    toward: state.kind === 'away' ? state.next.station.name : null,
    title,
    detail,
    line: tamaShortLine(state, journey.leftToday),
    yuki: giftsFor(legsWalked(journey.studyDaysBefore)).includes('yuki'),
    link:
      state.kind === 'back'
        ? `/journey/postcard/${state.place.station.index}?road=${state.place.road.id}&from=today`
        : '/journey',
  };
}

export function widgetSentence(sentence: DailySentence): WidgetSentence {
  const line = clipMarked(sentence, WIDGET_LINE_MAX);
  return {
    word: sentence.word,
    reading: sentence.reading,
    meaning: sentence.meaning,
    before: line.before,
    marked: line.marked,
    after: line.after,
    english: clipText(sentence.english, WIDGET_LINE_MAX),
    link: `/words/${sentence.wordId}`,
  };
}

export function widgetLyric(lyric: DailyLyric): WidgetLyric {
  const line = clipMarked(lyric, WIDGET_LINE_MAX);
  return {
    word: lyric.word,
    reading: lyric.reading,
    meaning: lyric.meaning,
    before: line.before,
    marked: line.marked,
    after: line.after,
    translation: lyric.translation === null ? null : clipText(lyric.translation, WIDGET_LINE_MAX),
    translationBy: lyric.translation === null ? null : lyric.translationBy,
    songTitle: clipText(lyric.songTitle, 60),
    artist: clipText(lyric.artist, 60),
    link: lyric.link,
  };
}

export function widgetDay(
  date: string,
  plan: WidgetDayPlan,
  kanji: KanjiSummary | null,
  journey: JourneyFacts | null = null,
  daily: { sentence?: DailySentence | null; lyric?: DailyLyric | null } = {},
): WidgetDay {
  return {
    date,
    kanji: kanji ? widgetKanji(kanji) : null,
    tama: journey ? widgetTama(journey) : null,
    sentence: daily.sentence ? widgetSentence(daily.sentence) : null,
    lyric: daily.lyric ? widgetLyric(daily.lyric) : null,
    writing: plan.writing.due + plan.writing.fresh,
    flashcards: plan.flashcards.due + plan.flashcards.fresh + plan.myWords.due + plan.myWords.fresh,
    done: plan.done.writing + plan.done.flashcards,
    streak: plan.streak.days,
    studied: plan.streak.activeToday,
  };
}
