import { describe, expect, it } from 'vitest';

import type { SavedLine, SavedLineSource } from '@/utils/savedLines';

import { ALL_LINES, countOf, groupLines, linesOf, sourceTitle } from '../sources';

let n = 0;
function line(kind: SavedLineSource, ref: string, over: Partial<SavedLine> = {}): SavedLine {
  n++;
  return {
    key: `k${n}`,
    text: `行${n}`,
    translation: '',
    translationBy: null,
    card: null,
    wordId: null,
    sourceKind: kind,
    sourceRef: ref,
    sourceTitle: '',
    startMs: null,
    endMs: null,
    createdAt: `2026-11-${String(10 + n).padStart(2, '0')}T10:00:00.000Z`,
    updatedAt: '',
    ...over,
  };
}

describe('groupLines', () => {
  it('is empty for no lines', () => {
    expect(groupLines([])).toEqual({ all: [], groups: [], sourceCount: 0, withWord: 0 });
  });

  it('keeps every line in `all`, newest first, and in exactly one source', () => {
    const lines = [line('song', 's1', { sourceTitle: 'A' }), line('youtube', 'y1', { sourceTitle: 'B' }), line('song', 's1', { sourceTitle: 'A' }), line('web', 'https://www.example.com/x')];
    const index = groupLines(lines);
    expect(index.all.map((l) => l.key)).toEqual([...lines].reverse().map((l) => l.key));
    expect(index.groups.flatMap((g) => g.sources.flatMap((s) => s.lines)).map((l) => l.key).sort()).toEqual(lines.map((l) => l.key).sort());
    expect(index.sourceCount).toBe(3);
  });

  it('orders the groups by kind and the sources by their newest line', () => {
    const index = groupLines([
      line('song', 'old', { sourceTitle: 'Old song' }),
      line('netflix', '1', { sourceTitle: 'Show' }),
      line('song', 'new', { sourceTitle: 'New song' }),
    ]);
    expect(index.groups.map((g) => g.label)).toEqual(['Netflix', 'Songs']);
    expect(index.groups[1].sources.map((s) => s.title)).toEqual(['New song', 'Old song']);
    expect(index.groups[1].count).toBe(2);
  });

  it('reads a source in time order when every line has a time, newest first otherwise', () => {
    const timed = groupLines([line('youtube', 'y', { startMs: 9000 }), line('youtube', 'y', { startMs: 1000 })]);
    expect(timed.groups[0].sources[0].lines.map((l) => l.startMs)).toEqual([1000, 9000]);
    const mixed = groupLines([line('web', 'p', { startMs: 9000 }), line('web', 'p', { startMs: null })]);
    expect(mixed.groups[0].sources[0].lines[0].createdAt > mixed.groups[0].sources[0].lines[1].createdAt).toBe(true);
  });

  it('counts the lines saved for a word', () => {
    const index = groupLines([line('song', 's', { wordId: 123400 }), line('song', 's'), line('song', 's', { wordId: 5 })]);
    expect(index.withWord).toBe(2);
    expect(index.groups[0].sources[0].withWord).toBe(2);
  });

  it('takes the title from a line that has one', () => {
    const index = groupLines([line('youtube', 'y', { sourceTitle: 'Enjoy Japanese' }), line('youtube', 'y')]);
    expect(index.groups[0].sources[0].title).toBe('Enjoy Japanese');
  });
});

describe('sourceTitle', () => {
  it('falls back to something that says what it is', () => {
    expect(sourceTitle(line('song', 's'))).toBe('A song');
    expect(sourceTitle(line('web', 'https://www.example.com/a?b=1'))).toBe('example.com');
    expect(sourceTitle(line('web', 'not a url'))).toBe('A page');
    expect(sourceTitle(line('file', 'lesson.mp4'))).toBe('lesson.mp4');
    expect(sourceTitle(line('youtube', 'y', { sourceTitle: '  Kept  ' }))).toBe('Kept');
  });
});

describe('linesOf', () => {
  const index = groupLines([line('song', 's', { sourceTitle: 'S' }), line('youtube', 'y', { sourceTitle: 'Y' })]);

  it('shows every line for "all", one source for a source', () => {
    expect(linesOf(index, ALL_LINES).lines).toHaveLength(2);
    const one = linesOf(index, 'song:s');
    expect(one.source?.title).toBe('S');
    expect(one.lines).toHaveLength(1);
  });

  it('falls back to every line for a source that is gone', () => {
    const gone = linesOf(index, 'song:deleted');
    expect(gone.choice).toBe(ALL_LINES);
    expect(gone.lines).toHaveLength(2);
  });
});

describe('countOf', () => {
  it('pluralises', () => {
    expect(countOf(1, 'line')).toBe('1 line');
    expect(countOf(2, 'line')).toBe('2 lines');
    expect(countOf(0, 'source')).toBe('0 sources');
  });
});
