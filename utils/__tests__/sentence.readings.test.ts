import { deinflect, SPOKEN_NOUNS } from '@/utils/deinflect';
import { breakDownSentence, kanaShare, kanaTextUse, type Piece } from '@/utils/sentence';
import { BEFORE_LENGTH, COPULA_PREDICATES, copulaAfterPredicate, KANSAI_COPULA_FORMS, meetsCondition } from '@/utils/spokenForms';
import type { Word } from '@/types/kanji';

/**
 * Which word a kana form is read as (docs/breakdown.md 7.4, 7.6.7), against a small lexicon whose counts are the real
 * dictionary's: the rules that choose between words, each with lines where it must fire and lines where it must not.
 * The same checks run against the whole dictionary in services/db/__tests__/breakdown.readings.integration.test.js.
 */

interface Spec {
  conjugation?: string | null;
  usage?: number;
  kanaUsage?: number;
  common?: boolean;
  pos?: string[];
  uk?: boolean;
}

let nextId = 1;
/** A dictionary word: kana-only when `spelling` is its reading. */
function word(spelling: string, reading: string, spec: Spec = {}): Word {
  const id = nextId;
  nextId += 1;
  return {
    id,
    word: spelling,
    reading,
    furigana: [],
    senses: [{ pos: spec.pos ?? ['n'], glosses: [spelling], misc: spec.uk ? ['uk'] : [] }],
    meaning: spelling,
    jlpt: null,
    vocabJlpt: null,
    rank: 0,
    conjugation: spec.conjugation ?? null,
    usage: spec.usage ?? 0,
    kanaUsage: spec.kanaUsage,
    pitch: [],
    common: spec.common ?? true,
  } as Word;
}

const LEXICON: Word[] = [
  word('宿題', 'しゅくだい', { usage: 307 }),
  word('済む', 'すむ', { conjugation: 'v5m', usage: 83, kanaUsage: 48, pos: ['v5m'] }),
  word('住む', 'すむ', { conjugation: 'v5m', usage: 792, kanaUsage: 16, pos: ['v5m'] }),
  word('蓮', 'はす', { usage: 2, kanaUsage: 1, uk: true }),
  word('やる', 'やる', { conjugation: 'v5r', usage: 1242, pos: ['v5r'] }),
  word('やった', 'やった', { usage: 1, pos: ['int'] }),
  word('やる気', 'やるき', { usage: 18 }),
  word('気', 'き', { usage: 99 }),
  word('そう', 'そう', { usage: 389, pos: ['adv'], uk: true }),
  word('ほんま', 'ほんま', { usage: 1, common: false, pos: ['n', 'adj-na'], uk: true }),
  word('嫌', 'いや', { conjugation: 'adj-na', usage: 118, kanaUsage: 69, pos: ['adj-na'] }),
  word('町', 'まち', { usage: 541, kanaUsage: 1 }),
  word('悪寒', 'おかん', { usage: 0 }),
  word('お母さん', 'おかあさん', { usage: 205, kanaUsage: 7 }),
  word('お父さん', 'おとうさん', { usage: 225, kanaUsage: 17 }),
  word('要る', 'いる', { conjugation: 'v5r', usage: 62, kanaUsage: 43, pos: ['v5r'], uk: true }),
  word('行く', 'いく', { conjugation: 'v5k-s', usage: 4647, kanaUsage: 787, pos: ['v5k-s'] }),
  word('言う', 'いう', { conjugation: 'v5u', usage: 4633, kanaUsage: 1124, pos: ['v5u'] }),
  word('取る', 'とる', { conjugation: 'v5r', usage: 787, kanaUsage: 321, pos: ['v5r'] }),
  word('摂る', 'とる', { conjugation: 'v5r', usage: 86, kanaUsage: 78, pos: ['v5r'], uk: true }),
  word('なまけもの', 'なまけもの', { usage: 0, common: false, uk: true }),
  word('怠け者', 'なまけもの', { usage: 43, kanaUsage: 2 }),
  word('苛め', 'いじめ', { usage: 5, kanaUsage: 4, uk: true }),
  word('花', 'はな', { usage: 100 }),
  word('物', 'もの', { usage: 600 }),
  word('撒く', 'まく', { conjugation: 'v5k', usage: 20, kanaUsage: 5, pos: ['v5k'] }),
];

const lookup = (term: string): Word[] => LEXICON.filter((w) => w.word === term || w.reading === term);

/** The line as "piece=word" (dictionary spelling, with its step labels), "piece#grammar" or "piece" for the rest. */
function read(text: string): string[] {
  const pieces: Piece[] = breakDownSentence(text, lookup);
  return pieces
    .filter((p) => p.kind !== 'punctuation')
    .map((p) => (p.kind === 'word' ? `${p.text}=${p.match.word.word}` : p.kind === 'grammar' ? `${p.text}#grammar` : p.text));
}
const readSteps = (text: string): string[][] =>
  breakDownSentence(text, lookup).flatMap((p) => (p.kind === 'word' ? [p.match.steps] : []));

describe('the Kansai だった (やった, やったら, やったり)', () => {
  it.each([
    ['そうやったんや', 'やった#grammar'],
    ['ほんまやった', 'やった#grammar'],
    ['ほんまやったら', 'やったら#grammar'],
    ['ほんまやったり', 'やったり#grammar'],
    // An adjectival noun of the dictionary right before it.
    ['嫌やったんや', 'やった#grammar'],
    // The explaining ん right before it.
    ['行くんやった', 'やった#grammar'],
  ])('%s has the copula %s', (line, piece) => {
    expect(read(line)).toContain(piece);
  });

  it.each([
    // The verb やる: with an object, after an adverb, て-form + やる, an object left out, the manner そうやって.
    ['宿題をやった', 'やった=やる'],
    ['宿題やった', 'やった=やる'],
    ['よくやった', 'やった=やる'],
    ['見てやった', 'やった=やる'],
    ['そうやって', 'やって=やる'],
    // そう, こう, どう, ああ are the manner before たら, たり: "if you do it so".
    ['そうやったら', 'やったら=やる'],
    ['そうやったり', 'やったり=やる'],
  ])('%s keeps %s', (line, piece) => {
    expect(read(line)).toContain(piece);
    expect(read(line).filter((p) => /^(?:やった|やったら|やったり)#grammar$/.test(p))).toEqual([]);
  });

  it('is not a copula opening a line or standing alone (やった! "hooray")', () => {
    expect(read('やった')).not.toContain('やった#grammar');
    expect(read('やった。')).not.toContain('やった#grammar');
  });

  it('keeps its conditions as data', () => {
    expect(KANSAI_COPULA_FORMS.map((f) => f.entry.text)).toEqual(['やった', 'やったら', 'やったり']);
    for (const form of KANSAI_COPULA_FORMS) {
      expect(form.entry.kind).toBe('copula');
      // No kanji in the note: a grammar text needs furigana on every kanji (rules.md 12).
      expect(form.entry.note).not.toMatch(/\p{Script=Han}/u);
    }
    const [past, ifForm] = KANSAI_COPULA_FORMS;
    expect(meetsCondition(past.condition, 'ほんま', 'んや')).toBe(true);
    expect(meetsCondition(past.condition, 'ほんま', 'ー')).toBe(false);
    expect(meetsCondition(ifForm.condition, 'ほんま', '')).toBe(true);
    expect(meetsCondition(ifForm.condition, 'そう', '')).toBe(false);
    // Only the last BEFORE_LENGTH characters count.
    expect(meetsCondition(ifForm.condition, 'そう' + 'い'.repeat(BEFORE_LENGTH), '')).toBe(true);
    expect(copulaAfterPredicate('これは宿題', false)).toBe(false);
    expect(copulaAfterPredicate('これは宿題', true)).toBe(true);
    expect(COPULA_PREDICATES.test('ほんま')).toBe(true);
    expect(COPULA_PREDICATES.test('を')).toBe(false);
  });
});

describe('spoken nouns in katakana (オカン, オトン)', () => {
  it('reads オカン as お母さん, not 悪寒', () => {
    expect(read('オカンが怒っとった')[0]).toBe('オカン=お母さん');
    expect(read('うちのオカンはうるさい')).toContain('オカン=お母さん');
    expect(read('オトンとオカン')).toEqual(expect.arrayContaining(['オトン=お父さん', 'オカン=お母さん']));
    expect(readSteps('オカン')[0][0]).toMatch(/^オカン: mom/);
  });

  it('keeps おかん in hiragana the chill', () => {
    expect(read('おかん')).toEqual(['おかん=悪寒']);
  });

  it('is only a whole run of katakana', () => {
    // Not inside a longer run (ミオカンナ is a name or a loanword) and not as カン alone.
    expect(read('ミオカンナ')).not.toContain('オカン=お母さん');
    expect(read('オカンナ').join(' ')).not.toContain('お母さん');
    expect(read('カン').join(' ')).not.toContain('お母さん');
  });

  it('is data: every entry deinflects, only as written', () => {
    for (const noun of SPOKEN_NOUNS) {
      expect(deinflect(noun.written).some(({ term, steps }) => term === noun.term && steps[0] === noun.label)).toBe(true);
    }
    expect(deinflect('オカンナ').some(({ term }) => term === 'お母さん')).toBe(false);
    expect(deinflect('おかん').some(({ term }) => term === 'お母さん')).toBe(false);
  });
});

describe('a kana form and its homographs', () => {
  it('reads 宿題はすんだ as 済む, not はす + んだ', () => {
    const line = read('宿題はすんだ');
    expect(line).toContain('すんだ=済む');
    expect(line).not.toContain('はす=蓮');
  });

  it('keeps 住む for kanji and 蓮 as a word of its own', () => {
    expect(read('町に住んだ')).toContain('住んだ=住む');
    expect(read('はす')).toEqual(['はす=蓮']);
  });

  it('reads いった as 言う or 行く, not 要る (rare as kana beside them)', () => {
    expect(read('いった')[0]).not.toBe('いった=要る');
    expect(read('いった')[0]).toMatch(/^いった=(?:言う|行く)$/);
  });

  // Not yet: とった is 摂る (86 uses, 78 in kana) beside 取る (787, 321): the counts alone cannot tell it from 嘘をついた, where 吐く
  // (33, 18) must win over 付く (193, 158), so a rule that demotes 摂る demotes 吐く too (services/db/__eval__/readings.heldout.json).
  it('keeps 吐く for the つく of a lie, whose kana uses are a tenth of 付く', () => {
    const lexicon = [...LEXICON, word('嘘', 'うそ', { usage: 200 }), word('付く', 'つく', { conjugation: 'v5k', usage: 193, kanaUsage: 158, pos: ['v5k'] }), word('吐く', 'つく', { conjugation: 'v5k', usage: 33, kanaUsage: 18, pos: ['v5k'], uk: true })];
    const pieces = breakDownSentence('嘘をついた', (term) => lexicon.filter((w) => w.word === term || w.reading === term));
    expect(pieces.flatMap((p) => (p.kind === 'word' ? [p.match.word.word] : []))).toContain('吐く');
  });

  it('keeps a word that is the only one it could be', () => {
    expect(read('いる')).toEqual(['いる=要る']);
    expect(read('やる気')).toEqual(['やる気=やる気']);
    expect(read('やる気がない')[0]).toBe('やる気=やる気');
  });

  it('keeps a kana word beside a rarely used kanji one (the leader needs enough uses)', () => {
    expect(read('なまけもの')).toHaveLength(1);
    // Not split into はな + まけ + もの when the word's kanji spelling is hardly written in kana (怠け者, 2 uses).
    expect(read('ジョンはなまけものだ')).toContain('なまけもの=なまけもの');
    expect(read('いじめ')).toEqual(['いじめ=苛め']);
  });

  it('counts a kana word by all its uses and a kanji word by its uses in kana', () => {
    expect(kanaTextUse({ word: 'やる', reading: 'やる', usage: 1242 })).toBe(1242);
    expect(kanaTextUse({ word: '行く', reading: 'いく', usage: 4647, kanaUsage: 787 })).toBe(787);
    expect(kanaTextUse({ word: '宿題', reading: 'しゅくだい', usage: 307 })).toBe(0);
    expect(kanaShare({ usage: 62, kanaUsage: 43 })).toBeGreaterThan(kanaShare({ usage: 4647, kanaUsage: 787 }));
  });
});
