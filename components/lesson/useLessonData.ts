import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { getLessonLines, getLessonPage, type LessonLine, type LessonPage } from '@/services/db';
import { getLineStamps, type LineStamps } from '@/services/db/lineStamps';
import { getSongPatternLines } from '@/services/db/songPatternLines';
import { useDataRevision } from '@/store/dataRevision';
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
  /** Both kinds of line of `view`'s lesson are in, or could not be read. */
  linesLoaded: boolean;
  lines: LessonLine[];
  songLines: SongPatternLine[];
  /** The last read of the notes', saved and corpus lines, and of the songs' lines, failed. */
  linesFailed: LineKinds;
  /** A kind with nothing to show is being read again after a failure. */
  linesRetrying: boolean;
  retryLines: () => void;
}

export interface LineKinds {
  lines: boolean;
  songs: boolean;
}

interface LineSet<T> {
  lesson: number;
  /** What was last read; null when nothing could be yet. */
  lines: T[] | null;
  failed: boolean;
}

/**
 * One kind of a lesson's lines: read when first wanted, then again only when `check` moves and the tables it comes from
 * changed since (`getLineStamps`). What is on screen stays while it is read again, and when that fails.
 */
function useLineSet<T>(
  enabled: boolean,
  lesson: number,
  check: string,
  kind: keyof LineStamps,
  load: (lesson: number) => Promise<T[]>,
) {
  const [set, setSet] = useState<LineSet<T> | null>(null);
  // The read last asked for (lesson and fingerprint), and its number: an older one's answer is dropped.
  const asked = useRef<string | null>(null);
  const request = useRef(0);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    // Without a fingerprint the lines are read anyway.
    const stamp = async () => (await getLineStamps())[kind];
    void stamp()
      .catch(() => null)
      .then((value) => {
        if (!active) return;
        const key = `${lesson}:${value}`;
        if (value !== null && asked.current === key) return;
        asked.current = key;
        const id = ++request.current;
        load(lesson).then(
          (lines) => {
            if (request.current === id) setSet({ lesson, lines, failed: false });
          },
          () => {
            if (request.current !== id) return;
            asked.current = null;
            setSet((old) => ({ lesson, lines: old?.lesson === lesson ? old.lines : null, failed: true }));
          },
        );
      });
    return () => {
      active = false;
    };
  }, [enabled, lesson, check, kind, load]);

  const retry = () => {
    if (!set?.failed) return;
    asked.current = null;
    setSet({ ...set, failed: false });
  };
  return { set, retry };
}

const loadLines = (lesson: number) => getLessonLines(lessonPatterns(lesson), lesson);
const loadSongLines = (lesson: number) =>
  getSongPatternLines(
    lessonPatterns(lesson).map((p) => p.id),
    lesson,
  );

/**
 * A lesson's page in the order it can be shown: the page first (again on each focus), its lines after (the corpus is
 * searched per pattern), and the lines from the learner's songs only once Lines is open. `lesson` must be 1-50.
 */
export function useLessonData(lesson: number, part: LessonPagePart, valid: boolean): LessonData {
  const [page, setPage] = useState<LessonPage | null>(null);
  const [failed, setFailed] = useState<{ lesson: number; message: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [focus, setFocus] = useState(0);
  const [lineAttempt, setLineAttempt] = useState(0);
  // A sync, a restore or a merged file under the open page.
  const revision = useDataRevision((s) => s.revision);

  useFocusEffect(
    useCallback(() => {
      setFocus((n) => n + 1);
    }, []),
  );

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
      // `attempt` is Retry, `revision` new data: a new callback reads the page again.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [lesson, valid, attempt, revision]),
  );

  const current = page?.lesson === lesson;
  const viewLesson = page?.lesson ?? lesson;

  const check = `${focus}:${revision}:${lineAttempt}`;
  const saved = useLineSet(valid && current, lesson, check, 'saved', loadLines);
  const songs = useLineSet(valid && current && part === 'lines', lesson, check, 'songs', loadSongLines);

  const savedSet = saved.set?.lesson === viewLesson ? saved.set : null;
  const songSet = songs.set?.lesson === viewLesson ? songs.set : null;
  const linesLoaded = savedSet !== null && songSet !== null;
  return {
    view: page,
    current,
    error: !current && failed?.lesson === lesson ? failed.message : null,
    retry: () => setAttempt((n) => n + 1),
    linesLoaded,
    lines: linesLoaded ? (savedSet.lines ?? []) : [],
    songLines: linesLoaded ? (songSet.lines ?? []) : [],
    linesFailed: { lines: linesLoaded && savedSet.failed, songs: linesLoaded && songSet.failed },
    linesRetrying: linesLoaded && [savedSet, songSet].some((s) => s.lines === null && !s.failed),
    retryLines: () => {
      saved.retry();
      songs.retry();
      setLineAttempt((n) => n + 1);
    },
  };
}
