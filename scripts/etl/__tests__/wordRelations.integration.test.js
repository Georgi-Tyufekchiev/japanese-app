/**
 * The built dictionary's synonyms and antonyms (WordNet) and conjugation classes, checked on core words: the opposites
 * every learner knows are listed both ways, antonyms are mutual, the noise of reading-less or noun matches is gone, and
 * a prefix such as 大 だい is no な-adjective. Skipped when dict.db isn't built; DICT_DB checks another build.
 *
 * @jest-environment node
 */
const fs = require('node:fs');
const path = require('node:path');

const DICT = process.env.DICT_DB ? path.resolve(process.env.DICT_DB) : path.resolve(__dirname, '../../../assets/dict.db');
const describeIfBuilt = fs.existsSync(DICT) ? describe : describe.skip;

/** Opposites the Japanese WordNet links (上手 / 下手, 甘い / 辛い and 楽しい / つまらない it doesn't). */
const OPPOSITES = [
  ['新しい', '古い'],
  ['大きい', '小さい'],
  ['高い', '安い'],
  ['高い', '低い'],
  ['長い', '短い'],
  ['多い', '少ない'],
  ['暑い', '寒い'],
  ['熱い', '冷たい'],
  ['早い', '遅い'],
  ['速い', '遅い'],
  ['広い', '狭い'],
  ['重い', '軽い'],
  ['強い', '弱い'],
  ['明るい', '暗い'],
  ['近い', '遠い'],
  ['易しい', '難しい'],
  ['良い', '悪い'],
  ['太い', '細い'],
  ['厚い', '薄い'],
  ['濃い', '薄い'],
  ['深い', '浅い'],
  ['好き', '嫌い'],
  ['静か', '煩い'],
  ['暖かい', '涼しい'],
  ['美しい', '醜い'],
  ['嬉しい', '悲しい'],
  ['固い', '柔らかい'],
  ['開ける', '閉める'],
  ['勝つ', '負ける'],
  ['増える', '減る'],
];

describeIfBuilt('word relations in dict.db', () => {
  let db;
  beforeAll(() => {
    const { DatabaseSync } = require('node:sqlite');
    db = new DatabaseSync(DICT, { readOnly: true, timeout: 10000 });
  });
  afterAll(() => db.close());

  const related = (word, kind) =>
    db
      .prepare(
        `SELECT DISTINCT x.word FROM word_relations r
           JOIN words w ON w.id = r.word_id JOIN words x ON x.id = r.related_id
          WHERE w.word = ? AND w.common = 1 AND r.kind = ?`,
      )
      .all(word, kind)
      .map((r) => r.word);

  it.each(OPPOSITES)('lists %s and %s as each other’s opposites', (a, b) => {
    expect(related(a, 'antonym')).toContain(b);
    expect(related(b, 'antonym')).toContain(a);
  });

  it('makes every antonym mutual', () => {
    const oneSided = db
      .prepare(
        `SELECT r.word_id AS wordId, r.related_id AS relatedId FROM word_relations r
          WHERE r.kind = 'antonym' AND NOT EXISTS (
            SELECT 1 FROM word_relations q WHERE q.kind = 'antonym' AND q.word_id = r.related_id AND q.related_id = r.word_id)`,
      )
      .all();
    expect(oneSided.slice(0, 10)).toEqual([]);
  });

  it('relates only verbs and adjectives, of one class', () => {
    const mismatched = db
      .prepare(
        `SELECT w.word, w.conjugation AS a, x.word AS other, x.conjugation AS b FROM word_relations r
           JOIN words w ON w.id = r.word_id JOIN words x ON x.id = r.related_id
          WHERE x.conjugation IS NULL OR w.conjugation IS NULL
             OR (substr(w.conjugation, 1, 3) = 'adj') <> (substr(x.conjugation, 1, 3) = 'adj')`,
      )
      .all();
    expect(mismatched.slice(0, 10)).toEqual([]);
  });

  it('leaves out the noise of loose matches', () => {
    expect(related('新しい', 'synonym')).not.toContain('初'); // a noun
    expect(related('新しい', 'synonym')).not.toContain('初心'); // しょしん, not WordNet's うぶ
    expect(related('古い', 'antonym')).not.toContain('初');
    expect(related('大きい', 'antonym')).not.toContain('小型'); // a noun
  });

  it('lists the most used opposite first', () => {
    const first = (word) =>
      db
        .prepare(
          `SELECT x.word FROM word_relations r
             JOIN words w ON w.id = r.word_id JOIN words x ON x.id = r.related_id
            WHERE w.word = ? AND w.common = 1 AND r.kind = 'antonym' ORDER BY r.meaning, r.position LIMIT 1`,
        )
        .get(word)?.word;
    expect(first('古い')).toBe('新しい');
    expect(first('安い')).toBe('高い');
  });
});

describeIfBuilt('conjugation classes in dict.db', () => {
  let db;
  beforeAll(() => {
    const { DatabaseSync } = require('node:sqlite');
    db = new DatabaseSync(DICT, { readOnly: true, timeout: 10000 });
  });
  afterAll(() => db.close());

  const classes = (word) =>
    db
      .prepare('SELECT reading, conjugation FROM words WHERE word = ? AND common = 1')
      .all(word)
      .map((r) => `${r.reading}:${r.conjugation}`);

  it('gives a prefix no な-adjective class', () => {
    expect(classes('大')).toContain('だい:null'); // never shown as 大な
  });

  it('keeps the な-adjectives', () => {
    for (const word of ['大切', '静か', '好き', '嫌い', '元気', '有名', '便利', '綺麗', '上手', '大丈夫', '豊か', '同様']) {
      expect(classes(word).some((c) => c.endsWith(':adj-na'))).toBe(true);
    }
  });

  it('takes no な-adjective class from a later sense', () => {
    expect(classes('神')).toContain('かみ:null');
    expect(classes('茶')).toContain('ちゃ:null');
  });
});
