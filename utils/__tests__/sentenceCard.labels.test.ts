import type { GrammarEntry } from '@/utils/grammar';
import type { Piece } from '@/utils/sentence';
import { sentenceStructure } from '@/utils/sentenceCard';

/**
 * Rule tests for the labels "(particle left out)" and "topic (は left out)": they may appear only for one standalone noun
 * in a line that is spoken, before a verb or adjective (or a pause). The negatives are the real situations a sample of 2,000
 * phrases showed (a compound split in two, a prefix, a number, a time noun, a する-noun before its する, ...) where the
 * label was false.
 */

type Spec = { text: string; pos: string[]; conj?: string | null; steps?: string[] };
let at = 0;
const word = ({ text, pos, conj = null, steps = [] }: Spec, dictionary = text): Piece => {
  const start = at;
  at += text.length;
  return {
    kind: 'word',
    text,
    start,
    furigana: [],
    alternatives: [],
    match: {
      steps,
      word: { id: 1, word: dictionary, reading: dictionary, furigana: [], senses: [{ pos, glosses: ['x'], misc: [] }], meaning: 'x', conjugation: conj } as never,
    },
  } as Piece;
};
const grammar = (text: string, kind: GrammarEntry['kind'] = 'particle', meaning = text): Piece => {
  const start = at;
  at += text.length;
  return { kind: 'grammar', text, start, furigana: [], grammar: { text, kind, meaning, note: '' } } as Piece;
};
const comma = (): Piece => {
  const start = at;
  at += 1;
  return { kind: 'punctuation', text: '、', start };
};
const question = (): Piece => {
  const start = at;
  at += 1;
  return { kind: 'punctuation', text: '？', start };
};

const noun = (text: string, extra: string[] = []): Spec => ({ text, pos: ['n', ...extra] });
const pronoun = (text: string): Spec => ({ text, pos: ['pn'] });
const verb = (text: string, dictionary: string, steps: string[] = ['Past']): Spec & { dictionary: string } => ({ text, pos: ['v5k', 'vt'], conj: 'v5k', steps, dictionary });

/** The label of the phrase that starts with `target`. */
const labelOf = (pieces: Piece[], target: string): string => {
  const phrase = sentenceStructure(pieces).find((p) => p.text.startsWith(target));
  if (!phrase) throw new Error(`no phrase starts with ${target}`);
  return phrase.label;
};

const DROPPED = '(particle left out)';
const TOPIC = 'topic (は left out)';
const CASUAL = ['Past (casual)'];

beforeEach(() => {
  at = 0;
});

describe('a particle said to be left out', () => {
  // [description, build the pieces, the phrase to read, expected label]
  const cases: [string, () => Piece[], string, string][] = [
    // Positives: spoken lines (a casual form, a final particle or a ？), one standalone noun.
    ['noun before a verb, casual form (を dropped)', () => [word(noun('泡')), word({ ...verb('飲んじゃった', '飲む', CASUAL) }, '飲む')], '泡', DROPPED],
    ['noun before a verb, ending in よ (を dropped)', () => [word(noun('風邪')), word(verb('引く', '引く', []), '引く'), grammar('よ')], '風邪', DROPPED],
    ['noun before a verb, ending in ？ (が dropped)', () => [word(noun('宿題')), word(verb('あった', '有る'), '有る'), question()], '宿題', DROPPED],
    ['pronoun before a verb (は dropped)', () => [word(pronoun('俺')), word(verb('行く', '行く', []), '行く'), grammar('よ')], '俺', DROPPED],
    ['pronoun and a pause (は dropped)', () => [word(pronoun('俺')), comma(), word(noun('牛乳')), word(noun('アレルギー')), grammar('よ')], '俺', TOPIC],
    ['noun and a pause (は dropped)', () => [word(noun('このコップ')), comma(), word(verb('使っても', '使う', ['て-form'])), grammar('よ')], 'このコップ', TOPIC],
  ];

  it.each(cases)('%s', (_, build, target, expected) => {
    expect(labelOf(build(), target)).toBe(expected);
  });
});

describe('a particle is not said to be left out', () => {
  const cases: [string, () => Piece[], string][] = [
    // Not a spoken line: the pieces carry no casual form, final particle or ？.
    ['a written line (no spoken cue)', () => [word(noun('泡')), word(verb('飲んだ', '飲む'), '飲む')], '泡'],
    ['a pause in a written line', () => [word(noun('留守中')), comma(), word(noun('家')), grammar('に'), word(verb('入られた', '入る')), grammar('よ')], '留守中'],
    // Parts of a compound.
    ['the first half of a compound noun (文法|形式)', () => [word(noun('文法')), word(noun('形式')), grammar('は'), word(noun('現在進行形')), grammar('だよ', 'copula')], '文法'],
    ['the second noun of a chain of nouns before a verb', () => [word(noun('陳列')), word(noun('棟')), word(verb('壊れた', '壊れる')), grammar('よ')], '棟'],
    // Prefixes, suffixes, numbers and counters are never a phrase alone.
    ['a prefix (お|会い)', () => [word({ text: 'お', pos: ['pref'] }), word(verb('会い', '会う', ['ます-stem']), '会う'), grammar('よ')], 'お'],
    ['a suffix', () => [word({ text: '度', pos: ['n', 'n-suf'] }), word(verb('当たる', '当たる', []), '当たる'), grammar('よ')], '度'],
    ['a counter', () => [word({ text: '個', pos: ['ctr'] }), comma(), word(noun('到着')), grammar('よ')], '個'],
    ['a number', () => [word({ text: '三', pos: ['num'] }), word(verb('なる', '成る', []), '成る'), grammar('よ')], '三'],
    // Time and relational nouns tie a clause to the next, so they are no dropped は.
    ['a time noun and a pause (夕べ、)', () => [word(noun('夕べ')), comma(), word(noun('頭痛')), grammar('が'), word(verb('した', '為る'), '為る'), grammar('の')], '夕べ'],
    ['a relational noun and a pause (後、)', () => [word(noun('後')), comma(), word(noun('彼')), grammar('は'), word(verb('苦労した', '苦労する', CASUAL)), grammar('よ')], '後'],
    ['a relational noun before a verb (予報通り)', () => [word(noun('通り')), word(verb('降った', '降る', CASUAL)), grammar('よ')], '通り'],
    // A noun before the postposition it belongs to, a する-noun before its する, a negative of だ.
    ['a noun before a postposition (自由|について)', () => [word(noun('自由')), word({ text: 'について', pos: ['exp'] }), word(verb('話したかった', '話す', CASUAL)), grammar('の'), question()], '自由'],
    ['a する-noun before its する (湿布|しなさい)', () => [word(noun('湿布', ['vs', 'vt'])), word({ text: 'しなさい', pos: ['vs-i'], conj: 'vs-i', steps: ['Command'] }, '為る'), grammar('よ')], '湿布'],
    ['a noun before ではなく (私|ではなく)', () => [word(pronoun('私')), word({ text: 'ではなく', pos: ['adj-i'], conj: 'adj-i', steps: ['Adverbial'] }, '無い'), grammar('よ')], '私'],
    // Not before a verb or adjective: a particle-less noun before another noun or an ending.
    ['a noun before an ending', () => [word(noun('これ')), grammar('よ')], 'これ'],
    ['a noun with a particle already', () => [word(noun('泡')), grammar('を'), word(verb('飲んじゃった', '飲む', CASUAL), '飲む')], '泡'],
    // A list: the pause after each item is not a dropped は.
    ['a pause between list items', () => [word(noun('リンゴ')), comma(), word(noun('みかん')), comma(), word(noun('卵')), grammar('など'), grammar('を'), word(verb('売っている', '売る', ['て-form'])), grammar('よ')], 'リンゴ'],
  ];

  it.each(cases)('%s', (_, build, target) => {
    const label = labelOf(build(), target);
    expect(label).not.toBe(DROPPED);
    expect(label).not.toBe(TOPIC);
  });

  it('gives a split compound no label at all, not a guessed one', () => {
    expect(labelOf([word(noun('文法')), word(noun('形式')), grammar('は'), word(noun('現在進行形')), grammar('だよ', 'copula')], '文法')).toBe('');
  });
});

describe('the time label', () => {
  it('is not given to 時 as the suffix of a clock time', () => {
    const pieces = [word({ text: '六', pos: ['num'] }), word({ text: '時', pos: ['suf'] }), grammar('です', 'copula')];
    expect(labelOf(pieces, '時')).not.toBe('when (time)');
  });

  it('is still given to 時 as a noun', () => {
    const pieces = [word(verb('会った', '会う')), word({ text: '時', pos: ['n'] }), word(verb('行った', '行く'))];
    expect(sentenceStructure(pieces).find((p) => p.text === '時')?.label).toBe('when (time)');
  });
});
