import { getPattern } from '@/utils/grammarPatterns';
import {
  buildGrammarDrillSession,
  GRAMMAR_DRILL_PATTERN_GAP,
  type GrammarDrillItem,
  type GrammarDrillSentence,
  type GrammarDrillSessionInput,
  type GrammarDrillSource,
} from '@/utils/grammarDrillSession';
import type { Piece } from '@/utils/sentence';

const PARTICLES = new Set(['は', 'が', 'も', 'の', 'か', 'に', 'と', 'から', 'まで', 'へ', 'を', 'で']);
const VERBS: Record<string, [string, string, string]> = {
  読みます: ['読む', 'よむ', 'v5m'],
  行きます: ['行く', 'いく', 'v5k-s'],
  歩きます: ['歩く', 'あるく', 'v5k'],
  食べます: ['食べる', 'たべる', 'v1'],
  買います: ['買う', 'かう', 'v5u'],
  会います: ['会う', 'あう', 'v5u'],
  帰ります: ['帰る', 'かえる', 'v5r'],
};

/** A sentence from space-separated pieces: particles, polite verbs (VERBS), 。, and nouns. */
function pieces(spec: string): Piece[] {
  let start = 0;
  return spec.split(' ').map((text) => {
    const at = start;
    start += text.length;
    if (text === '。') return { kind: 'punctuation', text, start: at } as unknown as Piece;
    if (PARTICLES.has(text)) return { kind: 'grammar', text, start: at, grammar: { text, kind: 'particle' } } as unknown as Piece;
    const verb = VERBS[text];
    const [word, reading, conjugation] = verb ?? [text, text, null];
    return { kind: 'word', text, start: at, match: { word: { word, reading, conjugation }, steps: verb ? ['Polite'] : [] } } as unknown as Piece;
  });
}

let next = 0;
function sentence(spec: string, patterns: string[], source: GrammarDrillSource = 'lesson', key = `s:${(next += 1)}`): GrammarDrillSentence {
  const ps = pieces(spec);
  const attested = new Map<number, string[]>();
  ps.forEach((p, i) => {
    if (p.kind === 'grammar') attested.set(i, []);
  });
  return {
    key,
    source,
    text: ps.map((p) => p.text).join(''),
    pieces: ps,
    english: source === 'notes' ? null : 'An English line.',
    patterns,
    attested,
  };
}

const input = (sentences: GrammarDrillSentence[], more: Partial<GrammarDrillSessionInput> = {}): GrammarDrillSessionInput => ({
  lesson: 6,
  sentences,
  misses: [],
  lastPractised: new Map(),
  seed: 42,
  ...more,
});

/** Lesson 6 has wo-object and de-place; the rest are older. */
const RICH = '私 は 駅 で 本 を 読みます 。';
const BIG = [
  sentence(RICH, ['wa-topic', 'de-place', 'wo-object', 'masu']),
  sentence('私 は 本 を 読みます 。', ['wa-topic', 'wo-object', 'masu']),
  sentence('学校 へ 行きます 。', ['he-direction', 'masu']),
  sentence('友達 と 駅 から 歩きます 。', ['to-and', 'kara-made', 'masu']),
  sentence('友達 に 会います 。', ['ni-target', 'masu']),
  sentence('家 へ 帰ります 。', ['he-direction', 'masu']),
  sentence('田中 は 駅 まで 歩きます 。', ['wa-topic', 'kara-made', 'masu']),
  sentence('店 で パン を 買います 。', ['de-place', 'wo-object', 'masu']),
  sentence('先生 と 学校 へ 行きます 。', ['to-and', 'he-direction', 'masu']),
  sentence('母 に 会います 。', ['ni-target', 'masu']),
  sentence('私 は 家 で 食べます 。', ['wa-topic', 'de-place', 'masu']),
  sentence('部屋 で 本 を 読みます 。', ['de-place', 'wo-object', 'masu']),
  sentence('駅 から 学校 まで 歩きます 。', ['kara-made', 'masu']),
  sentence('妹 は 友達 と 帰ります 。', ['wa-topic', 'to-and', 'masu']),
];

const isLessonSix = (item: GrammarDrillItem) => getPattern(item.patternId)?.mnn === 6;

describe('buildGrammarDrillSession', () => {
  // The pattern is chosen first, then a sentence of it: richer ones more often, never the same one every time.
  it('takes richer sentences more often, not always', () => {
    const pool = [sentence('私 は 本 を 読みます 。', ['wa-topic', 'wo-object', 'masu']), sentence(RICH, ['wa-topic', 'de-place', 'wo-object', 'masu'], 'lesson', 's:rich')];
    const firsts = Array.from({ length: 100 }, (_, seed) => buildGrammarDrillSession(input(pool, { seed, misses: ['wo-object'] }))[0].key);
    const rich = firsts.filter((k) => k === 's:rich').length;
    expect(rich).toBeGreaterThan(50);
    expect(rich).toBeLessThan(100);
  });

  it('places lesson N apart, and never shortens the round for it', () => {
    // Lesson 12 has one pattern here (より): two items at most, with the gap; the round stays full.
    const older = BIG.map((s) => ({ ...s }));
    const more = sentence('駅 より 学校 へ 行きます 。', ['yori-comparison', 'he-direction', 'masu']);
    const again = sentence('家 より 駅 へ 帰ります 。', ['yori-comparison', 'he-direction', 'masu']);
    for (let seed = 0; seed < 50; seed += 1) {
      const items = buildGrammarDrillSession(input([...older, more, again], { lesson: 12, seed }));
      expect([seed, items.length]).toEqual([seed, 10]);
    }
  });

  it('blanks the missed point, else the one practised longest ago (never = oldest), lesson N on a tie', () => {
    const rich = [sentence(RICH, ['wa-topic', 'de-place', 'wo-object', 'masu'])];
    // At lesson 9 the sentence has no point of lesson N (ga-subject), so its share doesn't decide the blank.
    const at9 = { lesson: 9 };
    expect(buildGrammarDrillSession(input(rich, { ...at9, misses: ['wa-topic'] }))[0].patternId).toBe('wa-topic');
    const dates = new Map([
      ['wa-topic', '2026-11-29T10:00:00.000Z'],
      ['de-place', '2026-11-20T10:00:00.000Z'],
      ['wo-object', '2026-11-01T10:00:00.000Z'],
      ['masu', '2026-11-28T10:00:00.000Z'],
    ]);
    expect(buildGrammarDrillSession(input(rich, { ...at9, lastPractised: dates }))[0].patternId).toBe('wo-object');
    dates.delete('masu');
    expect(buildGrammarDrillSession(input(rich, { ...at9, lastPractised: dates }))[0].patternId).toBe('masu');
    // Nothing practised: one of lesson 6's points wins (the seed's pick between equals).
    expect(['de-place', 'wo-object']).toContain(buildGrammarDrillSession(input(rich))[0].patternId);
  });

  it('gives misses at most 3 items, and the missed patterns first', () => {
    const items = buildGrammarDrillSession(input(BIG, { misses: ['he-direction', 'ni-target', 'to-and', 'kara-made'] }));
    const missed = items.filter((i) => ['he-direction', 'ni-target', 'to-and', 'kara-made'].includes(i.patternId));
    expect(missed).toHaveLength(3);
    expect(['he-direction', 'ni-target', 'to-and', 'kara-made']).toContain(items[0].patternId);
  });

  it('gives lesson N at least 30%, even when its patterns were practised last', () => {
    const recent = new Map([
      ['wo-object', '2026-11-30T10:00:00.000Z'],
      ['de-place', '2026-11-30T10:00:00.000Z'],
    ]);
    for (const seed of [1, 2, 3, 4, 5]) {
      const items = buildGrammarDrillSession(input(BIG, { lastPractised: recent, seed }));
      expect(items.length).toBeGreaterThan(0);
      expect(items.filter(isLessonSix).length / items.length).toBeGreaterThanOrEqual(0.3);
    }
  });

  it('keeps 10 items at most, 2 per pattern, apart, each sentence once', () => {
    for (const seed of [1, 7, 99, 1234]) {
      const items = buildGrammarDrillSession(input(BIG, { seed }));
      expect(items.length).toBeLessThanOrEqual(10);
      expect(new Set(items.map((i) => i.key)).size).toBe(items.length);
      const at = new Map<string, number[]>();
      items.forEach((item, i) => at.set(item.patternId, [...(at.get(item.patternId) ?? []), i]));
      for (const positions of at.values()) {
        expect(positions.length).toBeLessThanOrEqual(2);
        if (positions.length === 2) expect(positions[1] - positions[0]).toBeGreaterThanOrEqual(GRAMMAR_DRILL_PATTERN_GAP);
      }
    }
  });

  it('gives a short session from a short pool, with no padding', () => {
    const items = buildGrammarDrillSession(input([sentence('学校 へ 行きます 。', ['he-direction', 'masu']), sentence('店 で パン を 買います 。', ['de-place', 'wo-object', 'masu'])]));
    expect(items.length).toBeGreaterThan(0);
    expect(items.length).toBeLessThanOrEqual(2);
  });

  it('carries what the screen needs', () => {
    const [item] = buildGrammarDrillSession(input([sentence(RICH, ['wa-topic', 'de-place', 'wo-object', 'masu'])], { lesson: 9, misses: ['masu'] }));
    expect(item).toMatchObject({ kind: 'form', patternId: 'masu', answer: '読みます', text: '私は駅で本を読みます。', hint: { written: '読む' }, ai: false, english: 'An English line.' });
    expect(item.text.slice(item.blank.start, item.blank.end)).toBe('読みます');
    expect(item.choices).toContain('読みます');
    expect(item.choices.length).toBeGreaterThanOrEqual(3);
  });

  it('Again leaves out the sentences of the session before', () => {
    const first = buildGrammarDrillSession(input(BIG));
    const again = buildGrammarDrillSession(input(BIG, { seed: 43, exclude: first.map((i) => i.key) }));
    expect(again.length).toBeGreaterThan(0);
    for (const item of again) expect(first.map((i) => i.key)).not.toContain(item.key);
  });

  it('gives the same session for the same seed', () => {
    const strip = (items: GrammarDrillItem[]) => items.map((i) => [i.key, i.patternId, i.choices.join('')]);
    expect(strip(buildGrammarDrillSession(input(BIG, { seed: 5 })))).toEqual(strip(buildGrammarDrillSession(input(BIG, { seed: 5 }))));
  });

  it('takes a pattern from notes lines first, particle items only', () => {
    const notes = sentence('私 は 駅 で 本 を 読みます 。', ['wa-topic', 'de-place', 'wo-object', 'masu'], 'notes', 'n:a');
    const items = buildGrammarDrillSession(input([notes, ...BIG], { misses: ['masu', 'wo-object'] }));
    const fromNotes = items.filter((i) => i.source === 'notes');
    expect(fromNotes.length).toBe(1);
    expect(fromNotes[0].kind).toBe('particle');
    // wo-object, missed, comes from the notes line (its best source), never from the corpus.
    expect(items.filter((i) => i.patternId === 'wo-object').every((i) => i.source === 'notes')).toBe(true);
    expect(items.some((i) => i.patternId === 'masu' && i.source === 'lesson')).toBe(true);
  });

  it('falls back to a pattern example (✦) only for a pattern nothing else has, once a session', () => {
    const examples = [
      sentence('友達 に 会います 。', ['ni-target', 'masu'], 'example', 'e:ni-target'),
      sentence('学校 へ 行きます 。', ['he-direction', 'masu'], 'example', 'e:he-direction'),
      sentence('私 は 本 を 読みます 。', ['wa-topic', 'wo-object', 'masu'], 'example', 'e:wo-object'),
    ];
    const items = buildGrammarDrillSession(input([sentence('店 で パン を 買います 。', ['de-place', 'wo-object', 'masu']), ...examples], { misses: ['ni-target', 'he-direction'] }));
    const ai = items.filter((i) => i.ai);
    expect(ai).toHaveLength(1);
    expect(ai[0].source).toBe('example');
    expect(ai[0].key).toBe(`e:${ai[0].patternId}`);
    expect(['ni-target', 'he-direction']).toContain(ai[0].patternId);
  });

  it('skips a particle blank the evidence no longer has (a stale pool entry)', () => {
    const stale = sentence('学校 へ 行きます 。', ['he-direction', 'masu']);
    const items = buildGrammarDrillSession(input([{ ...stale, attested: new Map() }], { misses: ['he-direction'] }));
    expect(items.map((i) => i.patternId)).toEqual(['masu']);
  });
});
