import { useCallback } from 'react';
import { create } from 'zustand';

import { patternTitleParts, PATTERN_LEVELS, type GrammarPattern, type PatternLevel } from '@/utils/grammarPatterns';
import { stripRuby } from '@/utils/ruby';

export type Tab = 'patterns' | 'particles' | 'questions' | 'connectors' | 'giving' | 'endings' | 'verbs' | 'kosoado' | 'numbers';
export type Order = 'topic' | 'videos';

export interface Filters {
  query: string;
  levels: PatternLevel[];
  order: Order;
}

export const matchesQuery = (pattern: GrammarPattern, query: string): boolean => {
  const q = query.trim().toLowerCase();
  return !q || [pattern.title, pattern.meaning, pattern.formation, pattern.group, ...pattern.search].some((text) => stripRuby(text).toLowerCase().includes(q));
};

/**
 * The filters with whatever hides `pattern` undone, for a deep link: its level switched on, a search it doesn't match
 * cleared, and "From your videos" left unless the pattern is known to be in that list (`met`).
 */
export function unhide(pattern: GrammarPattern, filters: Filters, met: ReadonlySet<string> | null): Filters {
  return {
    query: matchesQuery(pattern, filters.query) ? filters.query : '',
    levels: filters.levels.includes(pattern.level) ? filters.levels : [...filters.levels, pattern.level],
    order: filters.order === 'videos' && !met?.has(pattern.id) ? 'topic' : filters.order,
  };
}

/**
 * A pattern's names: the Japanese its title is about, or its English `name` when it has none; the gloss after the
 * title's dash, and its meaning when that says something the gloss doesn't.
 */
export function patternNames(pattern: GrammarPattern): { japanese: string | null; name: string | null; title: string; meaning: string | null } {
  const parts = patternTitleParts(stripRuby(pattern.title));
  const japanese = parts.pattern;
  // An English title can carry its own gloss after the dash too ("Causative passive — be made to").
  const [head, ...rest] = (parts.gloss ?? '').split(' — ');
  const name = japanese ? null : head;
  const title = japanese ? (parts.gloss ?? '') : rest.join(' — ');
  const same = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  return { japanese, name, title, meaning: same(stripRuby(pattern.meaning)) === same(title) ? null : pattern.meaning };
}

interface Session extends Filters {
  tab: Tab;
  selected: string;
  /** The chosen item of each reference page. */
  picked: Partial<Record<string, string>>;
  /** How far each index, and the pattern beside it, was scrolled. */
  scroll: Partial<Record<string, number>>;
  /** The ids in "From your videos" when it was last read. */
  met: ReadonlySet<string> | null;
}

/** Where Grammar was, so that coming back from Breakdown finds it (memory only, for as long as the tab is open). */
export const useGrammar = create<Session>(() => ({
  tab: 'patterns',
  selected: '',
  query: '',
  levels: [...PATTERN_LEVELS],
  order: 'topic',
  picked: {},
  scroll: {},
  met: null,
}));

export const setScroll = (key: string, top: number) => useGrammar.setState((s) => ({ scroll: { ...s.scroll, [key]: top } }));

/** A reference page's chosen item, kept for the session. */
export function usePicked<T extends string>(page: string, initial: T): [T, (value: T) => void] {
  const value = useGrammar((s) => s.picked[page] as T | undefined) ?? initial;
  const set = useCallback((next: T) => useGrammar.setState((s) => ({ picked: { ...s.picked, [page]: next } })), [page]);
  return [value, set];
}
