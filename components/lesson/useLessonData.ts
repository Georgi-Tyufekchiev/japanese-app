import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { getLessonLines, getLessonPage, type LessonLine, type LessonPage } from '@/services/db';
import { getSongPatternLines } from '@/services/db/songPatternLines';
import { lessonPatterns } from '@/utils/grammarPatterns';
import type { LessonPagePart } from '@/utils/lessonPage';
import type { SongPatternLine } from '@/utils/songPatternLines';

export interface LessonData {
  /** The lesson's page, or the previous lesson's while the next one is still loading; null before the first. */
  view: LessonPage | null;
  /** Whether `view` is the lesson asked for. */
  current: boolean;
  /** Why the lesson asked for could not be read, while it isn't on screen. */
  error: string | null;
  retry: () => void;
  /** Both kinds of line of `view`'s lesson are in. */
  linesLoaded: boolean;
  lines: LessonLine[];
  songLines: SongPatternLine[];
}

/**
 * A lesson's page in the order it can be shown: the page first (again on each focus), its lines after (the corpus is
 * searched per pattern), and the lines from the learner's songs only once Lines is open. `lesson` must be 1-50.
 */
export function useLessonData(lesson: number, part: LessonPagePart, valid: boolean): LessonData {
  const [page, setPage] = useState<LessonPage | null>(null);
  const [lineSet, setLineSet] = useState<{ lesson: number; lines: LessonLine[] } | null>(null);
  const [songSet, setSongSet] = useState<{ lesson: number; lines: SongPatternLine[] } | null>(null);
  const [failed, setFailed] = useState<{ lesson: number; message: string } | null>(null);
  const [attempt, setAttempt] = useState(0);

  // Again on focus: the word table added from a photo, words marked known and kanji written all change the page.
  useFocusEffect(
    useCallback(() => {
      if (!valid) return;
      let active = true;
      getLessonPage(lesson, undefined, { lines: false })
        .then((loaded) => {
          if (!active) return;
          setPage(loaded);
          setFailed(null);
        })
        .catch((e: unknown) => {
          if (active) setFailed({ lesson, message: e instanceof Error ? e.message : String(e) });
        });
      return () => {
        active = false;
      };
      // `attempt` is Retry: a new callback reads the page again.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [lesson, valid, attempt]),
  );

  const current = page?.lesson === lesson;
  const viewLesson = page?.lesson ?? lesson;

  // Once per lesson, not on every focus: they take a moment and don't change with what the learner just did.
  useEffect(() => {
    if (!valid || !current || lineSet?.lesson === lesson) return;
    let active = true;
    getLessonLines(lessonPatterns(lesson), lesson)
      .then((lines) => {
        if (active) setLineSet({ lesson, lines });
      })
      .catch(() => {
        if (active) setLineSet({ lesson, lines: [] });
      });
    return () => {
      active = false;
    };
  }, [valid, current, lesson, lineSet?.lesson]);
  useEffect(() => {
    if (!valid || !current || part !== 'lines' || songSet?.lesson === lesson) return;
    let active = true;
    getSongPatternLines(
      lessonPatterns(lesson).map((p) => p.id),
      lesson,
    )
      .catch(() => [])
      .then((lines) => {
        if (active) setSongSet({ lesson, lines });
      });
    return () => {
      active = false;
    };
  }, [valid, current, part, lesson, songSet?.lesson]);

  const linesLoaded = lineSet?.lesson === viewLesson && songSet?.lesson === viewLesson;
  return {
    view: page,
    current,
    error: !current && failed?.lesson === lesson ? failed.message : null,
    retry: () => setAttempt((n) => n + 1),
    linesLoaded,
    lines: linesLoaded ? (lineSet?.lines ?? []) : [],
    songLines: linesLoaded ? (songSet?.lines ?? []) : [],
  };
}
