import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { getPatternExamples, getPatternInHistory, type PatternExample } from '@/services/db/grammar';
import { diagramFor } from '@/utils/grammarDiagrams';
import { GRAMMAR_PATTERNS, getPattern, PATTERN_LEVELS, type GrammarPattern } from '@/utils/grammarPatterns';

import { readGrammarTally, rankGrammar, type GrammarRank, type GrammarTally } from '../../overlay/grammarTally';
import { RubyText } from '../../ui/RubyText';
import { useNavTarget } from '../nav';
import { Connectors } from './Connectors';
import { Endings } from './Endings';
import { ExampleList, WorkedExample } from './ExampleList';
import { Giving } from './Giving';
import { GrammarDiagram } from './GrammarDiagram';
import { GrammarIndex } from './Index';
import { Kosoado } from './Kosoado';
import { NumbersTables } from './NumbersTables';
import { Particles } from './Particles';
import { Questions } from './Questions';
import { matchesQuery, patternNames, setScroll, unhide, useGrammar, type Order, type Tab } from './session';
import { VerbForms } from './VerbForms';
import { PageHeader } from '../../ui/PageHeader';
import { TextTabs } from '../../ui/TextTabs';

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
  const tab = useGrammar((s) => s.tab);
  useNavTarget('grammar', (target) => {
    if ('page' in target) {
      useGrammar.setState({ tab: target.page });
      return;
    }
    const pattern = getPattern(target.patternId);
    useGrammar.setState((s) => ({
      tab: 'patterns',
      selected: target.patternId,
      scroll: { ...s.scroll, pane: 0 },
      ...(pattern ? unhide(pattern, s, s.met) : {}),
    }));
  });

  return (
    <div className="view grammar">
      <PageHeader title="Grammar">
        <TextTabs tabs={TABS} value={tab} onChange={(id) => useGrammar.setState({ tab: id })} label="Grammar pages" />
      </PageHeader>
      {tab === 'patterns' && <Patterns />}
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

const ORDERS: { id: Order; label: string }[] = [
  { id: 'topic', label: 'By topic' },
  { id: 'videos', label: 'From your videos' },
];

const isPattern = (id: string) => getPattern(id) !== undefined;
// Read again on every visit; the last one lets the list come back where it was without waiting.
let lastTally: GrammarTally | null = null;

/** The patterns the learner has met in videos and songs or opened over one (the overlay's grammar tally), most met first. */
function useVideoRanks(active: boolean): Map<string, GrammarRank> | null {
  const [tally, setTally] = useState<GrammarTally | null>(lastTally);
  useEffect(() => {
    if (!active) return;
    let current = true;
    void readGrammarTally().then((read) => {
      if (!current) return;
      lastTally = read;
      setTally(read);
      useGrammar.setState({ met: new Set(rankGrammar(read, isPattern).map((rank) => rank.id)) });
    });
    return () => {
      current = false;
    };
  }, [active]);
  return useMemo(() => (tally ? new Map(rankGrammar(tally, isPattern).map((rank) => [rank.id, rank])) : null), [tally]);
}

function Patterns() {
  const query = useGrammar((s) => s.query);
  const order = useGrammar((s) => s.order);
  const levels = useGrammar((s) => s.levels);
  const selected = useGrammar((s) => s.selected) || GRAMMAR_PATTERNS[0].id;
  const ranks = useVideoRanks(order === 'videos');
  const matching = useMemo(() => GRAMMAR_PATTERNS.filter((p) => matchesQuery(p, query)), [query]);
  const shown = useMemo(() => matching.filter((p) => levels.includes(p.level)), [matching, levels]);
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

  const layout = useRef<HTMLDivElement>(null);
  const select = useCallback((id: string) => {
    useGrammar.setState((s) => ({ selected: id, scroll: { ...s.scroll, pane: 0 } }));
    // The next pattern starts at its top, not where the last one was read to.
    const pane = layout.current?.closest('.main');
    const top = layout.current?.offsetTop ?? 0;
    if (pane && pane.scrollTop > top) pane.scrollTop = top;
  }, []);

  // When the order, the levels or the search leave the chosen pattern out of the list, the first one in it is chosen.
  useEffect(() => {
    // Read from the store: a deep link may have changed the choice and the filters since this render.
    const now = useGrammar.getState().selected || GRAMMAR_PATTERNS[0].id;
    if (listed.length > 0 && !listed.some((p) => p.id === now)) useGrammar.setState({ selected: listed[0].id });
  }, [listed]);

  // ↑ / ↓ move through the patterns shown, as in a file list.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select') || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return;
      const index = listed.findIndex((p) => p.id === selected);
      const next = listed[index + (event.key === 'ArrowDown' ? 1 : -1)];
      if (!next) return;
      event.preventDefault();
      select(next.id);
      document.getElementById(`pattern-${next.id}`)?.scrollIntoView({ block: 'nearest' });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [listed, selected, select]);

  const row = (p: GrammarPattern, rank?: GrammarRank) => {
    const names = patternNames(p);
    const active = p.id === pattern.id;
    return (
      <button
        type="button"
        key={p.id}
        id={`pattern-${p.id}`}
        className={`pattern-row${rank ? ' grammar-row-met' : ''}${active ? ' active' : ''}`}
        aria-current={active || undefined}
        onClick={() => select(p.id)}
      >
        <span className="grammar-row-top">
          <span className="grammar-row-title" lang={names.japanese ? 'ja' : undefined}>
            {names.japanese ?? names.name}
          </span>
          {rank && (
            <span className="muted grammar-row-counts">
              met {rank.met} · opened {rank.opened}
            </span>
          )}
        </span>
        <span className="pattern-row-meaning">
          {rank ? (
            <RubyText text={`N${p.level}${p.mnn !== null ? ` · MNN ${p.mnn}` : ''} · ${p.meaning}`} />
          ) : names.title ? (
            names.title
          ) : (
            <RubyText text={p.meaning} />
          )}
        </span>
      </button>
    );
  };

  return (
    <div ref={layout} className="grammar-layout">
      <GrammarIndex
        name={`patterns:${order}`}
        head={
          <>
            <input
              className="search"
              type="search"
              placeholder="Search: たい, past, can…"
              value={query}
              onChange={(e) => useGrammar.setState({ query: e.target.value })}
              aria-label="Search grammar patterns"
            />
            <div className="segmented" role="group" aria-label="Order">
              {ORDERS.map((o) => (
                <button type="button" key={o.id} aria-pressed={order === o.id} className={order === o.id ? 'on' : undefined} onClick={() => useGrammar.setState({ order: o.id })}>
                  {o.label}
                </button>
              ))}
            </div>
            <div className="grammar-levels" role="group" aria-label="Levels">
              {PATTERN_LEVELS.map((level) => (
                <button
                  type="button"
                  key={level}
                  className={`pill${levels.includes(level) ? ' on' : ''}`}
                  aria-pressed={levels.includes(level)}
                  onClick={() =>
                    useGrammar.setState({ levels: levels.includes(level) ? (levels.length > 1 ? levels.filter((l) => l !== level) : levels) : [...levels, level] })
                  }
                >
                  N{level} <span className="pill-count">{matching.filter((p) => p.level === level).length}</span>
                </button>
              ))}
              {!nothingYet && (
                <span className="muted" role="status">
                  {listed.length} {listed.length === 1 ? 'pattern' : 'patterns'}
                </span>
              )}
            </div>
          </>
        }
      >
        {order === 'videos' && ranked.map(({ pattern: p, rank }) => row(p, rank))}
        {order === 'videos' && ranks && ranks.size === 0 && <p className="muted grammar-empty">Nothing here yet. Patterns fill in as you watch.</p>}
        {order === 'videos' && ranks && ranks.size > 0 && ranked.length === 0 && <p className="muted grammar-empty">No pattern matches.</p>}
        {groups.map(([group, patterns]) => (
          <div key={group}>
            <h3 className="eyebrow grammar-group">{group}</h3>
            {patterns.map((p) => row(p))}
          </div>
        ))}
        {order === 'topic' && groups.length === 0 && <p className="muted grammar-empty">No pattern matches.</p>}
      </GrammarIndex>
      {!nothingYet && <PatternPane key={pattern.id} pattern={pattern} />}
    </div>
  );
}

/** Keeps the pane's place for the session, and goes back to it once the sentences under it have arrived. */
function usePanePlace(ref: React.RefObject<HTMLElement | null>, ready: boolean) {
  const [saved] = useState(() => useGrammar.getState().scroll.pane ?? 0);
  useEffect(() => {
    const pane = ref.current?.closest('.main');
    if (!ready || !pane) return;
    if (saved > 0) pane.scrollTop = saved;
    const keep = () => setScroll('pane', pane.scrollTop);
    pane.addEventListener('scroll', keep, { passive: true });
    return () => pane.removeEventListener('scroll', keep);
  }, [ref, ready, saved]);
}

function PatternPane({ pattern }: { pattern: GrammarPattern }) {
  const diagram = diagramFor(pattern.id);
  const names = patternNames(pattern);
  const [examples, setExamples] = useState<PatternExample[] | null>(null);
  const [mine, setMine] = useState<PatternExample[]>([]);
  const article = useRef<HTMLElement>(null);
  usePanePlace(article, examples !== null);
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
    <article ref={article} className="grammar-pane">
      <p className="grammar-meta">
        <span className="chip" style={{ background: `var(--jlpt-${pattern.level})` }}>
          N{pattern.level}
        </span>
        <span>{pattern.group}</span>
        {pattern.mnn !== null && <span>MNN {pattern.mnn}</span>}
      </p>
      <header className="grammar-head">
        <h2 className="grammar-title" lang={names.japanese ? 'ja' : undefined}>
          {names.japanese ?? names.name}
        </h2>
        {names.title && <span className="grammar-gloss">{names.title}</span>}
      </header>
      {names.meaning !== null && (
        <p className="grammar-meaning">
          <RubyText text={names.meaning} />
        </p>
      )}
      <WorkedExample example={pattern.example} />
      <div className="grammar-facts">
        <section>
          <h3 className="section-title">How it's built</h3>
          <p className="grammar-formation" lang="ja">
            <RubyText text={pattern.formation} />
          </p>
        </section>
        {pattern.points.length > 0 && (
          <section>
            <h3 className="section-title">Keep in mind</h3>
            <ul className="grammar-points">
              {pattern.points.map((point) => (
                <li key={point}>
                  <RubyText text={point} />
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
      {diagram && (
        <section className="grammar-diagram">
          <h3 className="section-title">{diagram.title}</h3>
          <GrammarDiagram diagram={diagram} highlight={pattern.id} />
        </section>
      )}
      <section className="grammar-more">
        {pattern.notes.length > 0 && (
          <>
            <h3 className="section-title">Good to know</h3>
            <ul className="grammar-points">
              {pattern.notes.map((note) => (
                <li key={note}>
                  <RubyText text={note} />
                </li>
              ))}
            </ul>
          </>
        )}
        <p className="grammar-note">
          <RubyText text={pattern.note} />
        </p>
      </section>
      <ExampleList title="In the example sentences" examples={examples} empty="No checked example in the corpus yet." />
      {mine.length > 0 && <ExampleList title="In your own sentences" examples={mine} empty="" />}
    </article>
  );
}
