import { COURSE_PRESETS } from '@/utils/coursePresets';
import { lessonPatterns } from '@/utils/grammarPatterns';
import type { Sense, WordKnowledge } from '@/types/kanji';
import {
  lessonContent,
  lessonGroupCount,
  lessonLineGroups,
  lessonListName,
  lessonPagePart,
  lessonSummary,
  lessonWordGroups,
  parseLessonLists,
  type GroupableLessonLine,
  type GroupableLessonWord,
} from '@/utils/lessonPage';
import { lessonNoteKey } from '@/utils/lessonNotes';

const MNN = COURSE_PRESETS[0];

describe('lessonContent', () => {
  it('holds the lesson words, expressions, patterns and the kanji of its words', () => {
    const content = lessonContent(MNN, 4);
    expect(content.lesson).toBe(4);
    expect(content.words.map((w) => w.text)).toEqual(['起きる', '寝る', '働く', '休む', '勉強', '終わる']);
    expect(content.expressions.map((w) => w.text)).toContain('大変');
    expect(content.patterns).toEqual(lessonPatterns(4));
    expect(content.patterns.length).toBeGreaterThan(0);
    expect(content.patterns.every((p) => p.points.length > 0)).toBe(true);
    // Distinct, in order of first appearance, kanji only.
    expect(content.kanji.slice(0, 4)).toEqual(['起', '寝', '働', '休']);
    expect(new Set(content.kanji).size).toBe(content.kanji.length);
    expect(content.kanji).not.toContain('る');
  });

  it('adds the kanji of extra spellings (the linked list) without repeating any', () => {
    const base = lessonContent(MNN, 4).kanji;
    const more = lessonContent(MNN, 4, ['学生', '休み']).kanji;
    expect(more.slice(0, base.length)).toEqual(base);
    expect(more).toEqual(expect.arrayContaining(['学', '生']));
    expect(more.filter((k) => k === '休')).toHaveLength(1);
  });

  it('gives an empty lesson (no words) when the preset does not hold it, but still its patterns', () => {
    const content = lessonContent(MNN, 49);
    expect(content.words).toEqual([]);
    expect(content.expressions).toEqual([]);
    expect(content.kanji).toEqual([]);
    expect(content.patterns).toEqual(lessonPatterns(49));
  });
});

describe('lessonSummary', () => {
  it('reads like the line at the top of the page', () => {
    expect(lessonSummary({ wordsTotal: 14, wordsKnown: 9, kanjiTotal: 5, kanjiStarted: 3, patterns: 4 })).toBe(
      '9 of 14 words known · 3 kanji started · 4 patterns',
    );
  });

  it('counts only the kanji the learner has started, never the whole set', () => {
    // The page lists started kanji alone, so there is no "of 5"; none started leaves the part out.
    expect(lessonSummary({ wordsTotal: 14, wordsKnown: 9, kanjiTotal: 5, kanjiStarted: 0, patterns: 4 })).toBe(
      '9 of 14 words known · 4 patterns',
    );
    expect(lessonSummary({ wordsTotal: 3, wordsKnown: 0, kanjiTotal: 40, kanjiStarted: 1, patterns: 0 })).toBe(
      '0 of 3 words known · 1 kanji started',
    );
  });

  it('uses the singular and leaves out parts with nothing in them', () => {
    expect(lessonSummary({ wordsTotal: 1, wordsKnown: 0, kanjiTotal: 0, kanjiStarted: 0, patterns: 1 })).toBe(
      '0 of 1 word known · 1 pattern',
    );
    expect(lessonSummary({ wordsTotal: 0, wordsKnown: 0, kanjiTotal: 2, kanjiStarted: 2, patterns: 0 })).toBe('2 kanji started');
    expect(lessonSummary({ wordsTotal: 0, wordsKnown: 0, kanjiTotal: 0, kanjiStarted: 0, patterns: 0 })).toBe(
      'Nothing in this lesson yet',
    );
  });
});

describe('parseLessonLists', () => {
  it('keeps lessons 1-50 with a list name and drops everything else', () => {
    expect(
      parseLessonLists({ '12': ' MNN 12 · words ', 3: 'Three', '0': 'no', '51': 'no', x: 'no', '5': 7, '6': '  ', '2.5': 'no' }),
    ).toEqual({ 12: 'MNN 12 · words', 3: 'Three' });
  });

  it('gives an empty object for anything that is not an object', () => {
    for (const value of [undefined, null, 'x', 4, ['a']]) expect(parseLessonLists(value)).toEqual({});
  });
});

describe('lessonListName', () => {
  it('names the list after the course and the lesson', () => {
    expect(lessonListName(COURSE_PRESETS[0], 12)).toBe('MNN 12 · words');
  });
});

describe('lessonNoteKey', () => {
  it('is the kind and a hash of the text, the same for the same note on every device', () => {
    expect(lessonNoteKey('line', '学生[がくせい]です。')).toBe(lessonNoteKey('line', '学生[がくせい]です。'));
    expect(lessonNoteKey('line', 'ねこです。')).toMatch(/^l:[0-9a-f]{8}$/);
    expect(lessonNoteKey('word', 'ねこ')).toMatch(/^w:[0-9a-f]{8}$/);
    expect(lessonNoteKey('word', 'ねこ')).not.toBe(lessonNoteKey('line', 'ねこ'));
    // Composed and decomposed kana are one note.
    expect(lessonNoteKey('word', 'が')).toBe(lessonNoteKey('word', 'が'));
  });
});

describe('lessonWordGroups', () => {
  const sense = (...pos: string[]): Sense[] => [{ pos, glosses: [], misc: [] }];
  const word = (
    name: string,
    source: GroupableLessonWord['source'],
    conjugation: string | null,
    pos: string[],
    knowledge: WordKnowledge = 'new',
  ) => ({ name, source, knowledge, word: { conjugation, senses: sense(...pos) } });
  const words = [
    word('分かる', 'word', 'v5r', ['v5r', 'vi']),
    word('好き', 'word', 'adj-na', ['adj-na'], 'known'),
    word('残念', 'expression', 'adj-na', ['adj-na']),
    word('料理', 'list', 'vs', ['n', 'vs'], 'learning'),
    word('よく', 'list', null, ['adv']),
    word('上手', 'notes', 'adj-na', ['adj-na']),
    word('ある', 'list', 'v5r-i', ['v5r-i'], 'known'),
    word('すみません', 'list', null, ['int']),
  ];

  it('groups the words by kind only, the notes words in their kind, each group in the page order', () => {
    const groups = lessonWordGroups(words);
    expect(groups.map((g) => [g.title, g.words.map((w) => w.name)])).toEqual([
      ['Nouns', ['料理']],
      ['Verbs', ['分かる', 'ある']],
      ['Adjectives', ['好き', '上手']],
      ['Adverbs', ['よく']],
      // The preset's expressions stay expressions, whatever the dictionary says.
      ['Expressions', ['残念', 'すみません']],
    ]);
    expect(groups.find((g) => g.key === 'verbs')!.toLearn).toBe(1);
    expect(groups.reduce((n, g) => n + g.words.length, 0)).toBe(words.length);
  });

  it('leaves out empty groups', () => {
    expect(lessonWordGroups([])).toEqual([]);
    const verbsOnly = words.filter((w) => w.word.conjugation?.startsWith('v5'));
    expect(lessonWordGroups(verbsOnly).map((g) => g.key)).toEqual(['verbs']);
  });

  it('counts a group as its total, how many to learn, or all known', () => {
    expect(lessonGroupCount(12, 12)).toBe('12');
    expect(lessonGroupCount(12, 5)).toBe('12 · 5 to learn');
    expect(lessonGroupCount(12, 0)).toBe('12 · all known');
  });
});

describe('lessonPagePart', () => {
  it('reads the part from the route, the grammar when none or unknown', () => {
    expect(lessonPagePart('words')).toBe('words');
    expect(lessonPagePart('kanji')).toBe('kanji');
    expect(lessonPagePart('lines')).toBe('lines');
    expect(lessonPagePart(['lines', 'words'])).toBe('lines');
    for (const value of [undefined, '', 'Words', 'notes', 3, null]) expect(lessonPagePart(value)).toBe('grammar');
  });
});

describe('lessonLineGroups', () => {
  const line = (text: string, source: GroupableLessonLine['source'], patternId = ''): GroupableLessonLine => ({
    patternId,
    source,
    example: { breakdown: { text } },
  });

  it('groups the notes lines first, then each pattern in the lesson order, saved lines before corpus sentences', () => {
    const groups = lessonLineGroups(
      [
        line('A', 'corpus', 'p2'),
        line('B', 'saved', 'p1'),
        line('C', 'corpus', 'p1'),
        line('D', 'notes'),
        line('E', 'saved', 'p2'),
        line('F', 'corpus', 'other'),
      ],
      ['p1', 'p2'],
    );
    expect(groups.map((g) => [g.key, g.patternId, g.lines.map((l) => l.example.breakdown.text)])).toEqual([
      ['notes', null, ['D']],
      ['p1', 'p1', ['B', 'C']],
      ['p2', 'p2', ['E', 'A']],
      ['other', 'other', ['F']],
    ]);
  });

  it('shows a line once: the notes keep it, then a saved line', () => {
    const groups = lessonLineGroups(
      [line('A', 'corpus', 'p1'), line('A', 'saved', 'p2'), line('B', 'saved', 'p1'), line('B', 'notes')],
      ['p1', 'p2'],
    );
    expect(groups.map((g) => [g.key, g.lines.map((l) => `${l.example.breakdown.text}:${l.source}`)])).toEqual([
      ['notes', ['B:notes']],
      ['p2', ['A:saved']],
    ]);
  });
});
