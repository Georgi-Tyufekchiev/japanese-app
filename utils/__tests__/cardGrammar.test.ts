import type { Sense } from '@/types/kanji';
import { CHOSEN_CARD_LINES, cardGrammar } from '@/utils/cardGrammar';
import { GRAMMAR_PATTERNS, getPattern } from '@/utils/grammarPatterns';

const sense = (misc: string[] = []): Sense[] => [{ pos: [], glosses: ['x'], misc }];
const word = (spelling: string, reading: string, misc: string[] = [], spellings?: string[]) => ({
  word: spelling,
  reading,
  senses: sense(misc),
  spellings,
});

const DEGREE = 'たくさん is an amount (お金[かね]がたくさんある); with 分[わ]かる the degree is よく';

describe('cardGrammar', () => {
  it('takes every hand-picked line from its pattern, so no claim is written here', () => {
    for (const [key, { pattern, line }] of Object.entries(CHOSEN_CARD_LINES)) {
      const found = getPattern(pattern);
      expect({ key, found: found !== undefined }).toEqual({ key, found: true });
      expect([...found!.points, ...found!.notes]).toContain(line);
    }
  });

  it('gives よく, たくさん and 分かる the line that tells them apart', () => {
    for (const w of [word('良く', 'よく', ['uk']), word('沢山', 'たくさん', ['uk']), word('分かる', 'わかる')]) {
      expect(cardGrammar(w)).toMatchObject({ pattern: { id: 'yoku-zenzen' }, line: DEGREE });
    }
  });

  it('finds a word a pattern names, with the line that names it', () => {
    expect(cardGrammar(word('全然', 'ぜんぜん'))).toMatchObject({ pattern: { id: 'yoku-zenzen' }, line: '全然[ぜんぜん] + negative: not at all' });
    expect(cardGrammar(word('有る', 'ある', ['uk']))).toMatchObject({ pattern: { id: 'aru-iru' }, line: 'ある: things and plants; いる: people and animals' });
    expect(cardGrammar(word('まだ', 'まだ'))?.pattern.id).toBe('mou-mada');
  });

  it('matches a reading only for a word written in kana', () => {
    expect(cardGrammar(word('欲', 'よく'))).toBeNull();
    expect(cardGrammar(word('要る', 'いる'))).toBeNull();
    expect(cardGrammar(word('居る', 'いる', ['uk']))?.pattern.id).toBe('aru-iru');
  });

  it('gives nothing to a word no pattern names', () => {
    expect(cardGrammar(word('猫', 'ねこ'))).toBeNull();
  });

  it('finds a line for every word a pattern names', () => {
    for (const pattern of GRAMMAR_PATTERNS) {
      for (const w of pattern.detect.words ?? []) {
        expect({ w, found: cardGrammar(word(w, w)) !== null }).toEqual({ w, found: true });
      }
    }
  });
});
