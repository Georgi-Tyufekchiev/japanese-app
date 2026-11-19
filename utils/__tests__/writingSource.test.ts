import { decodeWritingSource, encodeWritingSource, isWritingSource, type WritingSource } from '@/types/review';

describe('writing source route parameter', () => {
  it('round-trips every kind, the lesson page\'s included', () => {
    const sources: WritingSource[] = [
      { kind: 'all' },
      { kind: 'jlpt', level: 4 },
      { kind: 'list', listId: 3 },
      { kind: 'lesson', lesson: 12 },
    ];
    for (const source of sources) expect(decodeWritingSource(encodeWritingSource(source))).toEqual(source);
    expect(encodeWritingSource({ kind: 'lesson', lesson: 12 })).toBe('lesson:12');
  });

  it('falls back to all kanji for a lesson that does not exist or is not a number', () => {
    for (const value of ['lesson:0', 'lesson:51', 'lesson:x', 'lesson:', 'lesson:2.5', 'nonsense', undefined]) {
      expect(decodeWritingSource(value)).toEqual({ kind: 'all' });
    }
    expect(isWritingSource({ kind: 'lesson', lesson: 50 })).toBe(true);
    expect(isWritingSource({ kind: 'lesson' })).toBe(false);
  });
});
