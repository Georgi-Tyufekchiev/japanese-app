import {
  checkCrossword,
  checkTemplate,
  clueNumbers,
  crosswordKana,
  fillTemplate,
  generateCrossword,
  gridSlots,
  type CrosswordWord,
} from '@/utils/daily/crossword';
import {
  crosswordDaysLeft,
  crosswordForDay,
  packGrid,
  unpackGrid,
  type CrosswordLevelFile,
} from '@/utils/daily/crosswordFile';
import { CROSSWORD_TEMPLATES, MAX_RUN } from '@/utils/daily/crosswordTemplates';
import { addDays } from '@/utils/daily/rotation';

describe('crossword cells', () => {
  it('writes readings in katakana with small kana full size and ー its own cell', () => {
    expect(crosswordKana('きょう')).toBe('キヨウ');
    expect(crosswordKana('がっこう')).toBe('ガツコウ');
    expect(crosswordKana('コーヒー')).toBe('コーヒー');
    expect(crosswordKana('ティーシャツ')).toBe('テイーシヤツ');
    expect(crosswordKana('ＣＤ')).toBeNull();
  });
});

describe('templates', () => {
  it('keep the rules: symmetric, no blocks side by side or in corners, connected, every cell in a word', () => {
    for (const [size, templates] of Object.entries(CROSSWORD_TEMPLATES)) {
      expect(templates.length).toBeGreaterThanOrEqual(6);
      for (const t of templates) {
        expect(t).toHaveLength(Number(size));
        expect(checkTemplate(t, MAX_RUN[Number(size) as 5])).toEqual([]);
      }
      expect(new Set(templates.map((t) => t.join('/'))).size).toBe(templates.length);
    }
  });

  it('catches a broken template', () => {
    expect(checkTemplate(['#....', '.....', '.....', '.....', '....#'])).toContain('a block in a corner');
    expect(checkTemplate(['.....', '.##..', '.....', '..##.', '.....'])).toContain('blocks side by side at 1,1');
    expect(checkTemplate(['.....', '.#...', '.....', '.....', '.....'])).toContain('not symmetric at 1,1');
    expect(checkTemplate(['..#..', '.#.#.', '#...#', '.#.#.', '..#..'])).toEqual(
      expect.arrayContaining(['the cells are not connected']),
    );
    expect(checkTemplate(['.....', '.....', '.....', '.....', '.....'], 4)).toContain('a word longer than 4');
  });

  it('numbers the cells that start a word, in reading order', () => {
    const numbers = clueNumbers(['..#', '...', '#..']);
    expect([...numbers]).toEqual([
      [0, 1],
      [1, 2],
      [3, 3],
      [5, 4],
      [7, 5],
    ]);
  });
});

const word = (wordId: number, reading: string, usage = 10): CrosswordWord => ({
  wordId,
  answer: crosswordKana(reading)!,
  usage,
  word: reading,
  reading,
  clue: { kind: 'meaning', gloss: reading },
});

describe('fill and checker', () => {
  // アイ / ウエ across, アウ / イエ down.
  const words = [word(1, 'あい'), word(2, 'うえ'), word(3, 'あう'), word(4, 'いえ'), word(5, 'かき')];

  it('fills a template with distinct answers', () => {
    const fill = fillTemplate(['..', '..'], words, { seed: 1, maxSteps: 100 });
    expect(fill).not.toBeNull();
    expect(new Set(fill!.words.map((w) => w.answer)).size).toBe(4);
    expect(fill!.words.map((w) => w.answer)).not.toContain('カキ');
  });

  it('leaves out excluded answers', () => {
    expect(fillTemplate(['..', '..'], words, { seed: 1, maxSteps: 100, exclude: new Set(['アイ']) })).toBeNull();
  });

  it('gives up when the steps run out', () => {
    expect(fillTemplate(['..', '..'], [word(1, 'あい')], { seed: 1, maxSteps: 100 })).toBeNull();
  });

  it('makes the same grid for the same day', () => {
    const pool = ['あい', 'いう', 'うえ', 'えお', 'おあ', 'あう', 'いえ', 'うお', 'えあ', 'おい'].map((r, i) => word(i + 1, r));
    const a = generateCrossword('2026-11-04', 5, [['..', '..']], pool, 'v1');
    expect(a).not.toBeNull();
    expect(generateCrossword('2026-11-04', 5, [['..', '..']], pool, 'v1')).toEqual(a);
    expect(checkCrossword(a!)).toEqual([]);
  });

  it("rests the last days' answers, unless no grid fills without them", () => {
    const pool = ['あい', 'いう', 'うえ', 'えお', 'おあ', 'あう', 'いえ', 'うお', 'えあ', 'おい'].map((r, i) => word(i + 1, r));
    const first = generateCrossword('2026-11-04', 5, [['..', '..']], pool, 'v1')!;
    const rested = new Set(first.entries.slice(0, 1).map((e) => e.answer));
    const next = generateCrossword('2026-11-04', 5, [['..', '..']], pool, 'v1', new Map(), rested)!;
    expect(next.entries.map((e) => e.answer)).not.toContain([...rested][0]);
    const all = new Set(pool.map((w) => w.answer));
    expect(generateCrossword('2026-11-04', 5, [['..', '..']], pool, 'v1', new Map(), all)).not.toBeNull();
  });

  it('rejects an answer twice, a wrong cell, a missing entry or a word outside the level', () => {
    const pool = ['あい', 'いう', 'うえ', 'えお', 'おあ', 'あう', 'いえ', 'うお', 'えあ', 'おい'].map((r, i) => word(i + 1, r));
    const grid = generateCrossword('2026-11-04', 5, [['..', '..']], pool, 'v1')!;
    const wrong = { ...grid, entries: grid.entries.map((e, i) => (i === 0 ? { ...e, answer: 'カキ' } : e)) };
    expect(checkCrossword(wrong).some((p) => p.includes("doesn't match the cells"))).toBe(true);
    expect(checkCrossword({ ...grid, entries: grid.entries.slice(1) })[0]).toMatch(/entries for 4 words/);
    const twice = { ...grid, entries: grid.entries.map((e) => ({ ...e, answer: grid.entries[0].answer })) };
    expect(checkCrossword(twice)).toContain('an answer twice');
    expect(checkCrossword(grid, (e) => e.wordId !== grid.entries[0].wordId)).toContain(
      `${grid.entries[0].word} (${grid.entries[0].answer}) is not a word of the level`,
    );
  });
});

describe('the file', () => {
  const pool = ['あい', 'いう', 'うえ', 'えお', 'おあ', 'あう', 'いえ', 'うお', 'えあ', 'おい'].map((r, i) => word(i + 1, r));
  const grids = [0, 1, 2].map((i) => generateCrossword(addDays('2026-11-04', i), 3, [['..', '..']], pool, 'v1')!);
  const file: CrosswordLevelFile = {
    format: 1,
    level: 3,
    dictVersion: 'v1',
    start: '2026-11-04',
    grids: grids.map((g) => packGrid(g, 'v1', 3)),
  };

  it('stores a grid compactly and reads it back as it was', () => {
    for (const g of grids) expect(unpackGrid(file, packGrid(g, 'v1', 3))).toEqual(g);
    const sentence = { ...grids[0], entries: grids[0].entries.map((e) => ({ ...e, clue: { kind: 'sentence' as const, text: '（　）だ。', gloss: e.word } })) };
    expect(unpackGrid(file, packGrid(sentence, 'v1', 3))).toEqual(sentence);
    expect(packGrid({ ...grids[0], dict: 'v0' }, 'v1', 3).dict).toBe('v0');
  });

  it('gives each day its grid, and cycles with an offset outside the file', () => {
    expect(crosswordForDay(file, '2026-11-05').day).toBe('2026-11-05');
    expect(crosswordDaysLeft(file, '2026-11-04')).toBe(2);
    expect(crosswordDaysLeft(file, '2026-11-07')).toBe(-1);
    const later = [0, 1, 2, 3, 4, 5].map((i) => crosswordForDay(file, addDays('2026-11-07', i)).day);
    expect(new Set(later.slice(0, 3)).size).toBe(3);
    expect(crosswordForDay(file, '2026-11-01').day).toMatch(/^2026-11-0[456]$/);
  });

  it('has a slot for every entry', () => {
    for (const g of grids) expect(gridSlots(g.rows)).toHaveLength(g.entries.length);
  });
});
