/**
 * The grammar drill's rules (utils/grammarDrill.ts) on sentences broken down against the built dictionary: a correct
 * alternative is never offered as a wrong choice. Add any sentence the learner flags from `npm run grammar:drill-eval`
 * to AMBIGUOUS. Skipped until `npm run db:build` has been run.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

const describeIfBuilt = hasDictionary ? describe : describe.skip;

/**
 * [sentence, the particle blanked (its first piece), the particles that would be right too and must never be offered].
 * Each is drilled at lesson 12 (every particle pattern taught) and with many seeds.
 */
const AMBIGUOUS = [
  ['学校に行きます。', 'に', ['へ']],
  ['友達と会います。', 'と', ['に']],
  ['私は学生です。', 'は', ['が', 'も']],
  ['部屋を出ます。', 'を', ['から']],
  ['部屋から出ました。', 'から', ['を']],
  ['日本へ行きます。', 'へ', ['に']],
  ['東京から大阪まで行きました。', 'まで', ['に', 'へ']],
  ['パンや卵を買いました。', 'や', ['と']],
  ['私の好きな本です。', 'の', ['が']],
  ['私が行きます。', 'が', ['は', 'も']],
  // Flagged in the eval (30 Nov 2026): NのN is always grammatical, and より can follow almost any noun.
  ['私は学生じゃありません。', 'は', ['の', 'が', 'も']],
  ['昨日は曇りだった。', 'は', ['より', 'が', 'も']],
  // December 2026: right answers marked wrong.
  ['ここから一番近い駅はどこですか。', 'から', ['に', 'を']],
  ['その靴下はどこで買ったの？', 'で', ['から']],
  ['切手はどこで売っていますか。', 'で', ['が', 'から']],
  ['授業は八時に始まります。', 'に', ['から', 'へ', 'まで', 'と']],
  ['友達に本を借りました。', 'に', ['から']],
  ['庭に花が咲いています。', 'に', ['で']],
  ['冬は雪が多い。', 'は', ['に', 'で']],
  // Survey of every question (27 Dec 2026).
  ['お皿は洗うから。', 'は', ['から', 'まで']],
  ['いつも朝一にこれをします。', 'に', ['で', 'から']],
  ['角部屋でお願いします。', 'で', ['に']],
  ['私の兄は忙しくありませんよ。', 'の', ['と', 'や']],
  ['月曜日で大丈夫？', 'で', ['まで']],
  ['何の病気ですか。', 'の', ['で', 'と']],
  ['次の駅で降ります。', 'で', ['を']],
  ['次の駅を降ります。', 'を', ['で']],
  ['話が違うじゃないか。', 'が', ['と']],
  ['毎日お酒を飲みますか。', 'か', ['の']],
  ['来週からテストが始まる。', 'が', ['から']],
  ['友達の自転車のうしろに乗りました。', 'に', ['から']],
  ['きのう教室にハンカチを忘れました。', 'に', ['で']],
];

/** [sentence, the piece, the pattern it is not]: the same letters, another point. */
const NOT_THIS_POINT = [
  ['風邪を引かないでね。', 'で', 'de-place'],
  ['映画を見に行きます。', 'に', 'ni-target'],
  ['日本で一番高い山はどれですか。', 'で', 'de-place'],
  ['いろいろとありがとうございました。', 'と', 'to-and'],
  ['おじいさんはとてもゆっくりと話す。', 'と', 'to-and'],
  ['今週、テストが四つもありました。', 'も', 'mo-also'],
  ['これは頭にくる。', 'に', 'ni-target'],
  ['どこで手に入りますか。', 'に', 'ni-target'],
  ['お風呂先に入るね。', 'に', 'ni-target'],
  ['これが郵便局で、あれが銀行です。', 'で', 'de-place'],
];
/** What must still be asked, right beside it. */
const STILL_THIS_POINT = [
  ['図書館で勉強します。', 'で', 'de-place'],
  ['七時に起きます。', 'に', 'ni-target'],
  ['遅くまで起きていた。', 'まで', 'kara-made'],
];

/** [sentence, English, what is right as well and never offered]; no question at all when the English does not say it is over. */
const FORMS_BY_ENGLISH = [
  ['あなたを彼に紹介しよう。', "I'll introduce you to him.", ['紹介する']],
  ['窓を開けましょう。', "I'll open the window.", ['開けます']],
];

/** [sentence, a pattern it must be detected with]: what puts it at its real lesson (the pool's maxMnn). */
const LEVELS = [
  ['大変なのはみんな一緒よ。', 'no-nominal'],
  ['スポーツは見るのもするのも好きです。', 'no-nominal'],
];

/** [sentence, English]: no form item (日本人 + 学生: the noun may be a fragment of a compound). */
const NO_FORM = [['彼は日本人学生ではありません。', 'He is not a Japanese student.']];

/** [sentence, English, the lesson, what every choice set must satisfy]. */
const FORMS = [
  ['テレビを見ませんでした。', "I didn't watch TV.", 12, ['見ませんでした'], ['見なかった', '見た']],
  ['本があります。', 'There is a book.', 12, ['あります'], ['ありましょう']],
  ['昨日は寒かったです。', 'It was cold yesterday.', 12, ['寒かったです'], ['寒かった', '寒い']],
  ['この部屋は静かです。', 'This room is quiet.', 12, ['静かです'], ['静かだ', '静かじゃない']],
  // Noun predicates: only the copula is blanked (the breakdown splits 学生 + でした, 学生 + じゃ + ありませんでした).
  ['昨日は雨でした。', 'It was rainy yesterday.', 12, ['でした', 'です', 'じゃありません', 'じゃありませんでした'], ['だった', '雨でした']],
  ['私は学生じゃありませんでした。', 'I was not a student.', 12, ['じゃありませんでした', 'じゃありません'], ['ではありません', 'じゃなかったです', 'ありません']],
  // The polite past negative of adjectives, in both spellings; the other choices keep the answer's spelling.
  ['その店は高くなかったです。', "That shop wasn't expensive.", 12, ['高くなかったです', '高くないです'], ['高くありません', '高くありませんでした']],
  ['その店は高くありませんでした。', "That shop wasn't expensive.", 12, ['高くありませんでした', '高くありません'], ['高くないです', '高くなかったです']],
  ['部屋は静かではありませんでした。', "The room wasn't quiet.", 12, ['静かではありませんでした', '静かではありません'], ['静かじゃありません', '静かじゃありませんでした']],
];

/** Sentences with a が after a predicate ("but"): only the が of the subject is a blank. */
const CLAUSE_GA = [['雨が降っていますが、行きます。', 1]];

const SEEDS = Array.from({ length: 60 }, (_, i) => i * 104729 + 3);

describeIfBuilt('grammar drill rules on real breakdowns', () => {
  const { breakDownCorpus } = require('../breakdown');
  const { createRandom } = require('../../../utils/daily/seed');
  const drill = require('../../../utils/grammarDrill');

  let breakdowns;
  beforeAll(async () => {
    mockDb = createNodeDatabase();
    const texts = [...AMBIGUOUS, ...FORMS, ...CLAUSE_GA, ...LEVELS, ...NO_FORM, ...NOT_THIS_POINT, ...STILL_THIS_POINT, ...FORMS_BY_ENGLISH].map(([text]) => text);
    const made = await breakDownCorpus(texts.map((japanese, i) => ({ id: 900000000 + i, japanese })), { kanjiBoxes: false });
    breakdowns = new Map(texts.map((text, i) => [text, made[i]]));
  });

  it.each(AMBIGUOUS)('%s: the blank %s never offers %j', (text, answer, never) => {
    const { pieces } = breakdowns.get(text);
    const blank = drill.particleBlanks(pieces, 12).find((b) => b.answer === answer);
    expect(blank).toBeDefined();
    for (const fromNotes of [false, true]) {
      for (const seed of SEEDS) {
        const nounAfter = drill.followedByNoun(pieces, blank.index);
        const result = drill.buildParticleChoices({ answer, upTo: 12, rng: createRandom(seed), fromNotes, nounAfter, attested: (p) => drill.alsoRightBefore(pieces, blank.index, answer).includes(p) });
        expect(result).not.toBeNull();
        for (const particle of never) expect(result.choices).not.toContain(particle);
      }
    }
  });

  it.each(NOT_THIS_POINT)('%s: %s is not asked as %s', (text, particle, id) => {
    expect(drill.particleBlanks(breakdowns.get(text).pieces, 50).filter((b) => b.answer === particle && b.patternId === id)).toEqual([]);
  });

  it.each(STILL_THIS_POINT)('%s: %s is still asked as %s', (text, particle, id) => {
    expect(drill.particleBlanks(breakdowns.get(text).pieces, 50).filter((b) => b.answer === particle && b.patternId === id)).toHaveLength(1);
  });

  it.each(FORMS_BY_ENGLISH)('%s (%s) never offers %j', (text, english, never) => {
    const { pieces } = breakdowns.get(text);
    const blank = drill.formBlank(pieces, english);
    for (const seed of SEEDS) {
      const result = drill.buildFormChoices(blank, 50, createRandom(seed), english);
      expect(result).not.toBeNull();
      for (const form of never) expect(result.choices).not.toContain(form);
    }
  });

  it('asks no affirmative form when the English negates', async () => {
    const [made] = await breakDownCorpus([{ id: 900000998, japanese: 'このコーヒーはぬるいです。' }], { kanjiBoxes: false });
    const ask = (english) => drill.buildFormChoices(drill.formBlank(made.pieces, english), 50, createRandom(1), english);
    expect(ask('This coffee is not hot enough.')).toBeNull();
    expect(ask('This coffee is lukewarm.')).not.toBeNull();
  });

  it('asks a past form only when the English says it is over', async () => {
    const [made] = await breakDownCorpus([{ id: 900000999, japanese: 'はい、わかりました。' }], { kanjiBoxes: false });
    const ask = (english) => drill.buildFormChoices(drill.formBlank(made.pieces, english), 50, createRandom(1), english);
    expect(ask('Yes, I understand.')).toBeNull();
    expect(ask('Yes, I understood.')).not.toBeNull();
  });

  it.each(LEVELS)('%s is detected with %s', (text, id) => {
    const { patternsInLine } = require('../../../utils/grammarPatterns');
    expect(patternsInLine(breakdowns.get(text).pieces).map((p) => p.id)).toContain(id);
  });

  it.each(NO_FORM)('%s (%s) has no form item', (text, english) => {
    expect(drill.formBlank(breakdowns.get(text).pieces, english)).toBeNull();
  });

  it.each(CLAUSE_GA)('%s: only the subject が is a blank', (text, count) => {
    const { pieces } = breakdowns.get(text);
    const ga = drill.particleBlanks(pieces, 12).filter((b) => b.answer === 'が');
    expect(ga).toHaveLength(count);
    expect(pieces[ga[0].index - 1].kind).toBe('word');
    expect(pieces[ga[0].index - 1].match.steps).toEqual([]);
  });

  it.each(FORMS)('%s (%s) at lesson %i', (text, english, upTo, keep, never) => {
    const { pieces } = breakdowns.get(text);
    const blank = drill.formBlank(pieces, english);
    expect(blank).not.toBeNull();
    expect(blank.answer).toBe(keep[0]);
    for (const seed of SEEDS) {
      const result = drill.buildFormChoices(blank, upTo, createRandom(seed));
      expect(result).not.toBeNull();
      for (const form of keep) expect(result.choices).toContain(form);
      for (const form of never) expect(result.choices).not.toContain(form);
    }
  });

  it('drops an adjective form item until its past is taught (two polite forms at lesson 8)', () => {
    const blank = drill.formBlank(breakdowns.get('この部屋は静かです。').pieces, 'This room is quiet.');
    expect(drill.buildFormChoices(blank, 8, createRandom(1))).toBeNull();
  });
});

describeIfBuilt('the grammar drill pool (assets/grammar-drill-pool.json)', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const pool = require('../grammarDrillPool');
  const file = path.resolve(__dirname, '../../../assets/grammar-drill-pool.json');

  beforeAll(() => {
    mockDb = createNodeDatabase();
  });

  it('is small enough to ship', () => {
    expect(fs.statSync(file).size).toBeLessThan(1100 * 1024);
    const { format, dictVersion, entries } = pool.readGrammarDrillPool(JSON.parse(fs.readFileSync(file, 'utf8')));
    expect(entries.every((e) => e.p.every((id) => typeof id === 'string'))).toBe(true);
    expect(format).toBe(pool.GRAMMAR_DRILL_POOL_FORMAT);
    expect(typeof dictVersion).toBe('string');
    expect(entries.length).toBeGreaterThan(1000);
  });

  it('leaves out the sentences the learner flagged', async () => {
    // 貴方 (usually written あなた) in kanji reads stiff.
    expect(await pool.getGrammarDrillPoolEntry(514832)).toBeNull();
    // Nominal 〜のは (lesson 38) puts the sentence past lesson 12.
    const nominal = await pool.getGrammarDrillPoolEntry(11603970);
    expect(nominal === null || nominal.m >= 38).toBe(true);
  });

  it('still matches the breakdown (else: npm run grammar:drill-pool)', async () => {
    const { entries } = pool.readGrammarDrillPool(JSON.parse(fs.readFileSync(file, 'utf8')));
    const step = Math.max(1, Math.floor(entries.length / 40));
    const stale = [];
    for (let i = 0; i < entries.length; i += step) {
      const now = await pool.getGrammarDrillPoolEntry(entries[i].id);
      if (JSON.stringify(now) !== JSON.stringify(entries[i])) stale.push(`#${entries[i].id}: ${now ? JSON.stringify(now) : 'no longer fits'}`);
    }
    expect(stale).toEqual([]);
  }, 120000);
});
