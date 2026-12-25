import { cardEnglish } from '../songEnglish';

const human = { source: 'ccl', lines: { 0: 'Human zero' } };
const apple = { source: 'machine', lines: { 0: 'Apple zero', 1: 'Apple one' } };

describe('cardEnglish', () => {
  const line = { i: 0 };
  it("a person's English, then the PC's, then Apple's", () => {
    expect(cardEnglish(line, human, { 0: 'PC zero' })).toEqual({ text: 'Human zero', by: 'human' });
    expect(cardEnglish(line, apple, { 0: 'PC zero' })).toEqual({ text: 'PC zero', by: 'pc' });
    expect(cardEnglish(line, apple, undefined)).toEqual({ text: 'Apple zero', by: 'apple' });
    expect(cardEnglish(line, null, { 0: 'PC zero' })).toEqual({ text: 'PC zero', by: 'pc' });
    expect(cardEnglish(line, undefined, undefined)).toBeNull();
    expect(cardEnglish({ i: 5 }, human, { 0: 'PC zero' })).toBeNull();
  });

  it('a phrase of two lines takes all of it from one source', () => {
    const phrase = { i: 0, until: 1 };
    expect(cardEnglish(phrase, human, { 0: 'PC zero', 1: 'PC one' })).toMatchObject({ by: 'pc' });
    expect(cardEnglish(phrase, human, { 1: 'PC one' })).toBeNull();
    expect(cardEnglish(phrase, apple, { 0: 'PC zero' })).toMatchObject({ by: 'apple' });
    expect(cardEnglish(phrase, { source: 'paste', lines: { 0: 'a', 1: 'b' } }, { 0: 'PC zero', 1: 'PC one' })).toMatchObject({ by: 'human' });
  });
});
