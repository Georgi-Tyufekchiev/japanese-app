jest.mock('../connection', () => ({ getDatabase: () => null }));

import { partOfSpeechLabel } from '../stats';

const senses = (...pos: string[][]) => JSON.stringify(pos.map((p) => ({ pos: p, glosses: ['x'] })));

describe('partOfSpeechLabel', () => {
  it("follows the word's class, not its first sense", () => {
    expect(partOfSpeechLabel(senses(['adj-no', 'adj-na']), 'adj-no')).toBe('の-adjectives'); // 普通
    expect(partOfSpeechLabel(senses(['adj-na', 'adv', 'n']), 'adj-no')).toBe('の-adjectives'); // 大抵
    expect(partOfSpeechLabel(senses(['n'], ['adj-na']), 'adj-na')).toBe('な-adjectives'); // 暇
    expect(partOfSpeechLabel(senses(['adv'], ['adj-na', 'n']), 'adj-na')).toBe('な-adjectives'); // 大変
    expect(partOfSpeechLabel(senses(['n', 'vs', 'vt', 'adj-na']), 'vs')).toBe('Verbs'); // 心配
    expect(partOfSpeechLabel(senses(['adj-i']), 'adj-i')).toBe('い-adjectives');
    expect(partOfSpeechLabel(senses(['v5k', 'vi']), 'v5k')).toBe('Verbs');
  });

  it('reads the first sense of a word without a class', () => {
    expect(partOfSpeechLabel(senses(['adv'], ['adj-na']))).toBe('Adverbs'); // 余り
    expect(partOfSpeechLabel(senses(['n'], ['adj-na']), null)).toBe('Nouns'); // 神
    expect(partOfSpeechLabel(senses(['pref', 'adj-na']), null)).toBe('Other'); // 大 だい
    expect(partOfSpeechLabel('not json')).toBe('Other');
  });
});
