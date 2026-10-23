import type { Sense } from '@/types/kanji';
import { displayForm, grammarNotes, wordBadges } from '@/utils/grammarNotes';

const sense = (pos: string[], misc: string[] = []): Sense => ({ pos, glosses: ['x'], misc });
const notes = (word: string, reading: string, conjugation: string, ...senses: Sense[]) =>
  grammarNotes({ word, reading, conjugation, senses }).join('\n');

describe('grammarNotes', () => {
  it('warns about u-verbs that look like ru-verbs', () => {
    expect(notes('帰る', 'かえる', 'v5r', sense(['v5r', 'vi']))).toContain('like a ru-verb, but it is a u-verb: 帰らない');
    expect(notes('作る', 'つくる', 'v5r', sense(['v5r', 'vt']))).toContain('u-verb (godan)');
  });

  it('explains irregular forms', () => {
    expect(notes('行く', 'いく', 'v5k-s', sense(['v5k-s', 'vi']))).toContain('行って, 行った');
    expect(notes('有る', 'ある', 'v5r-i', sense(['v5r-i', 'vi'], ['uk']))).toContain('ない');
    expect(notes('来る', 'くる', 'vk', sense(['vk', 'vi']))).toContain('こない');
    expect(notes('する', 'する', 'vs-i', sense(['vs-i', 'vt']))).toContain('できる');
    expect(notes('いい', 'いい', 'adj-ix', sense(['adj-ix']))).toContain('よくない');
  });

  it('describes transitivity', () => {
    expect(notes('開ける', 'あける', 'v1', sense(['v1', 'vt']))).toContain('Transitive');
    expect(notes('開く', 'あく', 'v5k', sense(['v5k', 'vi']))).toContain('Intransitive');
  });

  it('covers な-adjectives that end in い, の and する uses', () => {
    const kirei = notes('綺麗', 'きれい', 'adj-na', sense(['adj-na'], ['uk']));
    expect(kirei).toContain('Ends in い but is a な-adjective: きれいな');
    expect(kirei).toContain('Usually written in kana: きれい');
    const shinpai = notes('心配', 'しんぱい', 'adj-na', sense(['adj-na', 'n', 'vs', 'vt']));
    expect(shinpai).toContain('Also a する verb: 心配する');
    expect(shinpai).toContain('Also used as a noun');
    expect(notes('特別', 'とくべつ', 'adj-na', sense(['adj-na', 'adj-no', 'n']))).toContain('の');
  });

  it('explains nouns that take する', () => {
    expect(notes('勉強', 'べんきょう', 'vs', sense(['n', 'vs', 'vt']))).toContain('勉強する');
  });

  it('has nothing to say about words that do not conjugate', () => {
    expect(grammarNotes({ word: '本', reading: 'ほん', conjugation: null, senses: [sense(['n'])] })).toEqual([]);
  });
});

describe('displayForm', () => {
  it('shows kana for words usually written in kana', () => {
    expect(displayForm({ word: '分かる', reading: 'わかる', senses: [sense(['v5r'], ['uk'])] })).toBe('わかる');
    expect(displayForm({ word: '食べる', reading: 'たべる', senses: [sense(['v1'])] })).toBe('食べる');
  });
});

describe('wordBadges', () => {
  const badges = (word: string, reading: string, conjugation: string, ...senses: Sense[]) =>
    wordBadges({ word, reading, conjugation, senses }).map((b) => b.label);

  it('flags な-adjectives that end in い or are also nouns', () => {
    expect(badges('綺麗', 'きれい', 'adj-na', sense(['adj-na'], ['uk']))).toEqual(['ends in い · still な']);
    expect(badges('有名', 'ゆうめい', 'adj-na', sense(['adj-na']))).toEqual(['ends in い · still な']);
    expect(badges('嫌い', 'きらい', 'adj-na', sense(['adj-na', 'n']))).toEqual(['ends in い · still な']);
    expect(badges('大人', 'おとな', 'adj-na', sense(['n', 'adj-no', 'adj-na']))).toEqual(['also a noun']);
    expect(badges('静か', 'しずか', 'adj-na', sense(['adj-na']))).toEqual([]);
  });

  it('flags u-verbs that look like ru-verbs and irregular words', () => {
    expect(badges('帰る', 'かえる', 'v5r', sense(['v5r', 'vi']))).toEqual(['looks like a ru-verb']);
    expect(badges('食べる', 'たべる', 'v1', sense(['v1', 'vt']))).toEqual([]);
    expect(badges('行く', 'いく', 'v5k-s', sense(['v5k-s', 'vi']))).toEqual(['irregular']);
    expect(badges('いい', 'いい', 'adj-ix', sense(['adj-ix']))).toEqual(['irregular']);
  });
});
