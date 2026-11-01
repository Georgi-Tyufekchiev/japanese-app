import { useEffect, useRef, useState } from 'react';

import { getCustomLists, searchKanji, searchWords } from '@/services/db/queries';
import { GRAMMAR_PATTERNS } from '@/utils/grammarPatterns';

import { navigate, type NavTarget } from './nav';
import { openShop } from './shop/shopUi';
import { SECTIONS } from './sections';

type Result =
  | { kind: 'breakdown'; text: string }
  | { kind: 'section'; id: (typeof SECTIONS)[number]['id']; label: string }
  | { kind: 'garden'; label: string; ja: string; target: Extract<NavTarget, { section: 'garden' }> }
  | { kind: 'shop' }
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
    return q.length >= 2 && startsWord.test(`${p.title} ${p.meaning}`.toLowerCase());
  })
    .slice(0, PATTERNS_SHOWN)
    .map((p) => ({ id: p.id, title: p.title, meaning: p.meaning }));
}

type GardenTarget = Extract<NavTarget, { section: 'garden' }>;

/** What Ctrl+K can open in the garden besides the section: the words that find it, its label and where it goes. */
const GARDEN_ENTRIES: { words: string[]; label: string; ja: string; target: GardenTarget }[] = [
  { words: ['stamp', 'postcard', 'book', 'goshuin'], label: 'Stamp book', ja: '御朱印帳', target: { section: 'garden', panel: 'book' } },
  { words: ['gift', 'souvenir', 'omiyage'], label: 'Gifts Tama brought home', ja: 'お土産', target: { section: 'garden', panel: 'gifts' } },
  { words: ['road', 'tokaido', 'journey', 'station'], label: 'The road, where Tama is', ja: '東海道', target: { section: 'garden', place: 'road' } },
  { words: ['gate', 'tama', 'cat'], label: 'The gate', ja: '門', target: { section: 'garden', place: 'gate' } },
  { words: ['pond', 'koi'], label: 'The pond and its koi', ja: '池', target: { section: 'garden', place: 'pond' } },
  { words: ['tree', 'hill', 'grove'], label: 'The kanji tree', ja: '丘', target: { section: 'garden', place: 'hill' } },
  { words: ['veranda', 'house', 'basket'], label: 'The veranda', ja: '縁側', target: { section: 'garden', place: 'veranda' } },
];

/** The palette's results for `text`, in the order shown. */
export async function find(text: string): Promise<Result[]> {
  const query = text.trim();
  const sections: Result[] = SECTIONS.filter((s) => s.label.toLowerCase().startsWith(query.toLowerCase())).map((s) => ({
    kind: 'section',
    id: s.id,
    label: s.label,
  }));
  // Places and panels in the garden (docs/pc-garden.md 0): "stamp", "gift", "road", "gate", "tama", "pond" …
  const garden: Result[] = GARDEN_ENTRIES.filter((e) => e.words.some((w) => query.length >= 2 && w.startsWith(query.toLowerCase()))).map((e) => ({
    kind: 'garden',
    label: e.label,
    ja: e.ja,
    target: e.target,
  }));
  if (!query) return sections;
  // The shop is not a section: it opens in the garden's side pane (docs/pc-shop.md 1).
  if ('shop'.startsWith(query.toLowerCase()) || '土産屋'.startsWith(query)) sections.push({ kind: 'shop' });
  const japanese = JAPANESE.test(query);
  const sentence: Result[] = japanese ? [{ kind: 'breakdown', text: query }] : [];
  const [kanji, words, lists] = await Promise.all([searchKanji(query, 6), searchWords(query, 8), getCustomLists()]);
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
  return Array.from(query).length >= SENTENCE_LENGTH ? [...sentence, ...sections, ...garden, ...found] : [...sections, ...garden, ...found, ...sentence];
}

function open(result: Result): void {
  switch (result.kind) {
    case 'breakdown':
      return navigate({ section: 'breakdown', text: result.text });
    case 'section':
      window.location.hash = `/${result.id}`;
      return;
    case 'garden':
      return navigate(result.target);
    case 'shop':
      return openShop();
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

/**
 * Ctrl+K from anywhere in Study (docs/pc-reader.md 4.9): one search over the sections, grammar, kanji, words and lists (the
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
    case 'garden':
      return (
        <>
          <span className="palette-kind">Garden</span>
          <span className="palette-main">
            <span lang="ja">{result.ja}</span> {result.label}
          </span>
        </>
      );
    case 'shop':
      return (
        <>
          <span className="palette-kind">Go to</span>
          <span className="palette-main">Shop</span>
          <span lang="ja" className="muted">
            土産屋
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
