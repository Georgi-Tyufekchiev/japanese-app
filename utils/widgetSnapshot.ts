import type { KanjiSummary } from '@/types/kanji';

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

export interface WidgetDay {
  /** Local date YYYY-MM-DD. */
  date: string;
  kanji: WidgetKanji | null;
  /** Missing in snapshots from before Tama joined the widgets. */
  tama: WidgetTama | null;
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

export function widgetDay(
  date: string,
  plan: WidgetDayPlan,
  kanji: KanjiSummary | null,
  journey: JourneyFacts | null = null,
): WidgetDay {
  return {
    date,
    kanji: kanji ? widgetKanji(kanji) : null,
    tama: journey ? widgetTama(journey) : null,
    writing: plan.writing.due + plan.writing.fresh,
    flashcards: plan.flashcards.due + plan.flashcards.fresh + plan.myWords.due + plan.myWords.fresh,
    done: plan.done.writing + plan.done.flashcards,
    streak: plan.streak.days,
    studied: plan.streak.activeToday,
  };
}
