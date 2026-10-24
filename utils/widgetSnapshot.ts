import type { KanjiSummary } from '@/types/kanji';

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

export interface WidgetDay {
  /** Local date YYYY-MM-DD. */
  date: string;
  kanji: WidgetKanji | null;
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

export function widgetDay(date: string, plan: WidgetDayPlan, kanji: KanjiSummary | null): WidgetDay {
  return {
    date,
    kanji: kanji ? widgetKanji(kanji) : null,
    writing: plan.writing.due + plan.writing.fresh,
    flashcards: plan.flashcards.due + plan.flashcards.fresh + plan.myWords.due + plan.myWords.fresh,
    done: plan.done.writing + plan.done.flashcards,
    streak: plan.streak.days,
    studied: plan.streak.activeToday,
  };
}
