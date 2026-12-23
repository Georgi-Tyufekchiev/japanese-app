/**
 * The three link corrections (etl/linkReview.js) over every sentence link of the bundled dict.db, each token taken as
 * `open` (the database does not say what the index named). Read-only; skipped when dict.db isn't built. Prints every
 * link `settleNaru` and `settleByEnglish` change, to be read by a person; D3_OUT=<file> also writes that list.
 *
 * @jest-environment node
 */
const fs = require('node:fs');
const path = require('node:path');

const { SETTLED, correctLinks, reviewedLinks, settleByEnglish, settleNaru } = require('../linkReview');

const REVIEWED = require('../../auditN5/reviewed.json');
const DICT = path.resolve(__dirname, '../../../assets/dict.db');
const describeIfBuilt = fs.existsSync(DICT) ? describe : describe.skip;

describeIfBuilt('the link corrections on every link of dict.db', () => {
  let words;
  let lines;
  let made;
  beforeAll(() => {
    const { DatabaseSync } = require('node:sqlite');
    const db = new DatabaseSync(DICT, { readOnly: true, timeout: 10000 });
    const forms = new Map();
    for (const { form, word_id: id } of db.prepare('SELECT form, word_id FROM word_forms').all()) {
      if (!forms.has(id)) forms.set(id, []);
      forms.get(id).push(form);
    }
    words = db
      .prepare('SELECT id, word, reading, senses, common, conjugation, rank, usage FROM words ORDER BY id')
      .all()
      .map((w) => ({ ...w, entSeq: Math.floor(w.id / 100), common: w.common === 1, senses: JSON.parse(w.senses), forms: forms.get(w.id) ?? [] }));
    const byId = new Map(words.map((w) => [w.id, w]));
    const bySentence = new Map();
    const sql = 'SELECT s.id, s.japanese, s.english, l.word_id, l.surface FROM sentence_words l JOIN sentences s ON s.id = l.sentence_id ORDER BY s.id, l.word_id';
    for (const row of db.prepare(sql).all()) {
      if (!bySentence.has(row.id)) bySentence.set(row.id, { id: row.id, japanese: row.japanese, english: row.english, tokens: [] });
      const word = byId.get(row.word_id);
      bySentence.get(row.id).tokens.push({ word, surface: row.surface, open: true, headword: word.word });
    }
    db.close();
    lines = [...bySentence.values()];
    made = correctLinks(lines, { words, reviewed: reviewedLinks(REVIEWED) }).lines;
  }, 120000);

  const linked = (list) => new Set(list.flatMap((l) => l.tokens.map((t) => `${l.id}:${t.word.id}`)));

  it('repairs the complete rice word without dropping a separate half hour', () => {
    const half = words.find((w) => w.word === '半' && w.reading === 'はん');
    const tokens = (surface) => [{ word: half, surface }];
    const input = [
      { id: 10917230, japanese: '私はパンもごはんも好きです。', tokens: tokens('はん') },
      { id: 413427, japanese: '８時半です。', tokens: tokens('半') },
      { id: -1, japanese: 'ろくじはんです。', tokens: tokens('はん') },
    ];
    const [rice, clock, kana] = correctLinks(input, { words, reviewed: reviewedLinks(REVIEWED) }).lines;
    expect(rice.tokens).toMatchObject([{ word: { word: 'ご飯', reading: 'ごはん' }, surface: 'ごはん' }]);
    expect(clock.tokens).toEqual(tokens('半'));
    expect(kana.tokens).toEqual(tokens('はん'));
  });

  it('gives 零時半 to 零時, the whole word, and a plain 私 to わたし', () => {
    const at = (id) => words.find((w) => w.id === id);
    const input = [
      { id: 1241107, japanese: '時計が零時半を打った。', tokens: [{ word: at(283996202), surface: '零' }] },
      { id: 159334, japanese: '私は泳げません。', tokens: [{ word: at(284239000), surface: '私' }] },
    ];
    const [clock, swim] = correctLinks(input, { words, reviewed: reviewedLinks(REVIEWED) }).lines;
    expect(clock.tokens).toMatchObject([{ word: { word: '零時', reading: 'れいじ' }, surface: '零時' }]);
    expect(swim.tokens).toMatchObject([{ word: { word: '私', reading: 'わたし' }, surface: '私' }]);
  });

  it.each([
    [10596523, '男の子も女の子も、かわいいと思う。', 134493000, '女', '女の子', 'おんなのこ', '女の子'],
    [112736, '彼はその時十歳の少年だった。', 157984000, '十', '十歳', 'じゅっさい', '十歳'],
    [9826845, '私は生徒じゃなくて、教師です。', 137845000, '生', '生徒', 'せいと', '生徒'],
    [10141109, '実はハンバーガー、苦手なんだ。', 132081000, '実', '実は', 'じつは', '実は'],
    [184391, '学校は四月十日から始まります。', 157984000, '十', '十日', 'とおか', '十日'],
    [10192046, 'その紅の花は一月に咲きます。', 116213000, '一月', '一月', 'いちがつ', '一月'],
    [8555901, 'フランス語の辞書って持ってる？', 126454000, '辞', '辞書', 'じしょ', '辞書'],
  ])('moves %i 「%s」 to the word that stands there', (id, japanese, wordId, from, word, reading, surface) => {
    const input = [{ id, japanese, tokens: [{ word: words.find((w) => w.id === wordId), surface: from }] }];
    const [line] = correctLinks(input, { words, reviewed: reviewedLinks(REVIEWED) }).lines;
    expect(line.tokens).toMatchObject([{ word: { word, reading }, surface }]);
  });

  it('leaves no pair reviewed as wrong and changes no variant', () => {
    const before = linked(lines);
    const after = linked(made);
    expect(REVIEWED.filter((r) => r.verdict === 'wrong' && after.has(`${r.sentenceId}:${r.wordId}`))).toEqual([]);
    const variants = REVIEWED.filter((r) => r.verdict !== 'wrong' && before.has(`${r.sentenceId}:${r.wordId}`));
    expect(variants.length).toBeGreaterThan(0);
    expect(variants.filter((r) => !after.has(`${r.sentenceId}:${r.wordId}`))).toEqual([]);
  });

  it('keeps every sentence', () => {
    expect(made.map((l) => [l.id, l.japanese])).toEqual(lines.map((l) => [l.id, l.japanese]));
  });

  const byId = () => new Map(words.map((w) => [w.id, w]));

  it('lists only words the dictionary has under that spelling', () => {
    const found = byId();
    for (const [spelling, list] of Object.entries(SETTLED)) {
      expect([spelling, list.length]).toEqual([spelling, 2]);
      for (const id of list) {
        const w = found.get(id);
        expect([spelling, id, !!w && [w.word, w.reading, ...w.forms].includes(spelling)]).toEqual([spelling, id, true]);
      }
    }
  });

  // Invented sentences; [spelling, the word it starts on, the word the English says].
  it.each([
    ['辛い', 136586000, 136585000, '辛いスープだ。', 'This soup is spicy.'],
    ['辛い', 136585000, 136586000, '辛い別れだった。', 'It was a heart-breaking goodbye.'],
    ['床', 134937000, 134938000, '床に座った。', 'I sat on the floor.'],
    ['空', 124528000, 124529000, '青い空だ。', 'The sky is blue.'],
    ['額', 120750000, 120751000, '彼の額に触れた。', 'I touched his forehead.'],
    ['かぎ', 163296099, 126049000, '家のかぎを忘れた。', 'I forgot my house key.'],
    ['なる', 213826099, 137561000, '先生、なるのは私だ。', 'I will become one.'],
    ['くま', 213181099, 124685000, 'くまを見た。', 'I saw a bear.'],
    ['一行', 283377400, 157602000, '一行あけて書く。', 'Skip a line.'],
    ['レバー', 114572099, 285513899, 'レバーを引いて。', 'Pull the lever.'],
    ['ダイヤ', 107686099, 285566099, 'ダイヤが乱れた。', 'The timetable is disrupted.'],
    ['コート', 104900099, 284217499, 'コートで遊んだ。', 'We played on the tennis court.'],
    ['フォーク', 111011099, 284817199, 'フォークを歌う。', 'I sing folk songs.'],
    ['シリアル', 106296099, 286096099, 'シリアルを食べた。', 'I ate cereal.'],
    ['シート', 105945099, 285134899, 'シートで覆った。', 'I covered it with a sheet.'],
    ['カラー', 103850099, 285315199, 'カラーが汚れた。', 'My collar got dirty.'],
    ['ライター', 113788099, 284412199, 'ライターになりたい。', 'I want to be a writer.'],
  ])('%s: %i to %i', (spelling, from, to, japanese, english) => {
    const found = byId();
    const token = { word: found.get(from), surface: spelling, open: true, headword: spelling };
    expect(settleByEnglish({ id: 1, japanese, english, tokens: [token] }, found).tokens[0].word.id).toBe(to);
  });

  // Tatoeba sentences as the index links them; the dictionary may have them linked right already, or not store them.
  it.each([
    [122806, '日本では十八歳になると車を運転できます。', 137561000],
    [147634, '春になると畑をほりかえして種をまきます。', 137561000],
    [235568, '２１世紀がどのようになるか想像できますか。', 137561000],
    [75201, 'いかにも敬虔なるクリスチャンが送る、礼節重き言葉です。', 213826099],
    [75317, '完璧な平和を。 永遠なる平和を祈ろう。', 213826099],
    [148640, '手は我々の内なる感情を明らかに映し出す。', 213826099],
    [202981, 'ちまたではインターネットなるものがはやっています。', 213826099],
  ])('makes なる after に the verb, and leaves the literary one: %i', (id, japanese, wordId) => {
    const found = byId();
    const token = { word: found.get(213826099), surface: 'なる', open: true, headword: 'なる' };
    expect(settleNaru({ id, japanese, english: '', tokens: [token] }, found).tokens.map((t) => t.word.id)).toEqual([wordId]);
  });

  it('leaves no なる after に or く under the literary one anywhere, and keeps the literary ones', () => {
    const linkedTo = (id) => made.filter((l) => l.tokens.some((t) => t.word.id === id));
    expect(linkedTo(213826099).filter((l) => /[にく]なる/.test(l.japanese)).map((l) => l.id)).toEqual([]);
    expect(linkedTo(213826099).map((l) => l.id)).toEqual(expect.arrayContaining([75201, 75317, 148640, 202981]));
    expect(linkedTo(137561000).length).toBeGreaterThan(0);
  });

  it('prints what was settled', () => {
    const found = byId();
    const gloss = (w) => `${w.id} ${w.word}【${w.reading}】 ${w.senses[0]?.glosses.join('; ') ?? ''}`;
    const changes = lines.flatMap((l) =>
      settleByEnglish(settleNaru(l, found), found)
        .tokens.filter((t) => t.from)
        .map((t) => [l.id, t.surface, gloss(t.from), gloss(t.word), l.japanese, l.english].join('\t')),
    );
    process.stdout.write(`${changes.length} links settled by the なる rule and the English\n${changes.join('\n')}\n`);
    if (process.env.D3_OUT) fs.writeFileSync(process.env.D3_OUT, `${changes.join('\n')}\n`);
  }, 120000);
});
