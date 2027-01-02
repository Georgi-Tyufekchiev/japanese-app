import { Fragment, useEffect, useRef, useState } from 'react';
import { create } from 'zustand';

import { searchKanji } from '@/services/db/queries';
import { searchWordsInGroup } from '@/services/db/words';
import { NO_WORD_FILTERS } from '@/types/words';
import { GRAMMAR_PATTERNS } from '@/utils/grammarPatterns';
import { stripRuby } from '@/utils/ruby';

import { readLists } from './lists/order';
import { useTheme } from '../ui/theme';
import { findActions, type PaletteAction } from './actions';
import { isSearchKey, keptFromPage } from './CommandPaletteKeys';
import { useKeysPanel } from './KeysPanel';
import { giveBackFocus } from './opener';
import { navigate, type NavTarget } from './nav';
import { useRoundRequest } from './review/roundRequest';
import { SECTIONS, sectionFromHash } from './sections';
import { trail } from './trail';

export type Result =
  | { kind: 'action'; action: PaletteAction }
  | { kind: 'breakdown'; text: string }
  | { kind: 'section'; id: (typeof SECTIONS)[number]['id']; label: string }
  | { kind: 'journey'; label: string; ja: string; target: Extract<NavTarget, { section: 'journey' }> }
  | { kind: 'kanji'; literal: string; meaning: string }
  | { kind: 'word'; id: number; word: string; reading: string; meaning: string }
  | { kind: 'list'; id: number; name: string }
  | { kind: 'grammar'; id: string; title: string; meaning: string };

const JAPANESE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
/** Long Japanese input is a sentence to break down, not a word to look up. */
const SENTENCE_LENGTH = 6;
const MAX_INPUT = 500;

/** Grammar patterns shown at most. */
const PATTERNS_SHOWN = 4;

/**
 * Grammar patterns for a query: Japanese finds the pattern's own text (てもいい, は; "〜" and the English after "—"
 * left out), English a word starting the title or meaning (must, potential, if).
 */
export function findPatterns(query: string): { id: string; title: string; meaning: string }[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const japanese = JAPANESE.test(q);
  const startsWord = new RegExp(`(^|[^a-z])${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
  return GRAMMAR_PATTERNS.filter((p) => {
    if (japanese) {
      const forms = p.title.split(' — ')[0].replace(/〜/g, '').split(' / ');
      return forms.some((form) => form === q || (Array.from(q).length > 1 && form.includes(q)));
    }
    return q.length >= 2 && startsWord.test(stripRuby(`${p.title} ${p.meaning}`).toLowerCase());
  })
    .slice(0, PATTERNS_SHOWN)
    .map((p) => ({ id: p.id, title: stripRuby(p.title), meaning: stripRuby(p.meaning) }));
}

type JourneyTarget = Extract<NavTarget, { section: 'journey' }>;

/** What Ctrl+K can open in the journey besides the section: the words that find it, its label and where it goes. */
const JOURNEY_ENTRIES: { words: string[]; label: string; ja: string; target: JourneyTarget }[] = [
  { words: ['stamp', 'postcard', 'book', 'goshuin'], label: 'Stamp book', ja: '御朱印帳', target: { section: 'journey', panel: 'book' } },
  { words: ['gift', 'souvenir', 'omiyage'], label: 'Souvenirs Tama brought home', ja: 'お土産', target: { section: 'journey', panel: 'gifts' } },
  { words: ['road', 'tokaido', 'journey', 'station'], label: 'The road, where Tama is', ja: '東海道', target: { section: 'journey', place: 'road' } },
  { words: ['tama', 'cat', 'yuki', 'dog'], label: 'Tama and Yuki', ja: '猫と犬', target: { section: 'journey', place: 'road' } },
];

/**
 * The palette's results for `text`, in the order shown. Nothing typed lists the actions, then the sections; a query
 * lists the sections it names first, then the actions, then what the dictionary finds. `inRound`: a round is running,
 * so no round is offered.
 */
export async function find(text: string, options: { inRound?: boolean } = {}): Promise<Result[]> {
  const query = text.trim();
  const actions: Result[] = findActions(query, options).map((action) => ({ kind: 'action', action }));
  const sections: Result[] = SECTIONS.filter((s) => [s.label, ...(s.aliases ?? [])].some((name) => name.toLowerCase().startsWith(query.toLowerCase()))).map((s) => ({
    kind: 'section',
    id: s.id,
    label: s.label,
  }));
  // Places and panels in the journey (docs/journey.md): "stamp", "gift", "road", "tama" …
  const journey: Result[] = JOURNEY_ENTRIES.filter((e) => e.words.some((w) => query.length >= 2 && w.startsWith(query.toLowerCase()))).map((e) => ({
    kind: 'journey',
    label: e.label,
    ja: e.ja,
    target: e.target,
  }));
  if (!query) return [...actions, ...sections];
  const japanese = JAPANESE.test(query);
  const sentence: Result[] = japanese ? [{ kind: 'breakdown', text: query }] : [];
  const [kanji, words, lists] = await Promise.all([searchKanji(query, 6), searchWordsInGroup(query, NO_WORD_FILTERS, 8), readLists()]);
  const kanjiResults = kanji.map((k): Result => ({ kind: 'kanji', literal: k.literal, meaning: k.meanings.slice(0, 2).join(', ') }));
  const wordResults = words.map((w): Result => ({ kind: 'word', id: w.id, word: w.word, reading: w.reading, meaning: w.meaning }));
  // One kanji is looked up as a kanji; anything longer is more likely a word.
  const single = Array.from(query).length === 1;
  const grammar = findPatterns(query).map((p): Result => ({ kind: 'grammar', ...p }));
  const found: Result[] = [
    ...grammar,
    ...(single ? [...kanjiResults, ...wordResults] : [...wordResults, ...kanjiResults]),
    ...lists
      .filter((l) => l.name.toLowerCase().includes(query.toLowerCase()))
      .map((l): Result => ({ kind: 'list', id: l.id, name: l.name })),
  ];
  // A sentence first; a short word's dictionary results before "break it down".
  return Array.from(query).length >= SENTENCE_LENGTH
    ? [...sentence, ...sections, ...actions, ...journey, ...found]
    : [...sections, ...actions, ...journey, ...found, ...sentence];
}

/** Runs an action: a round is asked of Today or Practice (the page that holds the queues), the rest is done here. */
function run(action: PaletteAction): void {
  const { target } = action;
  switch (target.kind) {
    case 'round': {
      useRoundRequest.getState().ask(target.round, action.what);
      const section = sectionFromHash(window.location.hash);
      if (section !== 'today' && section !== 'practice') trail.goSection('today');
      return;
    }
    case 'page':
      window.open(target.href, '_blank');
      return;
    case 'theme':
      useTheme.getState().choose(target.choice);
      return;
    case 'keys':
      useKeysPanel.setState({ shown: true });
      return;
  }
}

function open(result: Result): void {
  switch (result.kind) {
    case 'action':
      return run(result.action);
    case 'breakdown':
      return navigate({ section: 'breakdown', text: result.text });
    case 'section':
      trail.goSection(result.id);
      return;
    case 'journey':
      return navigate(result.target);
    case 'kanji':
      return navigate({ section: 'kanji', literal: result.literal });
    case 'word':
      return navigate({ section: 'words', wordId: result.id });
    case 'list':
      return navigate({ section: 'lists', listId: result.id });
    case 'grammar':
      return navigate({ section: 'grammar', patternId: result.id });
  }
}

/** The heading an empty palette puts over a row: the actions it can run, the places it can go. */
const groupOf = (result: Result): string => (result.kind === 'action' ? 'Actions' : 'Go to');

/** Whether a round (flashcards, writing, a drill) is running: Today and Practice are not there to start another. */
const roundRunning = () => document.documentElement.dataset.session !== undefined;

/** Whether the search is up, and what had the focus when it opened: Ctrl+K and the rail's Search button alike. */
export const usePalette = create<{ shown: boolean; opener: Element | null; toggle: () => void; dismiss: () => void; close: () => void }>((set, get) => ({
  shown: false,
  opener: null,
  toggle: () => {
    if (get().shown) return get().dismiss();
    // The practice sheet fills the window and has the keys: a search under it could not be seen.
    if (typeof document !== 'undefined' && document.querySelector('.practice-sheet')) return;
    // One layer at a time: the keys card would lie over the search.
    useKeysPanel.getState().close();
    set({ shown: true, opener: typeof document === 'undefined' ? null : document.activeElement });
  },
  /** Closed without going anywhere: the focus goes back to what opened it. */
  dismiss: () => {
    const { opener } = get();
    set({ shown: false, opener: null });
    giveBackFocus(opener);
  },
  /** Closed because a result goes somewhere else. */
  close: () => set({ shown: false, opener: null }),
}));

/**
 * Ctrl+K from anywhere in Study (docs/pc-reader.md 4.9, 7.5): one search over the sections, grammar, kanji, words and
 * lists (the same search as KanjiApp) and the actions it can run (start a round, open Local video or the Text reader,
 * the theme, the keys), opening the result in its section; pasted Japanese opens its breakdown. Ctrl+K again closes it.
 */
export function CommandPalette() {
  const { shown, toggle, dismiss, close } = usePalette();
  const [text, setText] = useState('');
  const [results, setResults] = useState<Result[]>([]);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const theme = useTheme((s) => s.choice);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (isSearchKey(event)) {
        event.preventDefault();
        toggle();
        setText('');
        setActive(0);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggle]);

  // While it is up the page under it gets no key, even when the field has lost the focus; Esc closes it alone.
  useEffect(() => {
    if (!shown) return;
    const onKey = (event: KeyboardEvent) => {
      if (!keptFromPage(event) || (event.target === input.current && event.key !== 'Escape')) return;
      event.stopImmediatePropagation();
      // Esc while a Japanese word is being composed cancels the composing, not the search.
      if (event.key === 'Escape' && !event.isComposing) dismiss();
      // Tab stays in the field.
      if (event.key === 'Tab') event.preventDefault();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [shown, dismiss]);

  // Each opening starts empty, whichever way it was opened.
  useEffect(() => {
    if (!shown) return;
    setText('');
    setActive(0);
  }, [shown]);

  useEffect(() => {
    if (shown) input.current?.focus();
  }, [shown]);

  useEffect(() => {
    if (!shown) return;
    let current = true;
    // An empty palette lists at once; typing waits a moment for the dictionary.
    const timer = setTimeout(
      () => {
        find(text, { inRound: roundRunning() }).then(
          (found) => {
            if (!current) return;
            setResults(found);
            setActive(0);
          },
          () => current && setResults([]),
        );
      },
      text.trim() ? 120 : 0,
    );
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [text, shown]);

  // The chosen row stays in view while the arrows walk a long list (the first row shows its heading too).
  useEffect(() => {
    if (!shown) return;
    if (active === 0) list.current?.scrollTo({ top: 0 });
    else document.getElementById(`palette-option-${active}`)?.scrollIntoView({ block: 'nearest' });
  }, [active, shown, results]);

  if (!shown) return null;
  const choose = (result: Result | undefined) => {
    if (!result) return;
    // No focus to give back: the result opens another page, a pane or a round.
    close();
    open(result);
  };
  const headings = text.trim() === '';

  return (
    <div
      className="palette-backdrop"
      onMouseDown={(e) => {
        // Without this the press would move the focus to the page after it was given back.
        e.preventDefault();
        dismiss();
      }}
    >
      <div className="palette" role="dialog" aria-label="Search everything" onMouseDown={(e) => e.stopPropagation()}>
        <input
          ref={input}
          className="palette-input"
          role="combobox"
          aria-expanded
          aria-controls="palette-results"
          aria-activedescendant={results.length > 0 ? `palette-option-${active}` : undefined}
          aria-autocomplete="list"
          placeholder="Search, paste a sentence, or run an action (start, theme, video)"
          value={text}
          maxLength={MAX_INPUT}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            // Keys typed here are for the palette only, not the section underneath (Esc would close its pane).
            e.stopPropagation();
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActive((a) => Math.min(results.length - 1, a + 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActive((a) => Math.max(0, a - 1));
            } else if (e.key === 'Enter' && !e.nativeEvent.isComposing) choose(results[active]);
          }}
        />
        <ul id="palette-results" ref={list} className="palette-results" role="listbox" aria-label="Results">
          {results.map((result, index) => (
            <Fragment key={`${result.kind}:${index}`}>
              {headings && (index === 0 || groupOf(results[index - 1]) !== groupOf(result)) && (
                <li role="presentation" className="palette-group">
                  {groupOf(result)}
                </li>
              )}
              <li
                id={`palette-option-${index}`}
                role="option"
                aria-selected={index === active}
                className={index === active ? 'on' : ''}
                // Mouse move, not enter: a list that scrolls under a resting pointer must not take the choice from the keys.
                onMouseMove={() => index !== active && setActive(index)}
                onClick={() => choose(result)}
              >
                <ResultRow result={result} theme={theme} grouped={headings} />
              </li>
            </Fragment>
          ))}
          {text.trim() && results.length === 0 && (
            <li className="palette-empty" role="presentation">
              <strong>Nothing found for “{text.trim()}”.</strong> Try a kanji, a word in Japanese or English, a grammar pattern, a list, or an
              action such as “start” or “theme”.
            </li>
          )}
        </ul>
        <p className="palette-hint muted">↑↓ choose · Enter open or run · Esc close</p>
      </div>
    </div>
  );
}

/** A quiet line over the page for an action that could not start (nothing due, no kanji yet); it goes by itself. */
export function ActionNotice() {
  const notice = useRoundRequest((s) => s.notice);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => useRoundRequest.getState().say(null), 5000);
    return () => clearTimeout(timer);
  }, [notice]);
  return notice ? (
    <p className="action-notice" role="status">
      {notice}
    </p>
  ) : null;
}

/** `grouped`: a heading already says Actions or Go to, so the row does not say it again. */
function ResultRow({ result, theme, grouped }: { result: Result; theme: string; grouped: boolean }) {
  switch (result.kind) {
    case 'action':
      return (
        <>
          {!grouped && <span className="palette-kind">Action</span>}
          <span className="palette-main">{result.action.label}</span>
          <span className="muted">{result.action.detail}</span>
          {result.action.target.kind === 'theme' && result.action.target.choice === theme && <span className="palette-aside">now</span>}
        </>
      );
    case 'breakdown':
      return (
        <>
          <span className="palette-kind">Break down</span>
          <span lang="ja" className="palette-main">
            {result.text}
          </span>
        </>
      );
    case 'section':
      return (
        <>
          {!grouped && <span className="palette-kind">Go to</span>}
          <span className="palette-main">{result.label}</span>
        </>
      );
    case 'journey':
      return (
        <>
          <span className="palette-kind">Journey</span>
          <span className="palette-main">
            <span lang="ja">{result.ja}</span> {result.label}
          </span>
        </>
      );
    case 'kanji':
      return (
        <>
          <span className="palette-kind">Kanji</span>
          <span lang="ja" className="palette-main kanji">
            {result.literal}
          </span>
          <span className="muted">{result.meaning}</span>
        </>
      );
    case 'word':
      return (
        <>
          <span className="palette-kind">Word</span>
          <span lang="ja" className="palette-main">
            {result.word}
          </span>
          <span lang="ja" className="muted">
            {result.reading}
          </span>
          <span className="muted">{result.meaning}</span>
        </>
      );
    case 'list':
      return (
        <>
          <span className="palette-kind">List</span>
          <span className="palette-main">{result.name}</span>
        </>
      );
    case 'grammar':
      return (
        <>
          <span className="palette-kind">Grammar</span>
          <span lang="ja" className="palette-main">
            {result.title}
          </span>
          <span className="muted">{result.meaning}</span>
        </>
      );
  }
}
