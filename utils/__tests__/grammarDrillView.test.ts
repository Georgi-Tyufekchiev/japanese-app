import type { FuriganaSegment, Word } from '@/types/kanji';
import type { GrammarDrillItem } from '@/utils/grammarDrillSession';
import {
  grammarBlank,
  grammarChoiceFurigana,
  grammarDrillLine,
  grammarDrillTitle,
  grammarHintFurigana,
  grammarHintLabel,
  grammarMissChip,
  patternPracticeLesson,
  replyLines,
  resolveDrillStart,
} from '@/utils/grammarDrillView';
import { rubyPlainText } from '@/utils/ruby';
import type { Piece } from '@/utils/sentence';
import { createRandom } from '@/utils/daily/seed';
import { prepareExercise } from '@/utils/grammarWorkbook';
import { workbook } from '@/utils/workbook';

const word = (written: string, furigana: FuriganaSegment[], conjugation: string | null) =>
  ({ word: written, reading: furigana.map((s) => s.reading ?? s.text).join(''), furigana, conjugation }) as unknown as Word;

const IKU = word('行く', [{ text: '行', reading: 'い' }, { text: 'く' }], 'v5k-s');
const KURU = word('来る', [{ text: '来', reading: 'く' }, { text: 'る' }], 'vk');

const wordPiece = (text: string, start: number, w: Word, furigana: FuriganaSegment[]): Piece =>
  ({ kind: 'word', text, start, match: { word: w, steps: [] }, furigana, alternatives: [] }) as unknown as Piece;

/** 学校に行きます。 broken down. */
const PIECES: Piece[] = [
  wordPiece('学校', 0, word('学校', [{ text: '学校', reading: 'がっこう' }], null), [{ text: '学校', reading: 'がっこう' }]),
  { kind: 'grammar', text: 'に', start: 2, furigana: [{ text: 'に' }] } as unknown as Piece,
  wordPiece('行きます', 3, IKU, [{ text: '行', reading: 'い' }, { text: 'きます' }]),
  { kind: 'punctuation', text: '。', start: 7 },
];

const base = { key: 's:1', source: 'lesson', patternId: 'ni-target', text: '学校に行きます。', pieces: PIECES, english: 'I go to school.', ai: false } as const;

const particle: GrammarDrillItem = {
  ...base,
  kind: 'particle',
  blank: { index: 1, count: 1, start: 2, end: 3 },
  answer: 'に',
  choices: ['に', 'で', 'を'],
  hint: null,
};

const form: GrammarDrillItem = {
  ...base,
  kind: 'form',
  patternId: 'masu',
  blank: { index: 2, count: 1, start: 3, end: 7 },
  answer: '行きます',
  choices: ['行きました', '行きます', '行きません'],
  hint: { written: '行く', reading: 'いく' },
};

describe('grammarDrillLine', () => {
  it('blanks the asked piece, keeps furigana on every other kanji, and reads the blank as "blank"', () => {
    const line = grammarDrillLine(particle, false);
    expect(line.segments).toEqual([
      { text: '学校', reading: 'がっこう' },
      { text: '＿' },
      { text: '行', reading: 'い' },
      { text: 'きます' },
      { text: '。' },
    ]);
    expect(rubyPlainText(line.segments).slice(line.highlight.start, line.highlight.end)).toBe('＿');
    expect(line.spoken).toBe('学校 (がっこう), blank, 行 (い)きます。');
  });

  it('fills the blank with the answer once answered, the answer highlighted', () => {
    const line = grammarDrillLine(form, true);
    expect(rubyPlainText(line.segments)).toBe('学校に行きます。');
    expect(line.segments).toContainEqual({ text: '行', reading: 'い' });
    expect(line.highlight).toEqual({ start: 3, end: 7 });
    expect(line.spoken).not.toContain('blank');
  });

  it('blanks a form over all its kanji', () => {
    const line = grammarDrillLine(form, false);
    expect(rubyPlainText(line.segments)).toBe(`学校に＿＿＿＿。`);
    expect(line.segments.filter((s) => s.reading)).toEqual([{ text: '学校', reading: 'がっこう' }]);
  });
});

describe('grammarChoiceFurigana', () => {
  it('leaves kana particle choices plain', () => {
    expect(grammarChoiceFurigana(particle, 'で')).toBeUndefined();
  });

  it('reads the answer as the sentence does and the other forms from the same dictionary word', () => {
    expect(grammarChoiceFurigana(form, '行きます')).toEqual([{ text: '行', reading: 'い' }, { text: 'きます' }]);
    expect(grammarChoiceFurigana(form, '行きました')).toEqual([{ text: '行', reading: 'い' }, { text: 'きました' }]);
  });

  it('follows 来る’s reading through its forms', () => {
    const kuru: GrammarDrillItem = {
      ...form,
      text: '来ます',
      pieces: [wordPiece('来ます', 0, KURU, [{ text: '来', reading: 'き' }, { text: 'ます' }])],
      blank: { index: 0, count: 1, start: 0, end: 3 },
      answer: '来ます',
      choices: ['来ます', '来ません', '来ない'],
      hint: { written: '来る', reading: 'くる' },
    };
    expect(grammarChoiceFurigana(kuru, '来ません')).toEqual([{ text: '来', reading: 'き' }, { text: 'ません' }]);
    expect(grammarChoiceFurigana(kuru, '来ない')).toEqual([{ text: '来', reading: 'こ' }, { text: 'ない' }]);
  });

  it('draws a choice plain when its kanji cannot be read', () => {
    expect(grammarChoiceFurigana(form, '見ました')).toEqual([{ text: '見ました' }]);
  });
});

describe('grammarHintFurigana', () => {
  it('gives a particle item no hint', () => {
    expect(grammarHintFurigana(particle)).toBeNull();
  });

  it('reads the dictionary form from the dictionary word', () => {
    expect(grammarHintFurigana(form)).toEqual({ segments: IKU.furigana, conjugation: 'v5k-s' });
  });

  it('falls back to the hint’s own reading', () => {
    const noWord: GrammarDrillItem = { ...form, hint: { written: '勉強', reading: 'べんきょう' } };
    expect(grammarHintFurigana(noWord)?.segments).toEqual([{ text: '勉強', reading: 'べんきょう' }]);
  });
});

describe('grammarBlank and grammarHintLabel', () => {
  it('draws the blank as wide as the answer', () => {
    expect(grammarBlank('に')).toBe('＿');
    expect(grammarBlank('行きます')).toBe('＿＿＿＿');
  });

  it('labels a verb’s hint the dictionary form and a noun’s hint the noun', () => {
    expect(grammarHintLabel(particle)).toBeNull();
    expect(grammarHintLabel(form)).toBe('Dictionary form');
    const desu = word('です', [{ text: 'です' }], 'cop');
    const noun: GrammarDrillItem = {
      ...form,
      text: '学生です。',
      pieces: [
        wordPiece('学生', 0, word('学生', [{ text: '学生', reading: 'がくせい' }], null), [{ text: '学生', reading: 'がくせい' }]),
        wordPiece('です', 2, desu, [{ text: 'です' }]),
        { kind: 'punctuation', text: '。', start: 4 },
      ] as Piece[],
      blank: { index: 1, count: 1, start: 2, end: 4 },
      answer: 'です',
      hint: { written: '学生', reading: 'がくせい' },
    };
    expect(grammarHintLabel(noun)).toBe('Noun');
  });
});

describe('grammarDrillTitle and grammarMissChip', () => {
  it('names the item’s kind', () => {
    expect(grammarDrillTitle(particle)).toBe('Particles');
    expect(grammarDrillTitle(form)).toBe('Forms');
  });

  it('puts a pattern’s Japanese over its gloss, an English title’s name over the rest', () => {
    expect(grammarMissChip('ni-target')).toEqual({ label: 'に', detail: 'Time, destination, existence', furigana: undefined });
    expect(grammarMissChip('volitional')).toEqual({ label: 'Volitional', detail: 'let’s, I’ll' });
    expect(grammarMissChip('no-such-pattern')).toBeNull();
  });
});

describe('resolveDrillStart', () => {
  const at = (lesson: number, mode?: string, ready = true, pattern?: string) =>
    resolveDrillStart({ mode, pattern }, lesson, ready, workbook);

  it('starts the lesson’s own exercises, else the sentence drill, else a review', () => {
    expect(at(11, 'start')).toBe('lesson');
    expect(at(20, 'start')).toBe('classic');
    expect(at(20, 'start', false)).toBe('mixed');
  });

  it('takes a named round only when it has something to ask', () => {
    expect(at(5, 'lesson')).toBe('lesson');
    expect(at(13, 'lesson')).toBeNull();
    expect(at(13, 'mixed')).toBe('mixed');
    expect(at(5, 'classic')).toBe('classic');
    expect(at(5, 'classic', false)).toBeNull();
    expect(at(11, 'scene')).toBe('scene');
    expect(at(1, 'scene')).toBeNull();
    expect(at(13, 'pattern', true, 'qword-ka')).toBeNull();
    expect(at(11, 'pattern', true, 'gurai-goro')).toBe('pattern:gurai-goro');
    expect(at(11, 'pattern', true, 'duration')).toBe('pattern:duration');
    expect(at(4, 'pattern', true, 'duration')).toBeNull();
  });

  it('leaves the options page for no mode, an unknown one or no pattern', () => {
    for (const mode of [undefined, '', 'nonsense', 'toString', 'pattern']) expect(at(11, mode)).toBeNull();
    expect(resolveDrillStart({ mode: ['lesson'] }, 11, true, workbook)).toBeNull();
  });
});

describe('patternPracticeLesson', () => {
  // no-possessive is taught in lesson 1; its first exercises come later.
  const first = Math.min(...workbook.filter((e) => e.patternId === 'no-possessive').map((e) => e.lesson));

  it('uses the later of the pattern’s lesson and the learner’s', () => {
    expect(first).toBeGreaterThan(1);
    expect(patternPracticeLesson('no-possessive', 1, 11, workbook)).toBe(11);
    expect(patternPracticeLesson('duration', 11, 4, workbook)).toBe(11);
    expect(patternPracticeLesson('duration', 11, null, workbook)).toBe(11);
  });

  it('offers nothing without an exercise that early, or a lesson in the book', () => {
    expect(patternPracticeLesson('no-possessive', 1, null, workbook)).toBeNull();
    expect(patternPracticeLesson('no-possessive', 1, first - 1, workbook)).toBeNull();
    expect(patternPracticeLesson('rashii', 32, 50, workbook)).toBeNull();
    expect(patternPracticeLesson('duration', null, 11, workbook)).toBeNull();
  });
});

describe('replyLines', () => {
  const turns = (key: string) => replyLines(prepareExercise(workbook.find((e) => e.key === key)!, createRandom(1)));

  it('pins the turns of the long dialogues', () => {
    const long = workbook.filter((e) => e.prompt.split('\n').length > 2).map((e) => e.key);
    expect(long).toEqual(['w:i-see', 'w:wine', 'w:check-time', 'w:tomorrow', 'w:lunch-plan']);
    expect(turns('w:i-see')).toEqual([false, true, false]);
    expect(turns('w:check-time')).toEqual([false, true, false]);
    expect(turns('w:wine')).toEqual([false, true, false, true]);
    expect(turns('w:tomorrow')).toEqual([false, true, false, true]);
    // The second speaker carries on in the third line.
    expect(turns('w:lunch-plan')).toEqual([false, true, true]);
  });
});

