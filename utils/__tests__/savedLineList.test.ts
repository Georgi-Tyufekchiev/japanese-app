import { groupSavedLines, savedLineSectionFact, savedLineSections, searchSavedLines, type SavedLine, type SavedLineSource } from '../savedLines';

/** Invented lines only. */
const line = (day: number, text: string, sourceKind: SavedLineSource, sourceRef: string, more: Partial<SavedLine> = {}): SavedLine => ({
  key: `${sourceRef}:${text}`,
  text,
  translation: '',
  translationBy: null,
  card: null,
  wordId: null,
  sourceKind,
  sourceRef,
  sourceTitle: '',
  startMs: null,
  endMs: null,
  createdAt: `2026-12-${String(day).padStart(2, '0')}T10:00:00.000Z`,
  updatedAt: '2026-12-01T10:00:00.000Z',
  ...more,
});

const entries = groupSavedLines([
  line(1, '空が青い', 'song', 'lrclib:1', { sourceTitle: 'Test Band · Blue Road' }),
  line(2, '犬が走る', 'youtube', 'abcdefghijk', { sourceTitle: 'Invented Channel', translation: 'The Dog Runs' }),
  line(3, '雨の朝', 'song', 'lrclib:1', { sourceTitle: 'Test Band · Blue Road' }),
  line(4, '本を読む', 'text', 'notes.txt', { wordId: 7 }),
]);

describe('saved lines by source', () => {
  it('has a section per source, the newest line first', () => {
    const sections = savedLineSections(entries);
    expect(sections.map((s) => [s.title, savedLineSectionFact(s)])).toEqual([
      ['notes.txt', 'Text · 1 line'],
      ['Test Band · Blue Road', 'Song · 2 lines'],
      ['Invented Channel', 'YouTube · 1 line'],
    ]);
    expect(sections[1].data.map((e) => e.line.text)).toEqual(['雨の朝', '空が青い']);
  });

  it('searches the line, its English, the source and the saved words', () => {
    const found = (query: string) =>
      searchSavedLines(entries, query, (e) => (e.wordIds.includes(7) ? ['読む', 'よむ'] : [])).map((e) => e.line.text);
    expect(found('青い')).toEqual(['空が青い']);
    expect(found('  the dog ')).toEqual(['犬が走る']);
    expect(found('ＢＬＵＥ road')).toEqual(['雨の朝', '空が青い']);
    expect(found('よむ')).toEqual(['本を読む']);
    expect(found('zzz')).toEqual([]);
    expect(found(' ')).toHaveLength(4);
  });
});
