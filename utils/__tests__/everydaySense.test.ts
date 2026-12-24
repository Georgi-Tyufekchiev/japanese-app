import type { Sense, Word } from '@/types/kanji';
import { asGiven, everydayFirst, meaningIsPlain, withLead } from '@/utils/everydaySense';
import { meansAlike } from '@/utils/glossLikeness';
import { usuallyKana } from '@/utils/grammarNotes';

const sense = (gloss: string, misc: string[] = []): Sense => ({ pos: ['n'], glosses: gloss.split('; '), misc });
const word = (id: number, text: string, senses: Sense[]) => ({ id, word: text, reading: text, senses }) as unknown as Word;
const three = [sense('flesh', ['uk']), sense('meat'), sense('the body')];

describe('the everyday meaning first', () => {
  it('leads with the everyday meaning and keeps the others in order', () => {
    expect(everydayFirst({ word: '肉', reading: 'にく' }, three).map((s) => s.glosses[0])).toEqual(['meat', 'flesh', 'the body']);
    expect(everydayFirst({ word: '猫', reading: 'ねこ' }, three)).toBe(three);
  });

  it('gives back the dictionary order, however often the lead changed', () => {
    for (const at of [0, 1, 2]) {
      expect(asGiven(withLead(three, at))).toEqual(three);
      for (const then of [0, 1, 2]) expect(asGiven(withLead(withLead(three, at), then))).toEqual(three);
    }
    expect(asGiven([{ ...sense('our own words'), moved: -1 }, ...three])).toEqual(three);
  });

  it('can lead with one gloss of a meaning', () => {
    expect(withLead([sense('a menace; enemy')], 0, 'enemy')[0].glosses).toEqual(['enemy', 'a menace']);
    expect(withLead(three, 7)).toEqual(three);
  });

  it('still reads "usually in kana" off the first meaning of the dictionary', () => {
    expect(usuallyKana(three)).toBe(true);
    expect(usuallyKana(withLead(three, 1))).toBe(true);
    expect(usuallyKana([{ ...sense('our own words'), moved: -1 }, ...three])).toBe(true);
  });
});

describe('a meaning that may be asked with nothing to prove it', () => {
  it('is the only one, or one whose others come to the same', () => {
    expect(meaningIsPlain(word(1, '猫', [sense('cat')]))).toBe(true);
    expect(meaningIsPlain(word(1, '見つめ', [sense('to look'), sense('to watch; to look at')]))).toBe(true);
  });

  it('is not one of several nobody has counted', () => {
    expect(meaningIsPlain(word(1, '某', [sense('a bridge'), sense('a cold')]))).toBe(false);
  });

  it('is never that of a word whose meaning hangs on the words around it', () => {
    for (const text of ['掛ける', '引く', '結構', '一杯', '取る']) expect(meaningIsPlain(word(1, text, [sense('one'), sense('two')]))).toBe(false);
  });
});

describe('meanings that could both be right', () => {
  it.each([
    ['word; phrase', 'language; phrase'],
    ['to say', 'to talk'],
    ['road; path', 'way'],
    ['to look at', 'to watch'],
  ])('%s and %s', (a, b) => {
    expect(meansAlike(a, b)).toBe(true);
    expect(meansAlike(b, a)).toBe(true);
  });

  it.each([
    ['cat', 'dog'],
    ['to eat', 'to run'],
    ['4th day of the month', '5th day of the month'],
    ['', 'cat'],
  ])('not %s and %s', (a, b) => expect(meansAlike(a, b)).toBe(false));
});
