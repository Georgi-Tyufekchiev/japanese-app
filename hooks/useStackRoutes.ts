import { useSegments, type Href } from 'expo-router';
import { useMemo } from 'react';

/**
 * Where a pattern, word, sentence breakdown or add-to-list sheet opens: in the tab stack the learner is in, so a tap
 * never jumps tabs (the Words and Lessons stacks each hold these pages; a pattern's page lives in Lessons and is also
 * re-exported in Words). Anywhere else (a session, a sheet over another tab) it is the Words tab, as before.
 * `stack: 'lessons'` is for a screen outside both stacks that wants them (Today's grammar reminder opens its pattern in Lessons).
 */
export function useStackRoutes(stack?: 'lessons') {
  // Widened: without the generated route types (CI), useSegments() is typed as a one-element tuple.
  const segments: readonly string[] = useSegments();
  const segment = segments[1];
  const inLessons = stack === 'lessons' || segment === 'lessons';
  const inWords = segment === 'words';
  return useMemo(
    () => ({
      /**
       * The kanji page and what it opens. Inside the Words stack (a list's kanji) they stay there, so Back returns to the
       * list; elsewhere they are the Kanji tab's own pages, as before.
       */
      kanji: {
        page: (literal: string): Href =>
          inWords
            ? { pathname: '/words/kanji/[literal]', params: { literal } }
            : { pathname: '/kanji/[literal]', params: { literal } },
        compare: (a: string, b: string): Href =>
          inWords
            ? { pathname: '/words/kanji/compare', params: { a, b } }
            : { pathname: '/kanji/compare', params: { a, b } },
        sentence: (params: { kanjiId: string; literal: string; sentenceId?: string }): Href =>
          inWords ? { pathname: '/words/kanji/sentence', params } : { pathname: '/kanji/sentence', params },
        addToList: (id: string, label: string): Href =>
          inWords
            ? { pathname: '/words/kanji/add-to-list', params: { kind: 'kanji', id, label } }
            : { pathname: '/kanji/add-to-list', params: { kind: 'kanji', id, label } },
        word: (id: number): Href =>
          inWords
            ? { pathname: '/words/[id]', params: { id: String(id) } }
            : { pathname: '/kanji/word/[id]', params: { id: String(id) } },
        list: (id: number): Href => ({ pathname: '/words/lists/[id]', params: { id: String(id) } }),
        /** A list is in the Words stack: from the Kanji tab it needs `withAnchor`, from inside the stack it does not. */
        inWords,
      },
      /** `GrammarSheet`'s target and the pattern page's Previous / Next. */
      pattern: (id: string): Href =>
        inLessons
          ? { pathname: '/lessons/grammar/[id]', params: { id } }
          : { pathname: '/words/grammar/[id]', params: { id } },
      word: (id: number, siblings?: string): Href => {
        const params = siblings ? { id: String(id), siblings } : { id: String(id) };
        return inLessons ? { pathname: '/lessons/word/[id]', params } : { pathname: '/words/[id]', params };
      },
      breakdown: (text?: string): Href => {
        const params = text === undefined ? undefined : { text };
        return inLessons ? { pathname: '/lessons/breakdown', params } : { pathname: '/words/breakdown', params };
      },
      addToList: (id: number, label: string): Href => {
        const params = { id: String(id), label };
        return inLessons ? { pathname: '/lessons/add-to-list', params } : { pathname: '/words/add-to-list', params };
      },
    }),
    [inLessons, inWords],
  );
}
