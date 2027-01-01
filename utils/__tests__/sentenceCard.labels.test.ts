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
    ['the second noun of a chain of nouns before a verb', () => [word(noun('陳列')), word(noun('棟')), word(verb('壊れた', '壊れる')), grammar('よ')], '陳列'],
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

  it('makes a compound one phrase, which its particle labels (文法形式は)', () => {
    expect(labelOf([word(noun('文法')), word(noun('形式')), grammar('は'), word(noun('現在進行形')), grammar('だよ', 'copula')], '文法形式は')).toBe('topic (as for …)');
  });
});

describe('the time label', () => {
  it('is not given to 時 as the suffix of a clock time', () => {
    const pieces = [word({ text: '六', pos: ['num'] }), word({ text: '時', pos: ['suf'] }), grammar('です', 'copula')];
    expect(labelOf(pieces, '六時')).not.toBe('when (time)');
  });

  it('is still given to 時 as a noun', () => {
    const pieces = [word(verb('会った', '会う')), word({ text: '時', pos: ['n'] }), word(verb('行った', '行く'))];
    expect(sentenceStructure(pieces).find((p) => p.text === '時')?.label).toBe('when (time)');
  });
});

const SA = ['さ: …ness (noun)'];
const NA = ['な: before a noun'];
const adjective = (text: string, dictionary: string, conj: string, pos: string[], steps: string[]) => word({ text, pos, conj, steps }, dictionary);
const unknown = (text: string): Piece => {
  const start = at;
  at += text.length;
  return { kind: 'unknown', text, start } as Piece;
};
const phraseOf = (pieces: Piece[], target: string) => {
  const phrase = sentenceStructure(pieces).find((p) => p.text.startsWith(target));
  if (!phrase) throw new Error(`no phrase starts with ${target}`);
  return phrase;
};
const ENDS = 'ends the sentence (… is / the thing is)';

describe('an adjective made into a noun with さ', () => {
  const coldness = () => adjective('寒さ', '寒い', 'adj-i', ['adj-i'], SA);

  it('takes its particle like a noun (寒さは)', () => {
    expect(labelOf([coldness(), grammar('は'), word(verb('続く', '続く', []), '続く')], '寒さ')).toBe('topic (as for …)');
  });

  it('still ends a sentence as a noun', () => {
    expect(labelOf([word(noun('山')), grammar('の'), coldness()], '寒さ')).toBe(ENDS);
  });

  it('keeps the copula label (厚さだ)', () => {
    expect(labelOf([coldness(), grammar('だ', 'copula')], '寒さ')).toBe('main predicate (… is)');
  });
});

describe('a time before a さ noun', () => {
  it('is not handed on to a later passive', () => {
    const pieces = [word(noun('夕方')), grammar('に'), word({ text: '寒さ', pos: ['adj-i'], conj: 'adj-i', steps: SA }, '寒い'), grammar('に'), word(verb('やられた', 'やる', ['Passive', 'Past']), 'やる')];
    expect(labelOf(pieces, '夕方')).toBe('to / at / in');
  });
});

describe('a な-adjective before its noun', () => {
  const quiet = () => adjective('静かな', '静か', 'adj-na', ['adj-na'], NA);
  const that = () => word({ text: 'その', pos: ['adj-pn'] });

  it('describes the noun after その', () => {
    expect(phraseOf([quiet(), that(), word(noun('朝'))], '静か')).toMatchObject({ role: 'describes', describes: 2, label: 'describes 朝' });
  });

  it('does not name an English word', () => {
    expect(phraseOf([quiet(), comma(), unknown('town')], '静か')).toMatchObject({ role: 'describes', describes: null, label: 'describes the next noun' });
  });

  it('takes no clause when something is in between', () => {
    expect(phraseOf([word(noun('町')), grammar('に'), quiet(), comma(), word(noun('朝'))], '静か')).toMatchObject({ role: 'describes', clauseStart: null });
  });

  it('names no noun when none follows', () => {
    expect(phraseOf([quiet(), comma(), word({ text: 'どうぞ', pos: ['adv'] })], '静か')).toMatchObject({ role: 'describes', describes: null, label: 'describes the next noun' });
  });

  it('stays the predicate before んだ', () => {
    expect(phraseOf([quiet(), grammar('んだ', 'ending')], '静か')).toMatchObject({ role: 'predicate', label: 'main predicate' });
  });
});

describe('main verb', () => {
  it('is not said of an adj-no word (当然だ)', () => {
    expect(labelOf([adjective('当然だ', '当然', 'adj-no', ['adj-no'], ['Plain copula'])], '当然')).toBe('main predicate');
  });

  it('is still said of a noun with する', () => {
    expect(labelOf([adjective('料理した', '料理', 'vs', ['n', 'vs'], ['Past'])], '料理')).toBe('main verb');
  });

  it('says nothing of a particle after the に-form of an adj-no word (永遠には)', () => {
    expect(labelOf([adjective('永遠に', '永遠', 'adj-no', ['n', 'adj-no'], ['に: adverb']), grammar('は'), word(verb('待てない', '待つ', ['Negative']), '待つ')], '永遠')).toBe('');
  });
});

describe('the end of a sentence', () => {
  const end = (spec: Spec, ...after: Piece[]) => [word(noun('山')), grammar('の'), word(spec), ...after];

  it('"is" is said of a noun', () => {
    expect(labelOf(end(noun('朝')), '朝')).toBe(ENDS);
  });

  it.each([['prt'], ['aux'], ['suf'], ['cop']])('nothing is said of a word that is a %s', (pos) => {
    expect(labelOf(end({ text: 'まい', pos: [pos] }), 'まい')).toBe('');
  });

  it('"is" is still said of なんだ', () => {
    expect(labelOf([word(noun('山')), grammar('の'), word({ text: 'なんだ', pos: ['aux'] }, 'なのだ')], 'なんだ')).toBe(ENDS);
  });

  it('a particle with no label of its own says its meaning (今でも)', () => {
    expect(labelOf(end(noun('朝'), grammar('こそ', 'particle', 'precisely')), '朝')).toBe('precisely');
  });

  it.each([
    ['でも', 'even …'],
    ['のに', 'although …'],
    ['なのに', 'although …'],
    ['けど', 'but …'],
    ['なんだけど', 'but …'],
    ['ください', 'please …'],
  ])('%s at the end says "%s"', (particle, expected) => {
    expect(labelOf(end(noun('朝'), grammar(particle, 'particle', 'a longer meaning')), '朝')).toBe(expected);
  });

  it('keeps "please (give)" after を (水をください)', () => {
    expect(labelOf(end(noun('水'), grammar('を'), grammar('ください', 'ending', 'please (give)')), '水')).not.toBe('please …');
  });

  it('nothing is said of a noun with ください in it', () => {
    expect(labelOf(end({ text: 'ご注意ください', pos: ['n', 'vs'] }), 'ご注意')).toBe('');
  });

  it('a set expression that is a noun is one (女の子)', () => {
    expect(labelOf(end({ text: '女の子', pos: ['exp', 'n'] }), '女の子')).toBe(ENDS);
  });

  it('another set expression stays one', () => {
    expect(labelOf(end({ text: 'かもしれない', pos: ['exp'] }), 'かも')).toBe('set expression');
  });
});

describe('an exclamation', () => {
  const hey = (text: string): Spec => ({ text, pos: ['int'] });
  const LABEL = 'exclamation / set phrase';

  it('is one at the start, after a pause, after another one and alone', () => {
    expect(labelOf([word(hey('ほら')), word(noun('朝'))], 'ほら')).toBe(LABEL);
    expect(labelOf([word(noun('朝')), comma(), word(hey('ほら'))], 'ほら')).toBe(LABEL);
    expect(labelOf([word(hey('さあ')), word(hey('ほら'))], 'ほら')).toBe(LABEL);
    expect(labelOf([word(hey('よし')), grammar('よ')], 'よし')).toBe(LABEL);
  });

  it.each([
    ['after を (プレゼントをありがとう)', 'を'],
    ['after に (家にようこそ)', 'に'],
    ['after へ (こちらへようこそ)', 'へ'],
  ])('is still one at the end %s', (_, particle) => {
    expect(labelOf([word(noun('朝')), grammar(particle), word(hey('ようこそ'))], 'ようこそ')).toBe(LABEL);
  });

  it('is still one at the end after a bare noun (先生ありがとう)', () => {
    expect(labelOf([word(noun('先生')), word(hey('ありがとう'))], 'ありがとう')).toBe(LABEL);
  });

  it('is not said of ごらん after a て-form (見てごらん)', () => {
    expect(labelOf([word(verb('見て', '見る', ['て-form']), '見る'), word(hey('ごらん'), 'ご覧')], 'ごらん')).toBe('');
  });

  it('is not said of そうです after another phrase (降ったそうです)', () => {
    expect(labelOf([word(verb('降った', '降る')), word(hey('そうです'))], 'そうです')).toBe('hearsay');
  });

  it('is not said of a verb after its が (穴があいた)', () => {
    expect(labelOf([word(noun('穴')), grammar('が'), word(hey('あいた'))], 'あいた')).toBe('');
  });

  it('is not said in the middle of a sentence, running on', () => {
    expect(labelOf([word(noun('朝')), word(hey('ほら')), word(noun('雨'))], 'ほら')).toBe('');
  });
});

describe('by (who did it, passive)', () => {
  const praised = () => word(verb('ほめられた', 'ほめる', ['Passive', 'Past']), 'ほめる');
  const BY = 'by (who did it, passive)';

  it('is said of a person', () => {
    expect(labelOf([word(noun('先生')), grammar('に'), praised()], '先生')).toBe(BY);
    expect(labelOf([word({ text: 'みんな', pos: ['pn', 'adv'] }), grammar('に'), praised()], 'みんな')).toBe(BY);
  });

  it.each([
    ['a time word', { text: '春', pos: ['n', 'adv'] }],
    ['a date', { text: '２日', pos: ['n'] }],
  ])('is not said of %s', (_, spec) => {
    expect(labelOf([word(spec), grammar('に'), praised()], spec.text)).toBe('to / at / in');
  });

  it('is not said of a year after its number', () => {
    expect(labelOf([word({ text: '1990', pos: ['num'] }), word(noun('年')), grammar('に'), praised()], '1990年')).toBe('to / at / in');
  });
});

describe('a year written in digits', () => {
  it('is a time too (1990|年に)', () => {
    const pieces = [unknown('1990'), word(noun('年')), grammar('に'), word(verb('ほめられた', 'ほめる', ['Passive', 'Past']), 'ほめる')];
    expect(labelOf(pieces, '年')).toBe('to / at / in');
  });
});

describe('だって at the end', () => {
  const datte = () => grammar('だって', 'conjunction', 'but / because (casual)');
  const HEARD = '…, I heard (だって: passing on what was said)';

  it('is what was heard after a noun', () => {
    expect(labelOf([word(noun('雨')), datte()], '雨')).toBe(HEARD);
  });

  it('is "even" after a question word or a number', () => {
    expect(labelOf([word(pronoun('いつ')), datte()], 'いつ')).toBe('even …');
    expect(labelOf([word(noun('何度')), datte()], '何度')).toBe('even …');
    expect(labelOf([word({ text: '三', pos: ['num'] }), datte()], '三')).toBe('even …');
  });
});
