import {
  checkChinto,
  generateChinto,
  buildChintoIndex,
  matchChinto,
  normalizeAnswer,
  scoreAnswers,
  type ChintoPrompt,
} from '@/utils/daily/chinto';
import type { DailyKanji, DailyWord } from '@/utils/daily/levels';
import {
  checkNakama,
  countHerrings,
  fitsLabel,
  labelText,
  type NakamaGroup,
  type NakamaLabel,
  type NakamaPuzzle,
  type NakamaTile,
} from '@/utils/daily/nakama';

let nextId = 5000;
function tile(text: string, reading: string, extra: Partial<NakamaTile> = {}): NakamaTile {
  nextId += 100;
  const kanji = [...text].filter((ch) => /[一-鿿]/.test(ch));
  return {
    wordId: nextId,
    word: text,
    reading,
    text,
    gloss: '',
    jlpt: 4,
    kanji,
    onReadings: [],
    parts: kanji,
    conjugation: null,
    mainlyNa: false,
    verb: false,
    vt: false,
    vi: false,
    related: [],
    ...extra,
  };
}

function board(groups: [NakamaLabel, NakamaTile[]][]): NakamaPuzzle {
  const g: NakamaGroup[] = groups.map(([label, tiles]) => ({ label, text: labelText(label), members: tiles.map((t) => t.wordId) }));
  return { day: '2026-11-04', level: 4, groups: g, tiles: groups.flatMap(([, tiles]) => tiles), herrings: 0 };
}

const v = (text: string, reading: string, conjugation: string, extra: Partial<NakamaTile> = {}) =>
  tile(text, reading, { conjugation, verb: true, ...extra });

describe('Nakama checker', () => {
  const withKai = (): [NakamaLabel, NakamaTile[]] => [
    { kind: 'kanji', kanji: '会' },
    [tile('会社', 'かいしゃ'), tile('会議', 'かいぎ'), tile('会話', 'かいわ'), tile('出会い', 'であい')],
  ];
  const ruTrap = (): [NakamaLabel, NakamaTile[]] => [
    { kind: 'ruTrap' },
    [v('帰る', 'かえる', 'v5r'), v('切る', 'きる', 'v5r'), v('知る', 'しる', 'v5r'), v('入る', 'はいる', 'v5r')],
  ];
  const naI = (): [NakamaLabel, NakamaTile[]] => [
    { kind: 'naI' },
    ['きれいな', '嫌いな', '丁寧な', '失礼な'].map((t, i) =>
      tile(t, ['きれい', 'きらい', 'ていねい', 'しつれい'][i], { conjugation: 'adj-na', mainlyNa: true }),
    ),
  ];
  const transitive = (): [NakamaLabel, NakamaTile[]] => [
    { kind: 'transitive' },
    [
      v('開ける', 'あける', 'v1', { vt: true }),
      v('閉める', 'しめる', 'v1', { vt: true }),
      v('始める', 'はじめる', 'v1', { vt: true }),
      v('止める', 'とめる', 'v1', { vt: true }),
    ],
  ];

  it('accepts a board where every word fits only its own group', () => {
    expect(checkNakama(board([withKai(), ruTrap(), naI(), transitive()]))).toEqual([]);
  });

  it('rejects a word that fits two labels', () => {
    const [label, tiles] = transitive();
    // 帰る is a る-verb trap and, marked transitive here, also fits "take を".
    tiles[3] = v('帰す', 'かえす', 'v5s', { vt: true });
    const trap = ruTrap();
    trap[1][0] = { ...trap[1][0], vt: true };
    expect(checkNakama(board([withKai(), trap, naI(), [label, tiles]]))).toContain('帰る also fits take を (transitive)');
  });

  it('rejects two tiles that look the same, a word in no group, and "with 研" words sharing a second kanji', () => {
    const same = withKai();
    same[1][1] = tile('会社', 'かいしゃ');
    expect(checkNakama(board([same, ruTrap(), naI(), transitive()]))).toContain('two tiles look the same');
    const ken: [NakamaLabel, NakamaTile[]] = [
      { kind: 'kanji', kanji: '研' },
      [tile('研究', 'けんきゅう'), tile('研究者', 'けんきゅうしゃ'), tile('研修', 'けんしゅう'), tile('研ぐ', 'とぐ')],
    ];
    expect(checkNakama(board([ken, ruTrap(), naI(), transitive()]))).toContain('with 研: two words share 究');
    const puzzle = board([withKai(), ruTrap(), naI(), transitive()]);
    puzzle.groups[0].members.pop();
    expect(checkNakama(puzzle)).toEqual(expect.arrayContaining(['with 会: 3 words', '出会い in no group']));
  });

  it('tests what the learner sees: the part as drawn, an on-reading, a verb marked both ways', () => {
    expect(fitsLabel(tile('海', 'うみ', { parts: ['海', '氵', '毎'] }), { kind: 'part', part: '氵', name: 'water' })).toBe(true);
    expect(fitsLabel(tile('前', 'まえ', { parts: ['前', '刂', '月'] }), { kind: 'part', part: '刀', name: 'sword' })).toBe(false);
    const issho = tile('一生', 'いっしょう', { onReadings: [{ kanji: '生', reading: 'しょう' }] });
    expect(fitsLabel(issho, { kind: 'reading', kanji: '生', reading: 'しょう' })).toBe(true);
    expect(fitsLabel(issho, { kind: 'reading', kanji: '生', reading: 'せい' })).toBe(false);
    // 開く is marked vt and vi: it fits "take を", so it can't sit in another group beside it.
    expect(fitsLabel(v('開く', 'ひらく', 'v5k', { vt: true, vi: true }), { kind: 'transitive' })).toBe(true);
    // A する-noun is shown as a noun.
    expect(fitsLabel(tile('研究', 'けんきゅう', { conjugation: 'vs', vt: true }), { kind: 'transitive' })).toBe(false);
  });

  it('counts red herrings: a word with a reading group’s kanji read another way', () => {
    const bun: [NakamaLabel, NakamaTile[]] = [
      { kind: 'reading', kanji: '分', reading: 'ぶん' },
      ['半分', '自分', '分野', '気分'].map((t) => tile(t, '', { onReadings: [{ kanji: '分', reading: 'ぶん' }] })),
    ];
    const trans = transitive();
    trans[1][3] = v('分ける', 'わける', 'v1', { vt: true });
    const puzzle = board([withKai(), bun, naI(), trans]);
    expect(checkNakama(puzzle)).toEqual([]);
    expect(countHerrings(puzzle)).toBe(1);
  });
});

let wordId = 9000;
function word(spelling: string, reading: string, usage: number, extra: Partial<DailyWord> = {}): DailyWord {
  wordId += 100;
  return {
    id: wordId,
    word: spelling,
    reading,
    jlpt: 5,
    usage,
    coreRank: null,
    conjugation: null,
    pos: ['n'],
    firstPos: ['n'],
    misc: [],
    gloss: '',
    ...extra,
  };
}

describe('Chintō', () => {
  it('scores from 10 for the most common answer to 100 for the rarest, ties alike', () => {
    const scored = scoreAnswers([word('a', 'a', 50), word('b', 'b', 5), word('c', 'c', 5), word('d', 'd', 1)], new Map());
    expect(scored.map((a) => a.score)).toEqual([10, 40, 40, 100]);
  });

  it('matches a spelling, kana, katakana or romaji, and offers the other words a reading finds', () => {
    const forms = new Map<number, string[]>();
    const kanshin = word('関心', 'かんしん', 40);
    const kanshin2 = word('感心', 'かんしん', 20);
    const prompt: ChintoPrompt = {
      kind: 'kanji',
      key: 'kanji:心',
      text: 'a word with 心',
      answers: scoreAnswers([kanshin, kanshin2, word('安心', 'あんしん', 30)], forms),
    };
    expect(matchChinto(prompt, '感心')!.answer.word).toBe('感心');
    expect(matchChinto(prompt, 'kanshin')!.answer.word).toBe('関心');
    expect(matchChinto(prompt, 'カンシン')!.others.map((a) => a.word)).toEqual(['感心']);
    expect(matchChinto(prompt, '心配')).toBeNull();
    expect(normalizeAnswer(' Anshin ')).toBe('あんしん');
  });

  it('builds prompts with 20+ answers and seven different ones a day', () => {
    const words = Array.from({ length: 30 }, (_, i) => word(`生${String.fromCharCode(0x4e00 + i)}`, `せい${i}`, 30 - i));
    const kanji: DailyKanji[] = ['生', ...Array.from({ length: 30 }, (_, i) => String.fromCharCode(0x4e00 + i))].map((k) => ({
      id: k.codePointAt(0)!,
      literal: k,
      jlpt: 5,
      onyomi: [],
      kunyomi: [],
      meanings: [],
      parts: [k],
    }));
    const index = buildChintoIndex({ words, kanji, readings: new Map(), forms: new Map() }, 5);
    expect(index.prompts.get('kanji')!.map((p) => p.key)).toEqual(['kanji:生']);
    // A kind with a single prompt comes every third day.
    const days = ['2026-11-04', '2026-11-05', '2026-11-06'].map((d) => generateChinto(index, d));
    expect(days.map((d) => d.prompts.length).sort()).toEqual([0, 0, 1]);
    expect(checkChinto(days.find((d) => d.prompts.length === 1)!)).toEqual(['1 prompts']);
  });

  it("asks for a な-adjective by the word's class, not its first sense", () => {
    const na = Array.from({ length: 12 }, (_, i) => word(`静${i}`, `しず${i}`, 20 - i, { conjugation: 'adj-na', firstPos: ['adj-na'] }));
    const hima = word('暇', 'ひま', 30, { conjugation: 'adj-na', firstPos: ['n'] });
    const futsu = word('普通', 'ふつう', 40, { conjugation: 'adj-no', firstPos: ['adj-no', 'adj-na'] });
    const taitei = word('大抵', 'たいてい', 40, { conjugation: 'adj-no', firstPos: ['adj-na', 'adv', 'n'] });
    const index = buildChintoIndex({ words: [...na, hima, futsu, taitei], kanji: [], readings: new Map(), forms: new Map() }, 5);
    const answers = index.prompts.get('adjNa')![0].answers.map((a) => a.word);
    expect(answers).toContain('暇');
    expect(answers).not.toContain('普通');
    expect(answers).not.toContain('大抵');
  });

  it('rejects a day with a prompt twice or too few answers', () => {
    const prompt: ChintoPrompt = { kind: 'kanji', key: 'kanji:生', text: 'a word with 生', answers: scoreAnswers([word('生', 'せい', 3)], new Map()) };
    const problems = checkChinto({ day: '2026-11-04', level: 5, prompts: [prompt, prompt] });
    expect(problems).toEqual(expect.arrayContaining(['2 prompts', 'a prompt twice', 'a word with 生: 1 answers']));
  });
});
