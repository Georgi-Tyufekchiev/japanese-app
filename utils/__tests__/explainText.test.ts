import { cutReadings, japaneseRuns, kanjiRuns, refersTo, rubyLine, withRuby } from '@/utils/explainText';
import { parseRubyText, rubyPlainText } from '@/utils/ruby';

const SKY = [{ text: '空', reading: 'そら' }, { text: 'が' }, { text: '白', reading: 'しろ' }, { text: 'い' }];
const plain = (ruby: string) => rubyPlainText(parseRubyText(ruby));

describe('Japanese in an explanation', () => {
  it('finds the runs, and those with kanji', () => {
    expect(japaneseRuns('so 空が, then しまう. 「白い」')).toEqual(['空が', 'しまう', '白い']);
    expect(kanjiRuns('so 空が, then しまう. 「白い」')).toEqual(['空が', '白い']);
  });

  it('cuts a run out of a read line, never through a reading', () => {
    expect(cutReadings(SKY, '白い')).toEqual([{ text: '白', reading: 'しろ' }, { text: 'い' }]);
    expect(cutReadings(SKY, 'が白')).toEqual([{ text: 'が' }, { text: '白', reading: 'しろ' }]);
    expect(cutReadings([{ text: '今日', reading: 'きょう' }], '今')).toBeNull();
    expect(cutReadings(SKY, '海')).toBeNull();
  });

  it('puts the readings in, without touching brackets and bars of the text', () => {
    const readings = new Map([['白い', cutReadings(SKY, '白い') ?? []]]);
    const text = '夜白い [a] |b| 白い';
    const ruby = withRuby(text, readings);
    expect(ruby).toContain('白[しろ]い');
    expect(plain(ruby)).toBe('夜白い 〔a〕 ∣b∣ 白い');
    expect(plain(withRuby('漢[かん]', new Map()))).toBe('漢〔かん〕');
    expect(withRuby('夜白い', new Map([['夜白い', [{ text: '夜' }, { text: '白', reading: 'しろ' }, { text: 'い' }]]]))).toBe('夜|白[しろ]い');
  });

  it('reads a line as it is written', () => {
    expect(rubyLine('空が 白い', SKY)).toBe('空[そら]が 白[しろ]い');
  });
});

describe('which line around is spoken of', () => {
  const before = ['海を見た', '雨がやんで'];
  const after = ['虹が出るかもしれない'];
  const refers = (text: string) => refersTo([text], '空が白い', before, after);

  it('by Japanese only that line has', () => {
    expect(refers('it follows 雨が from earlier')).toEqual({ before: 1, after: null });
    expect(refers('as in 海を, and かもしれない later')).toEqual({ before: 0, after: 0 });
  });

  it('not by Japanese of the line itself, or too short to tell', () => {
    expect(refers('空が is the subject; が and かも are small')).toEqual({ before: null, after: null });
  });

  it('by naming it in English, the nearest one', () => {
    expect(refers('The line before says who.')).toEqual({ before: 1, after: null });
    expect(refers('It goes on in the next line.')).toEqual({ before: null, after: 0 });
    expect(refersTo(['the previous line'], '空が白い', [], [])).toEqual({ before: null, after: null });
    // Words, not lines.
    expect(refers('が marks the noun just before it, and the verb comes after it.')).toEqual({ before: null, after: null });
  });
});
