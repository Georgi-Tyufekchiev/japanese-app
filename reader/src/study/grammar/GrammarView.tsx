import { useEffect, useMemo, useRef, useState } from 'react';

import { getPatternExamples, getPatternInHistory, type PatternExample } from '@/services/db/grammar';
import { diagramFor } from '@/utils/grammarDiagrams';
import { GRAMMAR_PATTERNS, getPattern, PATTERN_LEVELS, type GrammarPattern, type PatternLevel } from '@/utils/grammarPatterns';
import { stripRuby } from '@/utils/ruby';

import { readGrammarTally, rankGrammar, type GrammarRank, type GrammarTally } from '../../overlay/grammarTally';
import { RubyText } from '../../ui/RubyText';
import { SpeakButton } from '../../ui/SpeakButton';
import { useNavTarget } from '../nav';
import { Connectors } from './Connectors';
import { Endings } from './Endings';
import { ExampleList, readingText } from './ExampleList';
import { Giving } from './Giving';
import { GrammarDiagram } from './GrammarDiagram';
import { Kosoado } from './Kosoado';
import { NumbersTables } from './NumbersTables';
import { Particles } from './Particles';
import { Questions } from './Questions';
import { VerbForms } from './VerbForms';

type Tab = 'patterns' | 'particles' | 'questions' | 'connectors' | 'giving' | 'endings' | 'verbs' | 'kosoado' | 'numbers';

const TABS: { id: Tab; label: string }[] = [
  { id: 'patterns', label: 'Patterns' },
  { id: 'particles', label: 'Particles' },
  { id: 'questions', label: 'Making questions' },
  { id: 'connectors', label: 'Connectors' },
  { id: 'giving', label: 'Giving & receiving' },
  { id: 'endings', label: 'Sentence endings' },
  { id: 'verbs', label: 'Verb forms' },
  { id: 'kosoado', label: 'こそあど' },
  { id: 'numbers', label: 'Counters & numbers' },
];

/**
 * Grammar (KanjiApp's grammar, こそあど and counters pages in one section, docs/pc-reader.md 4.9): the patterns as a
 * list grouped by topic with the chosen one beside it, its corpus examples checked by the breakdown and the
 * learner's own sentences that use it.
 */
export function GrammarView() {
  const [tab, setTab] = useState<Tab>('patterns');
  const [selected, setSelected] = useState<string>(GRAMMAR_PATTERNS[0].id);
  useNavTarget('grammar', (target) => {
    if ('page' in target) {
      setTab(target.page);
      return;
    }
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
      {tab === 'particles' && <Particles />}
      {tab === 'questions' && <Questions />}
      {tab === 'connectors' && <Connectors />}
      {tab === 'giving' && <Giving />}
      {tab === 'endings' && <Endings />}
      {tab === 'verbs' && <VerbForms />}
      {tab === 'kosoado' && <Kosoado />}
      {tab === 'numbers' && <NumbersTables />}
    </div>
  );
}

type Order = 'topic' | 'videos';

const ORDERS: { id: Order; label: string }[] = [
  { id: 'topic', label: 'By topic' },
  { id: 'videos', label: 'From your videos' },
];

/** The patterns the learner has met in videos and songs or opened over one (the overlay's grammar tally), most met first. */
function useVideoRanks(active: boolean): Map<string, GrammarRank> | null {
  const [tally, setTally] = useState<GrammarTally | null>(null);
  useEffect(() => {
    if (!active) return;
    let current = true;
    void readGrammarTally().then((read) => current && setTally(read));
    return () => {
      current = false;
    };
  }, [active]);
  return useMemo(() => (tally ? new Map(rankGrammar(tally, (id) => getPattern(id) !== undefined).map((rank) => [rank.id, rank])) : null), [tally]);
}

function Patterns({ selected, onSelect }: { selected: string; onSelect: (id: string) => void }) {
  const [query, setQuery] = useState('');
  const [order, setOrder] = useState<Order>('topic');
  const ranks = useVideoRanks(order === 'videos');
  const [levels, setLevels] = useState<PatternLevel[]>([...PATTERN_LEVELS]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return GRAMMAR_PATTERNS.filter(
      (p) =>
        levels.includes(p.level) &&
        (!q || [p.title, p.meaning, p.formation, p.group, ...p.search].some((text) => stripRuby(text).toLowerCase().includes(q))),
    );
  }, [query, levels]);
  const groups = useMemo(() => {
    const map = new Map<string, GrammarPattern[]>();
    if (order === 'topic') for (const p of shown) map.set(`N${p.level} · ${p.group}`, [...(map.get(`N${p.level} · ${p.group}`) ?? []), p]);
    return [...map.entries()];
  }, [shown, order]);
  // "From your videos": a flat list, the most met first, with what the learner's own videos and songs showed.
  const ranked = useMemo(() => {
    const rows = shown.flatMap((p) => {
      const rank = ranks?.get(p.id);
      return rank ? [{ pattern: p, rank }] : [];
    });
    return rows.sort((a, b) => b.rank.met - a.rank.met || b.rank.opened - a.rank.opened || a.pattern.id.localeCompare(b.pattern.id));
  }, [shown, ranks]);
  const listed = order === 'videos' ? ranked.map((row) => row.pattern) : shown;
  const pattern = getPattern(selected) ?? GRAMMAR_PATTERNS[0];
  // Nothing met or opened yet: the list says so on its own, with no pattern beside it and no count.
  const nothingYet = order === 'videos' && ranks !== null && ranks.size === 0;

  // When the order, the levels or the search leave the chosen pattern out of the list, the first one in it is chosen.
  const selectedNow = useRef(selected);
  selectedNow.current = selected;
  useEffect(() => {
    if (listed.length > 0 && !listed.some((p) => p.id === selectedNow.current)) onSelect(listed[0].id);
  }, [listed, onSelect]);

  // ↑ / ↓ move through the patterns shown, as in a file list.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (event.shiftKey || event.ctrlKey || event.metaKey || event.altKey || target?.closest('input, textarea, select') || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return;
      const index = listed.findIndex((p) => p.id === selected);
      const next = listed[index + (event.key === 'ArrowDown' ? 1 : -1)];
      if (!next) return;
      event.preventDefault();
      onSelect(next.id);
      document.getElementById(`pattern-${next.id}`)?.scrollIntoView({ block: 'nearest' });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [listed, selected, onSelect]);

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
        <div className="segmented" role="group" aria-label="Order">
          {ORDERS.map((o) => (
            <button key={o.id} aria-pressed={order === o.id} className={order === o.id ? 'on' : undefined} onClick={() => setOrder(o.id)}>
              {o.label}
            </button>
          ))}
        </div>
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
          {!nothingYet && <span className="muted">{listed.length} patterns</span>}
        </div>
        <div className="grammar-list">
          {order === 'videos' &&
            ranked.map(({ pattern: p, rank }) => (
              <button
                key={p.id}
                id={`pattern-${p.id}`}
                className={`grammar-row grammar-row-met${p.id === pattern.id ? ' active' : ''}`}
                onClick={() => onSelect(p.id)}
              >
                <span className="grammar-row-top">
                  <span lang="ja" className="grammar-row-title">
                    {stripRuby(p.title)}
                  </span>
                  <span className="muted grammar-row-counts">
                    met {rank.met} · opened {rank.opened}
                  </span>
                </span>
                <span className="muted">
                  <RubyText text={`N${p.level}${p.mnn !== null ? ` · MNN ${p.mnn}` : ''} · ${p.meaning}`} />
                </span>
              </button>
            ))}
          {order === 'videos' && ranks && ranks.size === 0 && (
            <p className="muted grammar-empty">
              Nothing here yet. Patterns appear as the overlay reads the videos and songs you watch, and when you open one from a line's grammar
              row.
            </p>
          )}
          {order === 'videos' && ranks && ranks.size > 0 && ranked.length === 0 && <p className="muted grammar-empty">No pattern matches.</p>}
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
                    {stripRuby(p.title)}
                  </span>
                  <span className="muted">
                    <RubyText text={p.meaning} />
                  </span>
                </button>
              ))}
            </div>
          ))}
          {order === 'topic' && groups.length === 0 && <p className="muted">No pattern matches.</p>}
        </div>
      </aside>
      {!nothingYet && <PatternPane key={pattern.id} pattern={pattern} />}
    </div>
  );
}

function PatternPane({ pattern }: { pattern: GrammarPattern }) {
  const diagram = diagramFor(pattern.id);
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
        {stripRuby(pattern.title)}
      </h2>
      <p className="grammar-meaning">
        <RubyText text={pattern.meaning} />
      </p>
      <div className="grammar-facts">
        <div>
          <p className="section-title">How it's built</p>
          <p className="grammar-formation" lang="ja">
            <RubyText text={pattern.formation} />
          </p>
        </div>
        <div>
          <p className="section-title">Keep in mind</p>
          <ul className="grammar-points">
            {pattern.points.map((point) => (
              <li key={point}>
                <RubyText text={point} />
              </li>
            ))}
          </ul>
          {pattern.notes.length > 0 && (
            <>
              <p className="section-title">Good to know</p>
              <ul className="grammar-points">
                {pattern.notes.map((note) => (
                  <li key={note}>
                    <RubyText text={note} />
                  </li>
                ))}
              </ul>
            </>
          )}
          <p className="muted">
            <RubyText text={pattern.note} />
          </p>
        </div>
      </div>
      {diagram && (
        <section className="grammar-diagram">
          <p className="section-title">{diagram.title}</p>
          <GrammarDiagram diagram={diagram} highlight={pattern.id} />
        </section>
      )}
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
