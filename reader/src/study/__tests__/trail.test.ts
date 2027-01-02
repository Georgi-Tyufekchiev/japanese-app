// The way back (trail.ts), against a stand-in for the browser's history: entries, a position and go().
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('wxt/browser', () => ({ browser: { storage: { onChanged: { addListener: () => {}, removeListener: () => {} } } } }));

import type { SavedLine } from '@/utils/savedLines';

import { lineOfSentence } from '../BreakdownView';
import { showing } from '../grammar/GrammarView';
import { GoneLine } from '../MinedView';
import { groupLines } from '../mined/sources';
import { findFocus, focusKey } from '../sessionMemory';
import { createTrail, MAX_VISITS } from '../trail';
import { getPattern, GRAMMAR_PATTERNS } from '@/utils/grammarPatterns';

/** A tab: its entries, and a trail listening to them. `reload` keeps the entries and forgets the memory. */
function tab(start = '#/mined') {
  const entries: { state: unknown; url: string }[] = [{ state: null, url: start }];
  let index = 0;
  let trail = createTrail(() => host, 100);
  const move = (to: number) => {
    if (to < 0 || to >= entries.length) return;
    index = to;
    trail.arrive();
  };
  const host = {
    location: {
      get hash() {
        return entries[index].url;
      },
    },
    history: {
      get state() {
        return entries[index].state;
      },
      pushState(state: unknown, _unused: string, url: string) {
        entries.splice(index + 1);
        entries.push({ state, url });
        index += 1;
      },
      replaceState(state: unknown) {
        entries[index] = { ...entries[index], state };
      },
      go: (delta: number) => move(index + delta),
    },
  };
  trail.arrive();
  return {
    get trail() {
      return trail;
    },
    entries,
    back: (n = 1) => move(index - n),
    forward: (n = 1) => move(index + n),
    /** An address typed in, or `location.hash = …`: the browser adds an entry with no state, then reports it twice. */
    type(url: string) {
      entries.splice(index + 1);
      entries.push({ state: null, url });
      index += 1;
      trail.arrive();
      trail.arrive();
    },
    reload() {
      trail = createTrail(() => host, 5000);
      trail.arrive();
    },
    at: () => ({ index, url: entries[index].url, section: trail.store.getState().section }),
  };
}

const line = (key: string) => ({ kind: 'line' as const, lineKey: key, source: 'all' });

describe('the way back', () => {
  it('returns Mined → Grammar → Words to the exact line, pattern, scroll and focus', () => {
    const t = tab();
    t.trail.keepPlace('mined', { source: 'youtube:a', line: 'A', word: { key: 'A', index: 2 } });
    t.trail.keepScroll('.main', 640);
    t.trail.keepFocus('0|BUTTON:→');
    t.trail.go({ section: 'grammar', patternId: 'p1', from: line('A') });
    t.trail.keepPlace('grammar', { tab: 'patterns', pattern: 'p1', from: line('A') });
    t.trail.keepScroll('.main', 120);
    t.trail.go({ section: 'words', wordId: 7 });
    t.trail.keepPlace('words', { open: 7 });

    t.back();
    expect(t.at().section).toBe('grammar');
    expect(t.trail.placeOf('grammar')).toMatchObject({ pattern: 'p1', from: line('A') });
    expect(t.trail.store.getState().arrival).toEqual({ scroll: { '.main': 120 }, focus: null });
    t.back();
    expect(t.at().section).toBe('mined');
    expect(t.trail.placeOf('mined')).toEqual({ source: 'youtube:a', line: 'A', word: { key: 'A', index: 2 } });
    expect(t.trail.store.getState().arrival).toEqual({ scroll: { '.main': 640 }, focus: '0|BUTTON:→' });
    // Nothing asks for anything to be opened or played on the way back.
    expect(t.trail.store.getState().target).toBeNull();
  });

  it('keeps two lines of one path apart: Mined A → Breakdown → Mined B, Back twice is A', () => {
    const t = tab();
    t.trail.keepPlace('mined', { source: 'all', line: 'A' });
    t.trail.go({ section: 'breakdown', text: '雨が降る', lineKey: 'A' });
    t.trail.keepPlace('breakdown', { text: '雨が降る', lineKey: 'A', selected: 1 });
    t.trail.go({ section: 'mined', lineKey: 'B' });
    t.trail.keepPlace('mined', { source: 'all', line: 'B' });
    t.back();
    expect(t.trail.placeOf('breakdown')).toMatchObject({ lineKey: 'A', selected: 1 });
    t.back();
    expect(t.trail.placeOf('mined').line).toBe('A');
    t.forward(2);
    expect(t.trail.placeOf('mined').line).toBe('B');
  });

  it('goes back a pattern after a link from one pattern to another, and keeps where it came from', () => {
    const t = tab('#/grammar');
    t.trail.keepPlace('grammar', { tab: 'patterns', pattern: 'p1', from: line('A') });
    t.trail.go({ section: 'grammar', patternId: 'p2' });
    // Within Grammar the way back stays.
    expect(t.trail.placeOf('grammar').from).toEqual(line('A'));
    t.trail.keepPlace('grammar', { pattern: 'p2' });
    t.back();
    expect(t.trail.placeOf('grammar').pattern).toBe('p1');
  });

  it('gives an unfinished practice round back with its own pattern only', () => {
    const t = tab('#/grammar');
    t.trail.keepPlace('grammar', { pattern: 'p1' });
    t.trail.keepPractice({ asked: 2 });
    t.trail.go({ section: 'words', wordId: 1 });
    t.back();
    expect(t.trail.readPractice()).toEqual({ asked: 2 });
    t.trail.keepPlace('grammar', { pattern: 'p2' });
    expect(t.trail.readPractice()).toBeUndefined();
  });

  it('adds one entry for a rail click, none where it already is', () => {
    const t = tab();
    t.trail.goSection('mined');
    expect(t.entries).toHaveLength(1);
    t.trail.goSection('words');
    expect(t.entries).toHaveLength(2);
    t.trail.goSection('words');
    t.trail.keepPlace('words', { open: 3 });
    t.trail.go({ section: 'words', wordId: 3 });
    expect(t.entries).toHaveLength(2);
    // Asked for again all the same, so the page can act on it.
    expect(t.trail.store.getState().target).toEqual({ section: 'words', wordId: 3 });
  });

  it('opens a section from the rail where it was last left, with no way back to a line', () => {
    const t = tab();
    t.trail.go({ section: 'grammar', patternId: 'p1', from: line('A') });
    t.trail.keepPlace('grammar', { tab: 'patterns', pattern: 'p1', from: line('A'), query: 'て' });
    t.trail.keepScroll('.grammar-list', 300);
    t.trail.goSection('words');
    t.trail.goSection('grammar');
    expect(t.trail.placeOf('grammar')).toMatchObject({ pattern: 'p1', query: 'て' });
    expect(t.trail.placeOf('grammar').from).toBeUndefined();
    expect(t.trail.store.getState().arrival).toEqual({ scroll: { '.grammar-list': 300 }, focus: null });
  });

  it('starts at the top when something is asked for', () => {
    const t = tab('#/words');
    t.trail.keepScroll('.main', 900);
    t.trail.goSection('mined');
    t.trail.go({ section: 'words', wordId: 2 });
    expect(t.trail.store.getState().arrival).toEqual({ scroll: {}, focus: null });
  });

  it('passes the line on from a word to the grammar it links to', () => {
    const t = tab();
    t.trail.go({ section: 'words', wordId: 1, from: line('A') });
    t.trail.keepPlace('words', { open: 1, from: line('A') });
    t.trail.go({ section: 'grammar', patternId: 'p1' });
    expect(t.trail.store.getState().target).toMatchObject({ from: line('A') });
  });

  it('goes back through history to the line, so no entry is added', () => {
    const t = tab();
    t.trail.keepPlace('mined', { line: 'A' });
    t.trail.go({ section: 'words', wordId: 1 });
    t.trail.go({ section: 'grammar', patternId: 'p1', from: line('A') });
    expect(t.trail.originVisit(line('A'))).toBe(2);
    t.trail.goBackTo(line('A'));
    expect(t.at()).toMatchObject({ index: 0, section: 'mined' });
    expect(t.entries).toHaveLength(3);
    expect(t.trail.originVisit(line('A'))).toBeNull();
  });

  it('opens the line or the sentence when it is not behind', () => {
    const t = tab('#/grammar');
    t.trail.goBackTo(line('A'));
    expect(t.at().section).toBe('mined');
    expect(t.trail.store.getState().target).toEqual({ section: 'mined', lineKey: 'A', source: 'all' });
    t.trail.goBackTo({ kind: 'text', text: '雨', lineKey: 'B' });
    expect(t.trail.store.getState().target).toEqual({ section: 'breakdown', text: '雨', lineKey: 'B' });
  });

  it('follows quick Back and Forward', () => {
    const t = tab();
    t.trail.keepPlace('mined', { line: 'A' });
    t.trail.goSection('words');
    t.trail.goSection('kanji');
    t.back();
    t.back();
    t.forward();
    t.forward();
    t.back(2);
    expect(t.at().section).toBe('mined');
    expect(t.trail.placeOf('mined').line).toBe('A');
    expect(t.entries).toHaveLength(3);
  });

  it('numbers a typed address once, and keeps old names working', () => {
    const t = tab();
    t.type('#/review');
    expect(t.at().section).toBe('practice');
    expect(t.entries[1]).toEqual({ state: { onigi: 101, at: 1 }, url: '#/review' });
    t.type('#garden');
    expect(t.at().section).toBe('journey');
    t.back(2);
    expect(t.at().section).toBe('mined');
  });

  it('keeps what is typed and not broken down', () => {
    const t = tab('#/breakdown');
    t.trail.keepPlace('breakdown', { text: '雨', selected: 0, draft: '雪が' });
    t.trail.goSection('words');
    t.back();
    expect(t.trail.placeOf('breakdown').draft).toBe('雪が');
    t.trail.goSection('words');
    t.trail.goSection('breakdown');
    expect(t.trail.placeOf('breakdown').draft).toBe('雪が');
  });

  it('forgets the oldest visit past its limit and opens that section as last left', () => {
    const t = tab();
    t.trail.keepPlace('mined', { line: 'A' });
    for (let i = 0; i < MAX_VISITS; i += 1) t.trail.goSection(i % 2 ? 'kanji' : 'words');
    t.trail.goSection('mined');
    t.trail.keepPlace('mined', { line: 'B' });
    t.back(t.entries.length - 1);
    expect(t.at().section).toBe('mined');
    expect(t.trail.placeOf('mined').line).toBe('B');
    expect(t.trail.originVisit(line('A'))).toBeNull();
  });

  it('opens sections as they are after a reload, and never takes an old number for a new page', () => {
    const t = tab();
    t.trail.keepPlace('mined', { line: 'A' });
    t.trail.goSection('words');
    t.trail.goSection('kanji');
    t.reload();
    expect(t.at().section).toBe('kanji');
    expect(t.trail.placeOf('kanji')).toEqual({});
    t.trail.goSection('grammar');
    expect(t.entries[3].state).toEqual({ onigi: 5000, at: 3 });
    t.back(3);
    expect(t.at().section).toBe('mined');
    expect(t.trail.placeOf('mined')).toEqual({});
  });

  it('puts two numbers in the browser’s history and nothing of the learner’s', () => {
    const t = tab();
    t.trail.go({ section: 'breakdown', text: '秘密の文', lineKey: 'youtube:abc:1:line:ff' });
    expect(t.entries[1]).toEqual({ state: { onigi: 101, at: 1 }, url: '#/breakdown' });
    expect(Object.keys(t.entries[0].state as object)).toEqual(['onigi', 'at']);
  });
});

const saved = (over: Partial<SavedLine>): SavedLine => ({
  key: 'youtube:a:1:line:x', text: '雨が降る', translation: 'It rains.', translationBy: null, card: null, wordId: null,
  sourceKind: 'youtube', sourceRef: 'a', sourceTitle: 'First video', startMs: 1, endMs: 2, createdAt: '2026-01-01', updatedAt: '2026-01-01', ...over,
});

describe('a saved line on the way', () => {
  const first = saved({});
  const second = saved({ key: 'youtube:b:1:line:x', sourceRef: 'b', sourceTitle: 'Second video', translation: 'Rain falls.' });

  it('is its own in Breakdown when two videos have the same lyric', () => {
    const read = { key: second.key, line: second };
    expect(lineOfSentence(read, second.key, '雨が降る')?.translation).toBe('Rain falls.');
    // Read for one key, never shown for another, nor for another sentence.
    expect(lineOfSentence(read, first.key, '雨が降る')).toBeNull();
    expect(lineOfSentence(read, second.key, '雪')).toBeNull();
    expect(lineOfSentence({ key: first.key, line: saved({ text: '運命[さだめ]だ' }) }, first.key, '運命だ')).not.toBeNull();
  });

  it('says when it is gone, and offers its source and All lines', () => {
    const html = (key: string, lines: SavedLine[]) => renderToStaticMarkup(createElement(GoneLine, { index: groupLines(lines), lineKey: key, onChoose: () => {} }));
    const both = html('youtube:b:9:line:gone', [first, second]);
    expect(both).toContain('That line is no longer saved.');
    expect(both).toContain('Second video');
    expect(both).not.toContain('First video');
    expect(both).toContain('All lines');
    expect(html('youtube:b:9:line:gone', [first])).not.toContain('Second video');
    expect(html('youtube:b:9:line:gone', [])).not.toContain('<button');
  });
});

describe('a pattern asked for', () => {
  const pattern = GRAMMAR_PATTERNS.find((p) => p.level === 4)!;

  it('clears only the filters that hide it', () => {
    expect(showing({ query: 'zzzz', order: 'videos', levels: [5] }, getPattern(pattern.id))).toEqual({ query: '', order: 'topic', levels: [5, 4] });
    const title = pattern.group;
    expect(showing({ query: title, order: 'topic', levels: [4] }, pattern)).toEqual({ query: title, order: 'topic', levels: [4] });
  });
});

describe('the focused control', () => {
  const button = (text: string, attributes: Record<string, string> = {}) =>
    ({ id: '', tagName: 'BUTTON', textContent: text, getAttribute: (name: string) => attributes[name] ?? null }) as unknown as Element;
  const root = (elements: Element[]) => ({ querySelectorAll: () => elements }) as unknown as ParentNode;

  it('is found again in a page built anew, the right one of two alike', () => {
    const key = focusKey(root([button('Open'), button('Open')]), button('Open'));
    expect(key).toBeNull();
    const before = [button('Open'), button('Open')];
    const after = [button('Open'), button('Open')];
    expect(findFocus(root(after), focusKey(root(before), before[1])!)).toBe(after[1]);
    const rows = [button('雨', { 'data-focus': 'line:b' }), button('雨', { 'data-focus': 'line:a' })];
    expect(findFocus(root(rows), focusKey(root([...rows].reverse()), rows[0])!)).toBe(rows[0]);
    expect(findFocus(root([]), '0|line:a')).toBeNull();
  });
});
