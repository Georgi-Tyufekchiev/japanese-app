import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { diagramFor } from '@/utils/grammarDiagrams';
import { GRAMMAR_PATTERNS, getPattern, PATTERN_LEVELS, type GrammarPattern, type PatternLevel } from '@/utils/grammarPatterns';
import { stripRuby } from '@/utils/ruby';

import { readGrammarTally, rankGrammar, type GrammarRank, type GrammarTally } from '../../overlay/grammarTally';
import { RubyText } from '../../ui/RubyText';
import { useNavTarget } from '../nav';
import { goBackTo, keepPlace, placeOf, trail, type Origin, type Places } from '../trail';
import { Connectors } from './Connectors';
import { Endings } from './Endings';
import { WorkedExample } from './ExampleList';
import { originId } from './familiar';
import { Giving } from './Giving';
import { GrammarDiagram } from './GrammarDiagram';
import { Kosoado } from './Kosoado';
import { NumbersTables } from './NumbersTables';
import { Particles } from './Particles';
import { PatternExamples } from './PatternExamples';
import { keptRound, PatternPractice } from './PatternPractice';
import { Questions } from './Questions';
import { revealScroll } from './tabs';
import { useFamiliar } from './useFamiliar';
import { VerbForms } from './VerbForms';
import { PageHeader } from '../../ui/PageHeader';
import { FilteredEmpty } from '../../ui/States';

export type GrammarTab = 'patterns' | 'particles' | 'questions' | 'connectors' | 'giving' | 'endings' | 'verbs' | 'kosoado' | 'numbers';

const TABS: { id: GrammarTab; label: string }[] = [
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
 * list grouped by topic with the chosen one beside it, the sentences that use it (familiar ones first) and, for some
 * patterns, a short practice.
 */
export function GrammarView() {
  // The page as this visit left it (trail.ts).
  const [kept] = useState(() => placeOf('grammar'));
  const [tab, setTab] = useState<GrammarTab>(kept.tab ?? 'patterns');
  const [selected, setSelected] = useState<string>(kept.pattern ?? GRAMMAR_PATTERNS[0].id);
  const [filters, setFilters] = useState<Filters>({
    query: kept.query ?? '',
    order: kept.order ?? 'topic',
    levels: (kept.levels as PatternLevel[] | undefined) ?? [...PATTERN_LEVELS],
  });
  const [origin, setOrigin] = useState<Origin | undefined>(kept.from);
  useEffect(() => {
    keepPlace('grammar', { tab, pattern: selected, from: origin, ...filters });
  }, [tab, selected, origin, filters]);
  useNavTarget('grammar', (target) => {
    // A link within Grammar keeps the way back it came with.
    if (target.from) setOrigin(target.from);
    if ('page' in target) {
      setTab(target.page);
      return;
    }
    setTab('patterns');
    setSelected(target.patternId);
    setFilters((f) => showing(f, getPattern(target.patternId)));
  });

  // The row of pages scrolls when it doesn't fit: the open one is always in it.
  const tabs = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const row = tabs.current;
    const active = row?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (row && active) row.scrollLeft = revealScroll(active.offsetLeft, active.offsetWidth, row.scrollLeft, row.clientWidth);
  }, [tab]);

  return (
    <div className="view grammar">
      <PageHeader
        title="Grammar"
        actions={
          origin && (
            <button className="link" onClick={() => goBackTo(origin)}>
              ← Back to {origin.kind === 'line' ? 'line' : 'sentence'}
            </button>
          )
        }
      >
        <div className="tabs grammar-tabs" role="tablist" aria-label="Grammar pages" ref={tabs}>
          {TABS.map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'on' : undefined} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </div>
      </PageHeader>
      {tab === 'patterns' && <Patterns selected={selected} onSelect={setSelected} filters={filters} onFilters={setFilters} origin={origin} />}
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

export type GrammarOrder = 'topic' | 'videos';

type Filters = Pick<Places['grammar'], 'query' | 'order'> & { levels: PatternLevel[] };

const ORDERS: { id: GrammarOrder; label: string }[] = [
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

/** Whether the search and the levels leave `p` in the list. */
const matches = (p: GrammarPattern, query: string, levels: readonly PatternLevel[]) => {
  const q = query.trim().toLowerCase();
  return levels.includes(p.level) && (!q || [p.title, p.meaning, p.formation, p.group, ...p.search].some((text) => stripRuby(text).toLowerCase().includes(q)));
};

/** The filters with whatever hides a pattern that was asked for cleared. "From your videos" lists only those met. */
export function showing(filters: Filters, pattern: GrammarPattern | undefined): Filters {
  if (!pattern) return filters;
  return {
    query: matches(pattern, filters.query, PATTERN_LEVELS) ? filters.query : '',
    order: 'topic',
    levels: filters.levels.includes(pattern.level) ? filters.levels : [...filters.levels, pattern.level],
  };
}

/** The pattern ↑ or ↓ goes to; none during a round, when there is no list on the page. */
export function arrowStep(key: string, ids: readonly string[], selected: string, practising: boolean): string | null {
  if (practising || (key !== 'ArrowDown' && key !== 'ArrowUp')) return null;
  return ids[ids.indexOf(selected) + (key === 'ArrowDown' ? 1 : -1)] ?? null;
}

function Patterns({
  selected,
  onSelect,
  filters,
  onFilters,
  origin,
}: {
  selected: string;
  onSelect: (id: string) => void;
  filters: Filters;
  onFilters: (filters: Filters) => void;
  origin?: Origin;
}) {
  const { query, order, levels } = filters;
  // Set when the learner changes a filter: only then does the list choose its first pattern for them.
  const refiltered = useRef(false);
  const filter = (next: Partial<Filters>) => {
    refiltered.current = true;
    onFilters({ ...filters, ...next });
  };
  const ranks = useVideoRanks(order === 'videos');
  const shown = useMemo(() => GRAMMAR_PATTERNS.filter((p) => matches(p, query, levels)), [query, levels]);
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
  const noMatch = (
    <FilteredEmpty onClear={() => filter({ query: '', levels: [...PATTERN_LEVELS] })}>No pattern matches.</FilteredEmpty>
  );

  // When the order, the levels or the search leave the chosen pattern out of the list, the first one in it is chosen.
  const selectedNow = useRef(selected);
  selectedNow.current = selected;
  useEffect(() => {
    if (!refiltered.current || (order === 'videos' && ranks === null)) return;
    refiltered.current = false;
    if (listed.length > 0 && !listed.some((p) => p.id === selectedNow.current)) onSelect(listed[0].id);
  }, [listed, onSelect, order, ranks]);

  // A practice round has the page to itself: the list and the lesson say the answer.
  const [openFor, setOpenFor] = useState(() => (keptRound(originId(origin), pattern.id) ? pattern.id : null));
  const practising = openFor === pattern.id;
  // Another pattern ends it: coming back to the first finds its lesson.
  if (openFor !== null && !practising) setOpenFor(null);
  // The list is drawn again after a round, where it was scrolled to.
  const wasPractising = useRef(practising);
  useLayoutEffect(() => {
    const list = document.querySelector('.grammar-list');
    if (wasPractising.current && !practising && list) list.scrollTop = trail.scrollOf('.grammar-list');
    wasPractising.current = practising;
  }, [practising]);

  // ↑ / ↓ move through the patterns shown, as in a file list.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (event.shiftKey || event.ctrlKey || event.metaKey || event.altKey || target?.closest('input, textarea, select')) return;
      const next = arrowStep(event.key, listed.map((p) => p.id), selected, practising);
      if (next === null) return;
      event.preventDefault();
      onSelect(next);
      document.getElementById(`pattern-${next}`)?.scrollIntoView({ block: 'nearest' });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [listed, selected, onSelect, practising]);

  return (
    <div className={`grammar-layout${practising ? ' practising' : ''}`}>
      {!practising && (
      <aside className="card grammar-index">
        <input
          className="search"
          type="search"
          placeholder="Search: たい, past, can…"
          value={query}
          onChange={(e) => filter({ query: e.target.value })}
          aria-label="Search grammar patterns"
        />
        <div className="segmented" role="group" aria-label="Order">
          {ORDERS.map((o) => (
            <button key={o.id} aria-pressed={order === o.id} className={order === o.id ? 'on' : undefined} onClick={() => filter({ order: o.id })}>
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
              onClick={() => filter({ levels: levels.includes(level) ? (levels.length > 1 ? levels.filter((l) => l !== level) : levels) : [...levels, level] })}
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
          {order === 'videos' && ranks && ranks.size > 0 && ranked.length === 0 && noMatch}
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
          {order === 'topic' && groups.length === 0 && noMatch}
        </div>
      </aside>
      )}
      {!nothingYet && (
        <PatternPane
          key={pattern.id}
          pattern={pattern}
          origin={origin}
          practising={practising}
          onPractising={(open) => setOpenFor(open ? pattern.id : null)}
        />
      )}
    </div>
  );
}

function PatternPane({
  pattern,
  origin,
  practising,
  onPractising,
}: {
  pattern: GrammarPattern;
  origin?: Origin;
  practising: boolean;
  onPractising: (open: boolean) => void;
}) {
  const diagram = diagramFor(pattern.id);
  const familiar = useFamiliar(pattern, origin);
  return (
    <article className="card grammar-pane">
      {!practising && (
      <>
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
      <WorkedExample ja={pattern.example.ja} en={pattern.example.en} />
      <section className="grammar-built">
        <p className="section-title">How it's built</p>
        <p className="grammar-formation" lang="ja">
          <RubyText text={pattern.formation} />
        </p>
      </section>
      {diagram && (
        <section className="grammar-diagram">
          <p className="section-title">{diagram.title}</p>
          <GrammarDiagram diagram={diagram} highlight={pattern.id} />
        </section>
      )}
      <section className="grammar-built">
        <p className="section-title">Keep in mind</p>
        <ul className="grammar-points">
          {pattern.points.map((point) => (
            <li key={point}>
              <RubyText text={point} />
            </li>
          ))}
        </ul>
        <p className="muted">
          <RubyText text={pattern.note} />
        </p>
        {pattern.notes.length > 0 && (
          <details className="grammar-more">
            <summary className="section-title">Good to know</summary>
            <ul className="grammar-points">
              {pattern.notes.map((note) => (
                <li key={note}>
                  <RubyText text={note} />
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>
      </>
      )}
      <PatternPractice pattern={pattern} origin={origin} found={familiar.found} onOpenChange={onPractising} />
      {!practising && <PatternExamples familiar={familiar} origin={origin} />}
    </article>
  );
}
