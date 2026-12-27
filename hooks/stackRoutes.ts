import type { Href } from 'expo-router';

/**
 * Where shared pages open, so Back always returns to the page they were opened from (docs/navigation-redesign.md 3.1).
 * A tab's stack that holds the page keeps it. Everything else opens as `over`: a copy of the page in the root stack, on
 * top of whatever is showing (Today, Review, Settings, a postcard, another tab's page). Never push a page into another
 * tab's stack: its Back would land on that tab's first page.
 */
export type StackName = 'words' | 'lessons' | 'kanji' | 'over';

/** The stack the learner is in, from the router's segments. */
export function stackOfSegments(segments: readonly string[]): StackName {
  const tab = segments[0] === '(tabs)' ? segments[1] : undefined;
  return tab === 'words' || tab === 'lessons' || tab === 'kanji' ? tab : 'over';
}

/** The kanji page's folder in each stack. */
const KANJI = { words: '/words/kanji', lessons: '/lessons/kanji', kanji: '/kanji', over: '/over/kanji' } as const;

export function stackRoutes(stack: StackName) {
  const inWords = stack === 'words';
  const inLessons = stack === 'lessons';
  const kanji = KANJI[stack];
  return {
    /** The kanji page and what it opens. */
    kanji: {
      page: (literal: string): Href => ({ pathname: `${kanji}/[literal]`, params: { literal } }) as Href,
      compare: (a: string, b: string): Href => ({ pathname: `${kanji}/compare`, params: { a, b } }) as Href,
      sentence: (params: { kanjiId: string; literal: string; sentenceId?: string }): Href =>
        ({ pathname: `${kanji}/sentence`, params }) as Href,
      addToList: (id: string, label: string): Href =>
        ({ pathname: `${kanji}/add-to-list`, params: { kind: 'kanji', id, label } }) as Href,
      /** A word of the kanji: a sheet over the page in the Kanji tab, a page elsewhere. */
      word: (id: number): Href =>
        stack === 'kanji' ? { pathname: '/kanji/word/[id]', params: { id: String(id) } } : stackRoutes(stack).word(id),
    },
    word: (id: number, siblings?: string): Href => {
      const params = siblings ? { id: String(id), siblings } : { id: String(id) };
      if (inWords) return { pathname: '/words/[id]', params };
      return inLessons ? { pathname: '/lessons/word/[id]', params } : { pathname: '/over/word/[id]', params };
    },
    addToList: (id: number, label: string): Href => {
      const params = { id: String(id), label };
      if (inWords) return { pathname: '/words/add-to-list', params };
      return inLessons ? { pathname: '/lessons/add-to-list', params } : { pathname: '/over/add-to-list', params };
    },
    breakdown: (text?: string): Href => {
      const params = text === undefined ? undefined : { text };
      if (inWords) return { pathname: '/words/breakdown', params };
      return inLessons ? { pathname: '/lessons/breakdown', params } : { pathname: '/over/breakdown', params };
    },
    /** A grammar pattern's page (`GrammarSheet`'s target, and the page's Previous / Next). */
    pattern: (id: string): Href => {
      if (inWords) return { pathname: '/words/grammar/[id]', params: { id } };
      return inLessons ? { pathname: '/lessons/grammar/[id]', params: { id } } : { pathname: '/over/grammar/[id]', params: { id } };
    },
    grammarLevel: (level: string): Href =>
      inLessons
        ? { pathname: '/lessons/grammar/level/[level]', params: { level } }
        : { pathname: '/over/grammar/level/[level]', params: { level } },
    /** The Reference page, and one of its topic pages. */
    mistakes: (): Href => (inLessons ? '/lessons/mistakes' : '/over/mistakes'),
    references: (): Href => (inLessons ? '/lessons/reference' : '/over/reference'),
    reference: (page: { key: string; route: string }): Href =>
      inLessons ? (page.route as Href) : { pathname: '/over/reference/[key]', params: { key: page.key } },
    lesson: (n: number): Href =>
      inLessons
        ? { pathname: '/lessons/[n]', params: { n: String(n) } }
        : { pathname: '/over/lesson/[n]', params: { n: String(n) } },
    /** The Lists screen; `addLesson` opens its "Add course lists" at that lesson. */
    lists: (params?: { addLesson: string }): Href => {
      const pathname = inWords ? '/words/lists' : '/over/lists';
      return params ? { pathname, params } : pathname;
    },
    list: (id: number): Href =>
      inWords
        ? { pathname: '/words/lists/[id]', params: { id: String(id) } }
        : { pathname: '/over/lists/[id]', params: { id: String(id) } },
    pasteInto: (params: { listId: string; name: string }): Href =>
      inWords ? { pathname: '/words/lists/paste', params } : { pathname: '/over/lists/paste', params },
    photoWords: (params: Record<string, string> = {}): Href => {
      if (inWords) return { pathname: '/words/photo-words', params };
      return inLessons ? { pathname: '/lessons/photo-words', params } : { pathname: '/over/photo-words', params };
    },
    importWords: (): Href => (inWords ? '/words/import' : '/over/import'),
    myWords: (): Href => (inWords ? '/words/my-words' : '/over/my-words'),
    savedLines: (): Href => (inWords ? '/words/saved-lines' : '/over/saved-lines'),
    savedLine: (key: string): Href =>
      inWords ? { pathname: '/words/saved-line/[key]', params: { key } } : { pathname: '/over/saved-line/[key]', params: { key } },
    tricky: (): Href => (stack === 'kanji' ? '/kanji/trouble' : '/over/trouble'),
    /** Stats opened from another page; from the side panel it is a tab. */
    stats: (): Href => '/over/stats',
  };
}
