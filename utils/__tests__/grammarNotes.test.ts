import type { Sense } from '@/types/kanji';
import { displayForm, displayRuby, fullForm, grammarNotes, wordBadges } from '@/utils/grammarNotes';
import { stripRuby } from '@/utils/ruby';

const sense = (pos: string[], misc: string[] = []): Sense => ({ pos, glosses: ['x'], misc });
/** The notes as plain text (they are written in ruby bracket syntax: `rubyNotes` below). */
const notes = (word: string, reading: string, conjugation: string, ...senses: Sense[]) =>
  stripRuby(grammarNotes({ word, reading, conjugation, senses }).join('\n'));
const rubyNotes = (word: string, reading: string, conjugation: string, ...senses: Sense[]) =>
  grammarNotes({ word, reading, conjugation, senses }).join('\n');

describe('grammarNotes', () => {
  it('warns about u-verbs that look like ru-verbs', () => {
    expect(notes('帰る', 'かえる', 'v5r', sense(['v5r', 'vi']))).toContain('like a ru-verb, but it is a u-verb: 帰らない');
    expect(notes('作る', 'つくる', 'v5r', sense(['v5r', 'vt']))).toContain('u-verb (godan)');
  });

  it('gives the forms of the word the reading the conjugation produced, never one of its own', () => {
    const kaeru = rubyNotes('帰る', 'かえる', 'v5r', sense(['v5r', 'vi']));
    expect(kaeru).toContain('帰[かえ]らない, 帰[かえ]ります');
    expect(rubyNotes('食べる', 'たべる', 'v1', sense(['v1', 'vt']))).toContain('食[た]べない, 食[た]べます, 食[た]べて');
    expect(rubyNotes('行く', 'いく', 'v5k-s', sense(['v5k-s', 'vi']))).toContain('行[い]って, 行[い]った');
    expect(rubyNotes('静か', 'しずか', 'adj-na', sense(['adj-na']))).toContain('静[しず]かな + noun');
    expect(rubyNotes('勉強', 'べんきょう', 'vs', sense(['n', 'vs', 'vt']))).toContain('勉強[べんきょう]する');
    // A word usually written in kana has no kanji to annotate.
    expect(rubyNotes('綺麗', 'きれい', 'adj-na', sense(['adj-na'], ['uk']))).toContain('きれいな');
    // The note about the reading of 来 leaves the kanji plain: it is the point of the note.
    expect(rubyNotes('来る', 'くる', 'vk', sense(['vk', 'vi']))).toContain('the reading of 来 changes');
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

  it('explains a の-adjective: its の, no conjugation', () => {
    const futsuu = notes('普通', 'ふつう', 'adj-no', sense(['adj-na', 'adj-no', 'n', 'adv']));
    expect(futsuu).toContain('Takes の before a noun (普通の + noun)');
    expect(futsuu).not.toContain('Can also take の');
    expect(futsuu).toContain('Also used as a noun');
    expect(notes('普通', 'ふつう', 'adj-no', sense(['n', 'adj-no'])).split(String.fromCharCode(10))).toHaveLength(2);
  });

  it('says a する noun is also a な-adjective, as it says a な-adjective is also a する verb', () => {
    const shinpai = notes('心配', 'しんぱい', 'vs', sense(['n', 'vs', 'adj-na']));
    expect(shinpai).toContain('Also a な-adjective: 心配な');
    expect(shinpai).toContain('心配する');
    expect(notes('勉強', 'べんきょう', 'vs', sense(['n', 'vs', 'vt']))).not.toContain('Also a な-adjective');
  });

  it('explains nouns that take する', () => {
    expect(notes('勉強', 'べんきょう', 'vs', sense(['n', 'vs', 'vt']))).toContain('勉強する');
  });

  it('has nothing to say about words that do not conjugate', () => {
    expect(grammarNotes({ word: '本', reading: 'ほん', conjugation: null, senses: [sense(['n'])] })).toEqual([]);
  });
});

describe('fullForm', () => {
  const full = (word: string, reading: string, conjugation: string | null, ...senses: Sense[]) =>
    fullForm({ word, reading, conjugation, senses });

  it('adds な to a な-adjective and の to a の-adjective', () => {
    expect(full('静か', 'しずか', 'adj-na', sense(['adj-na']))).toBe('静かな');
    expect(full('普通', 'ふつう', 'adj-no', sense(['adj-na', 'adj-no']))).toBe('普通の');
    expect(full('綺麗', 'きれい', 'adj-na', sense(['adj-na'], ['uk']))).toBe('きれいな');
  });

  it('adds nothing to other words, even a noun whose senses take の or な', () => {
    expect(full('心配', 'しんぱい', 'vs', sense(['n', 'vs', 'adj-na']))).toBe('心配');
    expect(full('高い', 'たかい', 'adj-i', sense(['adj-i']))).toBe('高い');
    expect(full('本', 'ほん', null, sense(['n', 'adj-no']))).toBe('本');
  });
});

describe('displayRuby', () => {
  it('puts the reading over the kanji of the word, and none on a word shown in kana', () => {
    expect(displayRuby({ word: '勉強', reading: 'べんきょう', senses: [sense(['n'])] })).toBe('勉強[べんきょう]');
    expect(displayRuby({ word: 'お願い', reading: 'おねがい', senses: [sense(['n'])] })).toBe('お願[ねが]い');
    expect(displayRuby({ word: '分かる', reading: 'わかる', senses: [sense(['v5r'], ['uk'])] })).toBe('わかる');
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

describe('adverbs', () => {
  const adverb = (word: string, reading: string, conjugation: string | null, ...senses: Sense[]) => ({
    notes: grammarNotes({ word, reading, conjugation, senses }),
    badges: wordBadges({ word, reading, conjugation, senses }).map((b) => b.label),
  });

  it('notes and flags adverbs with a fixed partner, by reading', () => {
    const zenzen = adverb('全然', 'ぜんぜん', null, sense(['adv']));
    expect(zenzen.badges).toEqual(['+ negative']);
    expect(zenzen.notes[0]).toContain('not at all');
    expect(adverb('多分', 'たぶん', null, sense(['adv'])).badges).toEqual(['+ でしょう / だろう']);
    // Also when classed as a な-adjective, after its own notes.
    const nakanaka = adverb('中々', 'なかなか', 'adj-na', sense(['adv', 'adj-na'], ['uk']));
    expect(nakanaka.badges).toContain('+ negative');
    expect(nakanaka.notes.some((n) => n.includes('not easily'))).toBe(true);
  });

  it('leaves out nouns read like a partner adverb, and notes と for adv-to', () => {
    expect(adverb('模試', 'もし', null, sense(['n'])).badges).toEqual([]);
    expect(adverb('ゆっくり', 'ゆっくり', null, sense(['adv', 'adv-to'])).notes).toEqual([
      'Can take と before the verb: ゆっくり(と) + verb.',
    ]);
  });
});
