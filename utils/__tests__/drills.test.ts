import {
  alternativeReadings,
  buildChoices,
  compoundSteps,
  extractKanji,
  isKanjiChar,
  kanjiReadingForms,
  kanjiReadingInWord,
  levelForBox,
  maskInSentence,
  shuffle,
} from '../drills';

/** Deterministic pseudo-random sequence for shuffles. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

describe('extractKanji', () => {
  it('keeps distinct kanji in order and drops kana, punctuation and 々', () => {
    expect(extractKanji('第1課：日本語、時々 日曜日 ﾃｽﾄ')).toEqual(['第', '課', '日', '本', '語', '時', '曜']);
    expect(isKanjiChar('々')).toBe(false);
  });
});

describe('shuffle', () => {
  it('returns a permutation without changing the input', () => {
    const input = [1, 2, 3, 4, 5];
    const result = shuffle(input, seeded(7));
    expect([...result].sort()).toEqual(input);
    expect(input).toEqual([1, 2, 3, 4, 5]);
  });
});

describe('buildChoices', () => {
  it('includes the answer once, lookalikes before fillers', () => {
    const choices = buildChoices('日', ['目', '白', '日', '旦'], ['月', '火'], 4, seeded(3));
    expect(choices).toHaveLength(4);
    expect([...choices].sort()).toEqual(['旦', '日', '白', '目'].sort());
  });

  it('fills up from fillers when there are few lookalikes', () => {
    const choices = buildChoices('雨', ['両'], ['雪', '電', '雲'], 4, seeded(5));
    expect([...choices].sort()).toEqual(['両', '雨', '雪', '電'].sort());
  });
});

describe('compoundSteps', () => {
  it('marks kanji to write and keeps kana', () => {
    expect(compoundSteps('食べ物', new Set(['食', '物']))).toEqual([
      { char: '食', write: true },
      { char: 'べ', write: false },
      { char: '物', write: true },
    ]);
  });

  it('rejects words with kanji outside the dictionary', () => {
    expect(compoundSteps('薔薇', new Set(['薇']))).toBeNull();
  });
});

describe('maskInSentence', () => {
  it('masks the kanji inside the word, not elsewhere in the sentence', () => {
    expect(maskInSentence('電車で電話した。', '電話', '電')).toBe('電車で〇話した。');
  });

  it('returns null when the surface is missing', () => {
    expect(maskInSentence('駅に行く。', '電車', '電')).toBeNull();
  });
});

describe('kanjiReadingInWord', () => {
  it('reads a kanji from the word furigana', () => {
    const furigana = [
      { text: '学', reading: 'がく' },
      { text: '生', reading: 'せい' },
    ];
    expect(kanjiReadingInWord(furigana, '学')).toBe('がく');
  });

  it('has no reading for a kanji inside a shared (jukujikun) reading', () => {
    expect(kanjiReadingInWord([{ text: '今日', reading: 'きょう' }], '今')).toBeNull();
  });
});

describe('kanjiReadingForms', () => {
  it('turns dictionary readings into kana a kanji stands for', () => {
    expect(kanjiReadingForms({ onyomi: ['ショク', 'ジキ'], kunyomi: ['く.う', 'た.べる', '-く'] })).toEqual([
      'しょく',
      'じき',
      'く',
      'た',
    ]);
  });
});

describe('alternativeReadings', () => {
  const readings = new Map([
    ['学', { onyomi: ['ガク'], kunyomi: ['まな.ぶ'] }],
    ['生', { onyomi: ['セイ', 'ショウ'], kunyomi: ['い.きる', 'う.まれる'] }],
    ['今', { onyomi: ['コン', 'キン'], kunyomi: ['いま'] }],
  ]);

  it('reads one kanji at a time another way', () => {
    const alts = alternativeReadings(
      [
        { text: '学', reading: 'がく' },
        { text: '生', reading: 'せい' },
      ],
      readings,
      'がくせい',
    );
    expect(alts).toEqual(expect.arrayContaining(['まなせい', 'がくしょう', 'がくい']));
    expect(alts).not.toContain('がくせい');
  });

  it('leaves shared (jukujikun) readings and kana alone', () => {
    expect(alternativeReadings([{ text: '今日', reading: 'きょう' }], readings, 'きょう')).toEqual([]);
    expect(alternativeReadings([{ text: '生', reading: 'い' }, { text: 'きる' }], readings, 'いきる')).toEqual(
      expect.arrayContaining(['せいきる', 'しょうきる']),
    );
  });
});

describe('levelForBox', () => {
  it('makes New, Starting and Familiar easy, Confident normal, Strong and Mastered hard', () => {
    expect([null, undefined, 0, 1, 2, 3, 4, 5].map(levelForBox)).toEqual([
      'easy',
      'easy',
      'easy',
      'easy',
      'easy',
      'normal',
      'hard',
      'hard',
    ]);
  });
});
