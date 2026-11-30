import type { Word } from '@/types/kanji';
import { buildReviewCards, politeVerb } from '@/utils/wordReview';

const word = (id: number, text: string, reading: string, conjugation: string | null, pos: string[] = []): Word => ({
  id,
  word: text,
  reading,
  furigana: [],
  senses: [{ pos, glosses: ['x'], misc: [] }],
  meaning: 'x',
  jlpt: null,
  vocabJlpt: null,
  rank: 1,
  conjugation,
  usage: 0,
  pitch: [],
});

const words = [word(1, '食べる', 'たべる', 'v1'), word(2, '静か', 'しずか', 'adj-na'), word(3, 'もう', 'もう', null, ['adv'])];

describe('buildReviewCards', () => {
  it('asks every word for its meaning, in random order', () => {
    const cards = buildReviewCards(words, 'meaning', () => 0.5);
    expect(cards.map((c) => c.word.id).sort()).toEqual([1, 2, 3]);
    expect(cards.every((c) => c.form === undefined)).toBe(true);
  });

  it('asks every word for its Japanese from the English, with no form', () => {
    const cards = buildReviewCards(words, 'produce', () => 0.5);
    expect(cards.map((c) => c.word.id).sort()).toEqual([1, 2, 3]);
    expect(cards.every((c) => c.form === undefined)).toBe(true);
  });

  it('asks a noun for one basic form with the copula', () => {
    const cards = buildReviewCards([word(4, '本', 'ほん', null, ['n'])], 'forms', () => 0.5);
    expect(cards).toHaveLength(1);
    expect(cards[0].form?.basic).toBe(true);
    expect(cards[0].form?.written).toMatch(/^本(だ|です|じゃない|だった|じゃなかった)$/);
  });

  it('asks verbs and adjectives for one basic form other than the dictionary form', () => {
    for (const r of [0, 0.3, 0.99]) {
      const cards = buildReviewCards(words, 'forms', () => r);
      expect(cards.map((c) => c.word.id).sort()).toEqual([1, 2]);
      for (const card of cards) {
        expect(card.form?.basic).toBe(true);
        expect(['dictionary', 'plain']).not.toContain(card.form?.key);
      }
    }
  });
});

describe('politeVerb', () => {
  const verb = (word: string, reading: string, conjugation: string | null, furigana: { text: string; reading?: string }[]) => ({
    word,
    reading,
    conjugation,
    furigana,
  });

  it('gives the ます form with the furigana of the unchanged part', () => {
    expect(politeVerb(verb('食べる', 'たべる', 'v1', [{ text: '食', reading: 'た' }, { text: 'べる' }]))).toEqual({
      written: '食べます',
      reading: 'たべます',
      furigana: [{ text: '食', reading: 'た' }, { text: 'べます' }],
    });
    expect(politeVerb(verb('書く', 'かく', 'v5k', [{ text: '書', reading: 'か' }, { text: 'く' }]))?.written).toBe('書きます');
  });

  it('handles 来る, nouns + する and kana verbs', () => {
    expect(politeVerb(verb('来る', 'くる', 'vk', [{ text: '来', reading: 'く' }, { text: 'る' }]))).toMatchObject({
      reading: 'きます',
      furigana: [{ text: '来', reading: 'き' }, { text: 'ます' }],
    });
    expect(politeVerb(verb('勉強', 'べんきょう', 'vs', [{ text: '勉強', reading: 'べんきょう' }]))?.written).toBe('勉強します');
    expect(politeVerb(verb('する', 'する', 'vs-i', [{ text: 'する' }]))?.written).toBe('します');
  });

  it('leaves adjectives and nouns alone', () => {
    expect(politeVerb(verb('高い', 'たかい', 'adj-i', [{ text: '高', reading: 'たか' }, { text: 'い' }]))).toBeNull();
    expect(politeVerb(verb('学校', 'がっこう', null, [{ text: '学校', reading: 'がっこう' }]))).toBeNull();
  });
});
