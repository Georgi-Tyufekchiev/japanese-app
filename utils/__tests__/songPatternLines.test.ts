import { clearFinds } from '../clearPatterns';
import { GRAMMAR_PATTERNS } from '../grammarPatterns';
import type { FeedLine, SongPiece } from '../reelsFeed';
import { patternName, pickSongPatternLines, type PatternSong } from '../songPatternLines';

// Invented lines only.
const w = (surface: string, wordId: number, more: Partial<SongPiece> = {}): SongPiece => ({ surface, reading: null, kind: 'word', wordId, gloss: `m${wordId}`, furigana: [{ text: surface, reading: null }], ...more });
const g = (surface: string, ...patterns: string[]): SongPiece => ({ surface, reading: null, kind: 'grammar', wordId: null, gloss: 'g', furigana: [{ text: surface, reading: null }], patterns });
const gap: SongPiece = { surface: ' ', reading: null, kind: 'punct', wordId: null, gloss: null, furigana: [] };
const verb = (surface: string, wordId: number, dict: string, form?: string, patterns?: string[]): SongPiece =>
  w(surface, wordId, { predicate: true, base: [{ text: dict, reading: null }], ...(form ? { form } : {}), ...(patterns ? { patterns } : {}) });
const line = (i: number, pieces: SongPiece[]): FeedLine => ({ i, tMs: i * 5000, text: pieces.map((p) => p.surface).join(''), jp: true, repeat: 1, firstIndex: i, pieces });
const found = (id: string, pieces: SongPiece[]) => clearFinds(id, pieces).map((f) => pieces.slice(f.from, f.to + 1).map((p) => p.surface).join(''));

describe('clearFinds: only what the lesson teaches', () => {
  it('と between two things, not after a quote', () => {
    expect(found('to-and', [w('犬', 1), g('と', 'to-and'), w('猫', 2)])).toEqual(['と']);
    expect(found('to-and', [w('いつ', 1), g('と', 'to-and'), verb('聞けない', 2, '聞く', 'Potential · Negative')])).toEqual([]);
  });
  it('が欲しい, not て欲しい', () => {
    const want = w('欲しい', 2, { predicate: true, patterns: ['hoshii'] });
    expect(found('hoshii', [w('傘', 1), g('が'), want])).toEqual(['欲しい']);
    expect(found('hoshii', [verb('知って', 1, '知る', 'て-form'), want])).toEqual([]);
  });
  it('ている of a verb, not 元気でいる', () => {
    expect(found('te-iru', [verb('飛んでいる', 1, '飛ぶ', 'ている', ['te-iru'])])).toEqual(['飛んでいる']);
    expect(found('te-iru', [w('元気でいて', 1, { predicate: true, base: [{ text: '元気', reading: null }], patterns: ['te-iru'] })])).toEqual([]);
  });
  it('a verb before a noun only when no line ends between them', () => {
    const sing = verb('歌う', 1, '歌う', undefined, ['noun-modification']);
    const bird = w('鳥', 2, { patterns: ['noun-modification'] });
    expect(found('noun-modification', [sing, bird])).toEqual(['歌う鳥']);
    expect(found('noun-modification', [sing, gap, bird])).toEqual([]);
  });
  it('can or is done: the forms that look the same are left out', () => {
    expect(found('potential', [verb('食べられる', 1, '食べる', 'Potential', ['potential', 'passive'])])).toEqual([]);
    expect(found('potential', [verb('泳げる', 1, '泳ぐ', 'Potential', ['potential'])])).toEqual(['泳げる']);
  });
  it('a pattern nobody read over is not shown', () => {
    expect(found('demo-example', [w('茶', 1), g('でも', 'demo-example')])).toEqual([]);
    expect(GRAMMAR_PATTERNS.some((p) => p.id === 'demo-example')).toBe(true);
  });
});

describe('pickSongPatternLines', () => {
  const costs = new Map([
    [1, 0],
    [2, 0],
    [3, 3],
  ] as const);
  const mo = (i: number, a: number, b: number): FeedLine => line(i, [w(`花${a}`, a), g('も', 'mo-also'), w(`風${b}`, b)]);
  const song = (slug: string, lines: FeedLine[], english?: Record<number, string>, machine = false): PatternSong => ({ slug, title: `Song ${slug}`, artist: 'Invented', lines, ...(english ? { translation: { lines: english, source: machine ? 'machine' : 'paste' } } : {}) });
  const pick = (songs: PatternSong[], ids = ['mo-also']) => pickSongPatternLines(songs, ids, new Map(), { costs, lesson: 1 });

  it('the nearest line first, with its mark and where to play it', () => {
    const [first, second] = pick([song('7', [mo(0, 1, 3), mo(4, 1, 2)], { 0: 'Hard', 4: 'Easy' })]);
    expect(first).toMatchObject({ slug: '7', line: 4, english: 'Easy', machine: false, patternId: 'mo-also', artist: 'Invented' });
    expect(first.marks.map((m) => first.segments.map((s) => s.text).join('').slice(m.start, m.end))).toEqual(['も']);
    expect(second.line).toBe(0);
  });
  it("a line with English before one without; Apple's keeps its mark", () => {
    const got = pick([song('1', [mo(0, 1, 2)]), song('2', [line(0, [w('雪', 1), g('も', 'mo-also'), w('空', 2)])], { 0: 'Snow too' }, true)]);
    expect(got.map((l) => [l.slug, l.machine])).toEqual([
      ['2', true],
      ['1', false],
    ]);
  });
  it("the PC's English: marked, over Apple's, under a person's, and no part of the phrases", () => {
    const at = (i: number) => mo(i, 1, 2);
    const hinted = (own?: Record<number, string>, machine = false): PatternSong => ({ ...song('1', [at(0)], own, machine), hints: { 0: 'PC line' } });
    expect(pick([hinted()])[0]).toMatchObject({ english: 'PC line', machine: true });
    expect(pick([hinted({ 0: 'Apple line' }, true)])[0]).toMatchObject({ english: 'PC line', machine: true });
    expect(pick([hinted({ 0: 'Human line' })])[0]).toMatchObject({ english: 'Human line', machine: false });
    // a person's line comes before the PC's, a line with the PC's before one without
    const other = (slug: string, english?: Record<number, string>): PatternSong => ({ ...song(slug, [line(0, [w(`雪${slug}`, 1), g('も', 'mo-also'), w('空', 2)])], english) });
    expect(pick([hinted(), other('2', { 0: 'Snow too' }), other('3')]).map((l) => l.slug)).toEqual(['2', '1', '3']);
    // one English over two lines joins them only when a person wrote it
    const two = [line(0, [w('花', 1), g('も', 'mo-also'), w('空', 2)]), line(1, [w('風', 1), g('も', 'mo-also'), w('鳥', 2)])];
    const same = { 0: 'One sentence', 1: 'One sentence' };
    expect(pick([{ ...song('1', two), hints: same }])).toHaveLength(pick([song('1', two)]).length);
    expect(pick([song('1', two, same)]).length).toBeLessThan(pick([song('1', two)]).length);
  });

  it('patterns take turns and no line comes twice', () => {
    const both = line(0, [w('犬', 1), g('と', 'to-and'), w('猫', 2), g('も', 'mo-also'), w('鳥', 2)]);
    const got = pick([song('1', [both, mo(1, 1, 2)]), song('2', [both])], ['mo-also', 'to-and']);
    expect(got.map((l) => l.patternId).sort()).toEqual(['mo-also', 'to-and']);
    expect(new Set(got.map((l) => l.text)).size).toBe(got.length);
  });
  it('names the pattern in Japanese', () => {
    expect(patternName('mo-also')).toContain('も');
  });
});
