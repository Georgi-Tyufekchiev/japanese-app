import { useEffect, useRef, useState } from 'react';

import { getCustomLists, searchKanji, searchWords } from '@/services/db/queries';

import { navigate } from './nav';
import { SECTIONS } from './sections';

type Result =
  | { kind: 'breakdown'; text: string }
  | { kind: 'section'; id: (typeof SECTIONS)[number]['id']; label: string }
  | { kind: 'kanji'; literal: string; meaning: string }
  | { kind: 'word'; id: number; word: string; reading: string; meaning: string }
  | { kind: 'list'; id: number; name: string };

const JAPANESE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
/** Long Japanese input is a sentence to break down, not a word to look up. */
const SENTENCE_LENGTH = 6;
const MAX_INPUT = 500;

/** The palette's results for `text`, in the order shown. */
export async function find(text: string): Promise<Result[]> {
  const query = text.trim();
  const sections: Result[] = SECTIONS.filter((s) => s.label.toLowerCase().startsWith(query.toLowerCase())).map((s) => ({
    kind: 'section',
    id: s.id,
    label: s.label,
  }));
  if (!query) return sections;
  const japanese = JAPANESE.test(query);
  const sentence: Result[] = japanese ? [{ kind: 'breakdown', text: query }] : [];
  const [kanji, words, lists] = await Promise.all([searchKanji(query, 6), searchWords(query, 8), getCustomLists()]);
  const kanjiResults = kanji.map((k): Result => ({ kind: 'kanji', literal: k.literal, meaning: k.meanings.slice(0, 2).join(', ') }));
  const wordResults = words.map((w): Result => ({ kind: 'word', id: w.id, word: w.word, reading: w.reading, meaning: w.meaning }));
  // One kanji is looked up as a kanji; anything longer is more likely a word.
  const single = Array.from(query).length === 1;
  const found: Result[] = [
    ...(single ? [...kanjiResults, ...wordResults] : [...wordResults, ...kanjiResults]),
    ...lists
      .filter((l) => l.name.toLowerCase().includes(query.toLowerCase()))
      .map((l): Result => ({ kind: 'list', id: l.id, name: l.name })),
  ];
  // A sentence first; a short word's dictionary results before "break it down".
  return Array.from(query).length >= SENTENCE_LENGTH ? [...sentence, ...sections, ...found] : [...sections, ...found, ...sentence];
}

function open(result: Result): void {
  switch (result.kind) {
    case 'breakdown':
      return navigate({ section: 'breakdown', text: result.text });
    case 'section':
      window.location.hash = `/${result.id}`;
      return;
    case 'kanji':
      return navigate({ section: 'kanji', literal: result.literal });
    case 'word':
      return navigate({ section: 'words', wordId: result.id });
    case 'list':
      return navigate({ section: 'lists', listId: result.id });
  }
}

/**
 * Ctrl+K from anywhere in Study (docs/pc-reader.md 4.9): one search over the sections, kanji, words and lists (the
 * same search as KanjiApp), opening the result in its section; pasted Japanese opens its breakdown.
 */
export function CommandPalette() {
  const [shown, setShown] = useState(false);
  const [text, setText] = useState('');
  const [results, setResults] = useState<Result[]>([]);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey && !event.altKey && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setShown(true);
        setText('');
        setActive(0);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (shown) input.current?.focus();
  }, [shown]);

  useEffect(() => {
    if (!shown) return;
    let current = true;
    const timer = setTimeout(() => {
      find(text).then(
        (found) => {
          if (!current) return;
          setResults(found);
          setActive(0);
        },
        () => current && setResults([]),
      );
    }, 120);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [text, shown]);

  if (!shown) return null;
  const choose = (result: Result | undefined) => {
    if (!result) return;
    setShown(false);
    open(result);
  };

  return (
    <div className="palette-backdrop" onMouseDown={() => setShown(false)}>
      <div className="palette" role="dialog" aria-label="Search everything" onMouseDown={(e) => e.stopPropagation()}>
        <input
          ref={input}
          className="palette-input"
          placeholder="Search kanji, words, lists… or paste a sentence"
          value={text}
          maxLength={MAX_INPUT}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            // Keys typed here are for the palette only, not the section underneath (Esc would close its pane).
            e.stopPropagation();
            if (e.key === 'Escape') setShown(false);
            else if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActive((a) => Math.min(results.length - 1, a + 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActive((a) => Math.max(0, a - 1));
            } else if (e.key === 'Enter') choose(results[active]);
          }}
        />
        <ul className="palette-results" role="listbox">
          {results.map((result, index) => (
            <li
              key={`${result.kind}:${index}`}
              role="option"
              aria-selected={index === active}
              className={index === active ? 'on' : ''}
              onMouseEnter={() => setActive(index)}
              onClick={() => choose(result)}
            >
              <ResultRow result={result} />
            </li>
          ))}
          {text.trim() && results.length === 0 && <li className="muted">Nothing found.</li>}
        </ul>
        <p className="palette-hint muted">
          ↑↓ choose · Enter open · Esc close
        </p>
      </div>
    </div>
  );
}

function ResultRow({ result }: { result: Result }) {
  switch (result.kind) {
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
          <span className="palette-kind">Go to</span>
          <span className="palette-main">{result.label}</span>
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
  }
}
