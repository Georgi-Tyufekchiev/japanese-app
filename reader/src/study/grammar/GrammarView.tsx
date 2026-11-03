import { useEffect, useMemo, useState } from 'react';

import { getPatternExamples, getPatternInHistory, type PatternExample } from '@/services/db/grammar';
import { GRAMMAR_PATTERNS, getPattern, PATTERN_LEVELS, type GrammarPattern, type PatternLevel } from '@/utils/grammarPatterns';
import { parseRubyText } from '@/utils/ruby';

import { speakJapanese } from '../../speech';
import { RubyText } from '../../ui/RubyText';
import { SpeakButton } from '../../ui/SpeakButton';
import { navigate, useNavTarget } from '../nav';
import { Kosoado } from './Kosoado';
import { NumbersTables } from './NumbersTables';

type Tab = 'patterns' | 'kosoado' | 'numbers';

const TABS: { id: Tab; label: string }[] = [
  { id: 'patterns', label: 'Patterns' },
  { id: 'kosoado', label: 'こそあど' },
  { id: 'numbers', label: 'Counters & numbers' },
];

/** A bracket-syntax example read aloud by its readings (私[わたし]は → わたしは), so the voice can't misread it. */
const readingText = (ruby: string) => parseRubyText(ruby).map((part) => part.reading ?? part.text).join('');

/**
 * Grammar (KanjiApp's grammar, こそあど and counters pages in one section, docs/pc-reader.md 4.9): the patterns as a
 * list grouped by topic with the chosen one beside it, its corpus examples checked by the breakdown and the
 * learner's own sentences that use it.
 */
export function GrammarView() {
  const [tab, setTab] = useState<Tab>('patterns');
  const [selected, setSelected] = useState<string>(GRAMMAR_PATTERNS[0].id);
  useNavTarget('grammar', (target) => {
    setTab('patterns');
    setSelected(target.patternId);
  });

  return (
    <div className="view grammar">
      <header className="view-header grammar-header">
        <h1>Grammar</h1>
        <div className="segmented" role="tablist" aria-label="Grammar pages">
          {TABS.map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'on' : undefined} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </div>
      </header>
      {tab === 'patterns' && <Patterns selected={selected} onSelect={setSelected} />}
      {tab === 'kosoado' && <Kosoado />}
      {tab === 'numbers' && <NumbersTables onQuiz={() => (window.location.hash = '/review')} />}
    </div>
  );
}

function Patterns({ selected, onSelect }: { selected: string; onSelect: (id: string) => void }) {
  const [query, setQuery] = useState('');
  const [levels, setLevels] = useState<PatternLevel[]>([...PATTERN_LEVELS]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return GRAMMAR_PATTERNS.filter(
      (p) =>
        levels.includes(p.level) &&
        (!q || [p.title, p.meaning, p.formation, p.group, ...p.search].some((text) => text.toLowerCase().includes(q))),
    );
  }, [query, levels]);
  const groups = useMemo(() => {
    const map = new Map<string, GrammarPattern[]>();
    for (const p of shown) map.set(`N${p.level} · ${p.group}`, [...(map.get(`N${p.level} · ${p.group}`) ?? []), p]);
    return [...map.entries()];
  }, [shown]);
  const pattern = getPattern(selected) ?? GRAMMAR_PATTERNS[0];

  // ↑ / ↓ move through the patterns shown, as in a file list.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select') || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return;
      const index = shown.findIndex((p) => p.id === selected);
      const next = shown[index + (event.key === 'ArrowDown' ? 1 : -1)];
      if (!next) return;
      event.preventDefault();
      onSelect(next.id);
      document.getElementById(`pattern-${next.id}`)?.scrollIntoView({ block: 'nearest' });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [shown, selected, onSelect]);

  return (
    <div className="grammar-layout">
      <aside className="card grammar-index">
        <input
          className="search"
          type="search"
          placeholder="Search: たい, past, can…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search grammar patterns"
        />
        <div className="grammar-levels">
          {PATTERN_LEVELS.map((level) => (
            <button
              key={level}
              className={`toggle-chip${levels.includes(level) ? ' on' : ''}`}
              aria-pressed={levels.includes(level)}
              onClick={() => setLevels((ls) => (ls.includes(level) ? (ls.length > 1 ? ls.filter((l) => l !== level) : ls) : [...ls, level]))}
            >
              N{level}
            </button>
          ))}
          <span className="muted">{shown.length} patterns</span>
        </div>
        <div className="grammar-list">
          {groups.map(([group, patterns]) => (
            <div key={group}>
              <p className="section-title grammar-group">{group}</p>
              {patterns.map((p) => (
                <button
                  key={p.id}
                  id={`pattern-${p.id}`}
                  className={`grammar-row${p.id === pattern.id ? ' active' : ''}`}
                  onClick={() => onSelect(p.id)}
                >
                  <span lang="ja" className="grammar-row-title">
                    {p.title}
                  </span>
                  <span className="muted">{p.meaning}</span>
                </button>
              ))}
            </div>
          ))}
          {groups.length === 0 && <p className="muted">No pattern matches.</p>}
        </div>
      </aside>
      <PatternPane key={pattern.id} pattern={pattern} />
    </div>
  );
}

function PatternPane({ pattern }: { pattern: GrammarPattern }) {
  const [examples, setExamples] = useState<PatternExample[] | null>(null);
  const [mine, setMine] = useState<PatternExample[]>([]);
  useEffect(() => {
    let active = true;
    void Promise.all([getPatternExamples(pattern, 6), getPatternInHistory(pattern, 5)]).then(([corpus, own]) => {
      if (!active) return;
      setExamples(corpus);
      setMine(own);
    });
    return () => {
      active = false;
    };
  }, [pattern]);

  return (
    <article className="card grammar-pane">
      <header className="grammar-pane-head">
        <span className="chip" style={{ background: `var(--jlpt-${pattern.level})` }}>
          N{pattern.level}
        </span>
        {pattern.mnn !== null && <span className="chip">MNN {pattern.mnn}</span>}
        <span className="muted">{pattern.group}</span>
      </header>
      <h2 className="grammar-title" lang="ja">
        {pattern.title}
      </h2>
      <p className="grammar-meaning">{pattern.meaning}</p>
      <div className="grammar-facts">
        <div>
          <p className="section-title">How it's built</p>
          <p className="grammar-formation" lang="ja">
            {pattern.formation}
          </p>
        </div>
        <div>
          <p className="section-title">Keep in mind</p>
          <ul className="grammar-points">
            {pattern.points.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
          <p className="muted">{pattern.note}</p>
        </div>
      </div>
      <div className="grammar-example">
        <p className="grammar-example-ja" lang="ja">
          <RubyText text={pattern.example.ja} />
          <SpeakButton text={readingText(pattern.example.ja)} />
        </p>
        <p className="muted">{pattern.example.en}</p>
      </div>
      <ExampleList title="In the example sentences" examples={examples} empty="No checked example in the corpus yet." />
      {mine.length > 0 && <ExampleList title="In your own sentences" examples={mine} empty="" />}
    </article>
  );
}

function ExampleList({ title, examples, empty }: { title: string; examples: PatternExample[] | null; empty: string }) {
  return (
    <section className="grammar-examples">
      <p className="section-title">{title}</p>
      {examples === null ? (
        <p className="muted">Finding sentences that really use it…</p>
      ) : examples.length === 0 ? (
        <p className="muted">{empty}</p>
      ) : (
        <ul>
          {examples.map((example) => {
            const text = example.breakdown.pieces.map((p) => p.text).join('');
            const marked = new Set(example.highlight);
            return (
              <li key={text}>
                <p className="grammar-sentence" lang="ja">
                  {example.breakdown.pieces.map((piece, i) =>
                    piece.kind === 'punctuation' ? (
                      <span key={piece.start}>{piece.text}</span>
                    ) : (
                      <RubyText key={piece.start} segments={piece.furigana} className={marked.has(i) ? 'pattern-mark' : undefined} />
                    ),
                  )}
                  <button className="speak-inline link" title="Hear it" onClick={() => void speakJapanese(text)}>
                    ▶
                  </button>
                  <button className="link" onClick={() => navigate({ section: 'breakdown', text })}>
                    Break it down
                  </button>
                </p>
                {example.english && <p className="muted">{example.english}</p>}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
