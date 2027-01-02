/**
 * The way back (docs/pc-reader.md 7.4): what each of the tab's browser history entries was showing, so that Back lands
 * on the same line, word, scroll and focus. An entry's `history.state` holds two numbers and nothing else; what they
 * stand for (`Visit`) is in memory only. After a reload, or for a visit long forgotten, the section opens as it was
 * last left. No DOM here: scroll and focus are followed in sessionMemory.ts.
 */
import { create } from 'zustand';

import type { KanjiFilters } from '@/types/kanji';

import type { GrammarOrder, GrammarTab } from './grammar/GrammarView';
import type { NavTarget } from './nav';
import { sectionFromHash, type SectionId } from './sections';
import type { Selection, Sort } from './words/table';
import type { Query } from './words/WordsView';

/** Where the learner came from: a saved line (with the source filter it was chosen in), or a sentence in Breakdown. */
export type Origin =
  | { kind: 'line'; lineKey: string; source: string }
  | { kind: 'text'; text: string; lineKey?: string };

export interface Places {
  mined: {
    source: string;
    /** The line in the pane. */
    line: string | null;
    word: { key: string; index: number } | null;
    /** How many parts of a long list are drawn. */
    parts?: number;
    /** In a narrow window the line has the page to itself, not the list. */
    open?: boolean;
    /** An unfinished practice round: the practice's own business. */
    practice?: unknown;
  };
  breakdown: {
    /** The sentence on screen and its chosen piece. */
    text: string;
    selected: number;
    /** What is typed in the box, when it is not that sentence. */
    draft?: string | null;
    /** The saved line the sentence came from, and the Mined source filter it was opened from. */
    lineKey?: string;
    source?: string;
  };
  grammar: {
    tab: GrammarTab;
    pattern: string;
    from?: Origin;
    query: string;
    order: GrammarOrder;
    levels: number[];
    /** An unfinished practice round: the practice's own business. */
    practice?: unknown;
  };
  words: {
    query: Query;
    typed: string;
    pages: number;
    shown: number;
    sort: Sort;
    selection?: Selection;
    open: number | null;
    from?: Origin;
  };
  kanji: {
    open: { kind: 'kanji'; literal: string } | { kind: 'word'; id: number; from: string } | null;
    filters: KanjiFilters;
    typed: string;
    pages: number;
    /** The Compact grid, not the one with meanings. */
    compact?: boolean;
  };
  /** The part of the page chosen in its section list (SectionNav). */
  settings: { section: string };
  data: { section: string };
}

type Placed = keyof Places;
type AnyPlace = Partial<Places[Placed]>;

export interface Visit {
  section: SectionId;
  /** The entry's place in the tab's history, for `history.go`. */
  at: number;
  place: AnyPlace;
  /** Scroll positions by scroller, and the key of what was focused. */
  scroll: Record<string, number>;
  focus: string | null;
  /** The target that made the entry, so asking for it again adds none. */
  target?: string;
}

/** A page shown afresh: its scroll to put back and, on the way back through history, its focus. */
export interface Arrival {
  scroll: Record<string, number>;
  focus: string | null;
}

interface TrailState {
  /** Null until the tab's first entry is read. */
  section: SectionId | null;
  /** Bumped when history moves, so the page is built again from its visit. */
  mount: number;
  arrival: Arrival | null;
  target: NavTarget | null;
}

/** The part of `window` the trail uses. */
export interface TrailHost {
  location: { hash: string };
  history: {
    readonly state: unknown;
    pushState(state: unknown, unused: string, url: string): void;
    replaceState(state: unknown, unused: string): void;
    go(delta: number): void;
  };
}

/** Visits kept. A forgotten one opens its section as it was last left. */
export const MAX_VISITS = 50;

const stateOf = (state: unknown): { onigi: number; at: number } | null => {
  const s = state as { onigi?: unknown; at?: unknown } | null;
  return s && typeof s.onigi === 'number' && typeof s.at === 'number' ? { onigi: s.onigi, at: s.at } : null;
};

/** Whether the visit already shows what `target` asks for. */
function isAt(visit: Visit, target: NavTarget): boolean {
  if (visit.section !== target.section) return false;
  const place = visit.place;
  switch (target.section) {
    case 'mined':
      return (place as Places['mined']).line === target.lineKey;
    case 'words':
      return (place as Places['words']).open === target.wordId;
    case 'kanji': {
      const open = (place as Places['kanji']).open;
      return open?.kind === 'kanji' && open.literal === target.literal;
    }
    case 'grammar': {
      const grammar = place as Places['grammar'];
      return 'page' in target ? grammar.tab === target.page : grammar.tab === 'patterns' && grammar.pattern === target.patternId;
    }
    case 'breakdown': {
      const breakdown = place as Places['breakdown'];
      return breakdown.text === target.text && breakdown.lineKey === target.lineKey;
    }
    default:
      return visit.target === JSON.stringify(target);
  }
}

export function createTrail(host: () => TrailHost, firstId: number = Date.now()) {
  const store = create<TrailState>(() => ({ section: null, mount: 0, arrival: null, target: null }));
  const visits = new Map<number, Visit>();
  /** Each section's visit last shown: where a rail click goes back to. */
  const last = new Map<SectionId, Visit>();
  // Numbers from before a reload are still on older entries, so new ones start far from them.
  let nextId = firstId;
  let current = 0;

  const here = () => visits.get(current);

  /** A new visit to `section`, starting where that section was last left. */
  const blank = (section: SectionId, at: number): Visit => {
    const left = last.get(section);
    return { section, at, place: { ...left?.place }, scroll: { ...left?.scroll }, focus: null };
  };

  const keepVisit = (id: number, visit: Visit) => {
    current = id;
    visits.delete(id);
    visits.set(id, visit);
    last.set(visit.section, visit);
    for (const old of visits.keys()) {
      if (visits.size <= MAX_VISITS) break;
      visits.delete(old);
    }
  };

  /** Entries from `at` on can no longer be reached once a new one is made there. */
  const cut = (at: number) => {
    for (const [id, visit] of visits) if (visit.at >= at) visits.delete(id);
  };

  /** Another entry on top of this one. A change of section arrives afresh; where it was jumped to starts at the top. */
  const push = (section: SectionId, target?: NavTarget) => {
    const from = here();
    const crossing = from?.section !== section;
    const at = (from?.at ?? 0) + 1;
    const visit = blank(section, at);
    if (crossing) {
      // "Back to line" belongs to the way that was taken, not to the next one here.
      const place = visit.place as Partial<Places['grammar'] & Places['words']>;
      delete place.from;
      if (target) {
        // Something was asked for: the page starts at the top with no rows selected.
        delete place.selection;
        visit.scroll = {};
      }
    }
    if (target) visit.target = JSON.stringify(target);
    cut(at);
    const id = nextId++;
    host().history.pushState({ onigi: id, at }, '', `#/${section}`);
    keepVisit(id, visit);
    if (crossing) store.setState({ section, arrival: { scroll: { ...visit.scroll }, focus: null } });
  };

  /** Reads where the browser now is: the first entry, Back or Forward, or a typed address. */
  const arrive = () => {
    const { history, location } = host();
    const section = sectionFromHash(location.hash);
    const state = stateOf(history.state);
    const started = store.getState().section !== null;
    // popstate and hashchange both report a typed address.
    if (state && state.onigi === current && here()?.section === section) return;
    const known = state ? visits.get(state.onigi) : undefined;
    const returned = known?.section === section ? known : undefined;
    let id: number;
    let visit: Visit;
    if (state) {
      id = state.onigi;
      visit = returned ?? blank(section, state.at);
    } else {
      const at = started ? (here()?.at ?? 0) + 1 : 0;
      cut(at);
      id = nextId++;
      visit = blank(section, at);
      history.replaceState({ onigi: id, at }, '');
    }
    keepVisit(id, visit);
    store.setState((s) => ({
      section,
      mount: started ? s.mount + 1 : s.mount,
      arrival: started ? { scroll: { ...visit.scroll }, focus: returned?.focus ?? null } : null,
      target: null,
    }));
  };

  /** Shows `target`'s section and hands the target to it. */
  const go = (target: NavTarget) => {
    const visit = here();
    // A word's pane opened from a line passes the way back on to the grammar it links to.
    const carried = visit?.section === 'words' ? (visit.place as Places['words']).from : undefined;
    const asked = target.section === 'grammar' && !target.from && carried ? { ...target, from: carried } : target;
    if (!visit || !isAt(visit, asked)) push(asked.section, asked);
    store.setState({ target: asked });
  };

  /** A rail click: the section as it was last left. Nothing when it is already showing. */
  const goSection = (section: SectionId) => {
    if (here()?.section !== section) push(section);
  };

  /** A link inside a page to another of its kind: Back returns to what is on screen now. */
  const step = () => {
    const visit = here();
    if (!visit) return;
    push(visit.section);
    visits.get(current)!.focus = null;
  };

  const placeOf = <S extends Placed>(section: S): Partial<Places[S]> => {
    const visit = here()?.section === section ? here() : last.get(section);
    return (visit?.place ?? {}) as Partial<Places[S]>;
  };

  const keepPlace = <S extends Placed>(section: S, patch: Partial<Places[S]>) => {
    const visit = here();
    if (visit?.section !== section) return;
    const place = visit.place as Partial<Places['grammar'] & Places['mined']>;
    // A practice round belongs to its pattern, and on Mined to its line: choosing another ends it.
    const next = patch as Partial<Places['grammar'] & Places['mined']>;
    const another =
      (section === 'grammar' && next.pattern !== undefined && place.pattern !== undefined && next.pattern !== place.pattern) ||
      (section === 'mined' && next.line !== undefined && !!place.line && next.line !== place.line);
    if (another) delete place.practice;
    Object.assign(visit.place, patch);
  };

  /** How many entries back the place an origin names is, or null when it is not behind this one. */
  const originVisit = (origin: Origin): number | null => {
    const now = here();
    if (!now) return null;
    let best: number | null = null;
    for (const visit of visits.values()) {
      if (visit.at >= now.at) continue;
      const found =
        origin.kind === 'line'
          ? visit.section === 'mined' && (visit.place as Places['mined']).line === origin.lineKey
          : visit.section === 'breakdown' &&
            (visit.place as Places['breakdown']).text === origin.text &&
            (visit.place as Places['breakdown']).lineKey === origin.lineKey;
      if (found && (best === null || now.at - visit.at < best)) best = now.at - visit.at;
    }
    return best;
  };

  /** "← Back to line": back through history when it is there, so no entry is doubled; else opened anew. */
  const goBackTo = (origin: Origin) => {
    const back = originVisit(origin);
    if (back !== null) host().history.go(-back);
    else if (origin.kind === 'line') go({ section: 'mined', lineKey: origin.lineKey, source: origin.source });
    else go({ section: 'breakdown', text: origin.text, lineKey: origin.lineKey });
  };

  return {
    store,
    arrive,
    go,
    goSection,
    step,
    placeOf,
    keepPlace,
    originVisit,
    goBackTo,
    keepScroll: (scroller: string, top: number) => {
      const visit = here();
      if (visit) visit.scroll[scroller] = top;
    },
    keepFocus: (key: string | null) => {
      const visit = here();
      if (visit) visit.focus = key;
    },
    /** The open round of the page showing (Grammar or Mined). */
    readPractice: () => (here()?.place as { practice?: unknown } | undefined)?.practice,
    keepPractice: (value: unknown) => {
      const section = here()?.section;
      if (section === 'grammar' || section === 'mined') keepPlace(section, { practice: value });
    },
    scrollOf: (scroller: string) => here()?.scroll[scroller] ?? 0,
  };
}

/** The tab's trail. */
export const trail = createTrail(() => window);

export const { placeOf, keepPlace, originVisit, goBackTo, step, readPractice, keepPractice } = trail;
