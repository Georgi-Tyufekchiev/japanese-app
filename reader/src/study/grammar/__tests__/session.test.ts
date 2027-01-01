import { describe, expect, it } from 'vitest';

import { getPattern, GRAMMAR_PATTERNS, type GrammarPattern } from '@/utils/grammarPatterns';

import { matchesQuery, patternNames, unhide, type Filters } from '../session';

const pattern = (id: string): GrammarPattern => getPattern(id)!;
const all: Filters = { query: '', levels: [5, 4, 3], order: 'topic' };

describe('unhide', () => {
  it('leaves filters that already show the pattern', () => {
    expect(unhide(pattern('wa-topic'), all, null)).toEqual(all);
  });

  it('switches the level on and clears a search that hides it', () => {
    expect(unhide(pattern('wa-topic'), { query: 'zzz', levels: [3], order: 'topic' }, null)).toEqual({ query: '', levels: [3, 5], order: 'topic' });
    expect(unhide(pattern('wa-topic'), { ...all, query: 'topic' }, null).query).toBe('topic');
  });

  it('leaves "From your videos" unless the pattern is in it', () => {
    const videos: Filters = { ...all, order: 'videos' };
    expect(unhide(pattern('wa-topic'), videos, null).order).toBe('topic');
    expect(unhide(pattern('wa-topic'), videos, new Set(['tai'])).order).toBe('topic');
    expect(unhide(pattern('wa-topic'), videos, new Set(['wa-topic'])).order).toBe('videos');
  });

  it('shows every pattern from any search and level', () => {
    for (const p of GRAMMAR_PATTERNS) {
      const shown = unhide(p, { query: 'zzz', levels: [], order: 'videos' }, null);
      expect(shown.levels.includes(p.level) && matchesQuery(p, shown.query)).toBe(true);
    }
  });
});

describe('patternNames', () => {
  it('splits Japanese from its English, and keeps an English title whole', () => {
    expect(patternNames(pattern('wa-topic'))).toEqual({ japanese: 'は', name: null, title: 'topic', meaning: 'as for …' });
    const english = GRAMMAR_PATTERNS.find((p) => p.title === 'Command form')!;
    expect(patternNames(english)).toMatchObject({ japanese: null, name: 'Command form', title: '' });
    const passive = GRAMMAR_PATTERNS.find((p) => p.title.startsWith('Causative passive'))!;
    expect(patternNames(passive)).toMatchObject({ japanese: null, name: 'Causative passive', title: 'be made to' });
  });

  it('does not say the same English twice', () => {
    expect(patternNames({ ...pattern('wa-topic'), meaning: 'Topic.' }).meaning).toBeNull();
  });
});
