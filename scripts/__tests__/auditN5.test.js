/**
 * scripts/auditN5.js on an invented database (every check, determinism, read-only, exit code), and on the built
 * assets/dict.db for the known cases of docs/reels-n5-plan.md. The second part is skipped when dict.db isn't built.
 *
 * @jest-environment node
 */
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { audit, parseReviewed, parseReviewedWords } = require('../auditN5/audit');

const SCRIPT = path.resolve(__dirname, '../auditN5.js');
const DICT = path.resolve(__dirname, '../../assets/dict.db');
const REVIEWED = require('../auditN5/reviewed.json');
const REVIEWED_WORDS = require('../auditN5/reviewedWords.json');
const open = (file) => {
  const { DatabaseSync } = require('node:sqlite');
  return new DatabaseSync(file, { readOnly: true, timeout: 10000 });
};

/** [id, word, reading, glosses, { n5, usage, common, misc, conj, forms }] — invented rows. */
const WORDS = [
  // Homograph by usage.
  [1000, 'かま', 'かま', ['sickle'], { n5: true, usage: 2 }],
  [2000, '釜', 'かま', ['kettle'], { usage: 100 }],
  // Kana-only, unrelated to a slightly more used entry.
  [3099, 'ぽん', 'ぽん', ['thank you'], { n5: true, usage: 0 }],
  [4000, '本', 'ぽん', ['book'], { usage: 3 }],
  // Kana-only, but the more used entry shares a gloss word: not flagged.
  [5099, 'とと', 'とと', ['small fish'], { n5: true, usage: 1 }],
  [6000, '魚', 'とと', ['fish'], { usage: 3 }],
  // Register and no example.
  [7000, '古語', 'こご', ['old word'], { n5: true, misc: ['arch'], common: false }],
  // Kanji surfaces: a spelling of the same entry, and one of another entry.
  [8000, '早い', 'はやい', ['early'], { n5: true, usage: 50, forms: ['早い'] }],
  [8001, '速い', 'はやい', ['fast'], { forms: ['速い'] }],
  [9000, '差す', 'さす', ['to shine'], { n5: true, usage: 50, conj: 'v5s' }],
  [9100, '刺す', 'さす', ['to sting'], { usage: 20, conj: 'v5s' }],
  // Kana surfaces.
  [1100, 'かぎ', 'かぎ', ['hook'], { n5: true, usage: 50 }],
  [1200, '鍵', 'かぎ', ['key'], { usage: 40 }],
  [1300, 'きる', 'きる', ['to wear (clothes)'], { n5: true, usage: 50, conj: 'v1' }],
  [1400, '切る', 'きる', ['to cut'], { usage: 40, conj: 'v5r' }],
];
const SENTENCES = [
  [1, 'かまを使う。', 'I use a sickle.'],
  [2, 'ぽんと言う。', 'Say thanks.'],
  [3, 'ととだ。', 'It is a small fish.'],
  [4, '速く走る。', 'Run fast.'],
  [5, '蜂が刺す。', 'Bees sting.'],
  [6, '家のかぎだ。', 'It is the house key.'],
  [7, 'かぎに掛ける。', 'Hang it on the hook.'],
  [8, 'きった。', 'I cut it.'],
  [9, '早く。', 'Early.'],
];
const LINKS = [
  [1, 1000, 'かま'],
  [2, 3099, 'ぽん'],
  [3, 5099, 'とと'],
  [4, 8000, '速く'],
  [5, 9000, '刺す'],
  [6, 1100, 'かぎ'],
  [7, 1100, 'かぎ'],
  [8, 1300, 'きった'],
  [9, 8000, '遅く'],
];

function makeDb(file, words = WORDS, sentences = SENTENCES, links = LINKS) {
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(file);
  db.exec(`CREATE TABLE words (id INTEGER PRIMARY KEY, word TEXT, reading TEXT, senses TEXT, usage INTEGER, common INTEGER, conjugation TEXT, vocab_jlpt INTEGER);
    CREATE TABLE word_forms (form TEXT, word_id INTEGER);
    CREATE TABLE sentences (id INTEGER PRIMARY KEY, japanese TEXT, english TEXT);
    CREATE TABLE sentence_words (sentence_id INTEGER, word_id INTEGER, surface TEXT, PRIMARY KEY (word_id, sentence_id));`);
  const word = db.prepare('INSERT INTO words VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  const form = db.prepare('INSERT INTO word_forms VALUES (?, ?)');
  for (const [id, w, reading, glosses, o] of words) {
    const senses = JSON.stringify([{ pos: ['n'], glosses, misc: o.misc ?? [] }]);
    word.run(id, w, reading, senses, o.usage ?? 0, o.common === false ? 0 : 1, o.conj ?? null, o.n5 ? 5 : null);
    for (const f of o.forms ?? [w]) form.run(f, id);
  }
  for (const row of sentences) db.prepare('INSERT INTO sentences VALUES (?, ?, ?)').run(...row);
  for (const row of links) db.prepare('INSERT INTO sentence_words VALUES (?, ?, ?)').run(...row);
  db.close();
}

const pick = (result, reason) => result.findings.filter((f) => f.reason === reason);
const wrong = { sentenceId: 6, wordId: 1100, surface: 'かぎ', verdict: 'wrong', reason: 'a key', alternativeId: 1200 };
const fine = { wordId: 7000, check: 'n5-register', verdict: 'fine', reason: 'taught as it is' };

describe('auditN5 on an invented database', () => {
  let dir;
  let file;
  let db;
  let result;
  const cli = (args) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });
  const list = (name, records) => {
    const target = path.join(dir, name);
    fs.writeFileSync(target, JSON.stringify(records));
    return target;
  };

  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'audit-n5-'));
    file = path.join(dir, 'dict.db');
    makeDb(file);
    db = open(file);
    result = audit(db);
  });
  afterAll(() => {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('counts N5 words, shared readings, links and sentences', () => {
    expect(result.totals).toEqual({ n5Words: 8, n5SharedReading: 6, sentenceLinks: 9, sentences: 9 });
  });

  it('finds homographs by usage, or by unrelated glosses for a kana-only word', () => {
    expect(pick(result, 'n5-homograph').map((f) => [f.wordId, f.alternatives.map((a) => a.id)])).toEqual([
      [1000, [2000]],
      [3099, [4000]],
    ]);
  });

  it('finds an odd register and a word with no example', () => {
    expect(pick(result, 'n5-register').map((f) => [f.wordId, f.evidence])).toEqual([[7000, 'first sense marked arch; not a common word']]);
    expect(pick(result, 'n5-no-example').map((f) => f.wordId)).toEqual([7000]);
  });

  it('finds a surface missing from its sentence', () => {
    expect(pick(result, 'link-surface-missing').map((f) => f.sentenceId)).toEqual([9]);
  });

  it('finds a foreign kanji and says whether the entry has it', () => {
    const found = pick(result, 'link-kanji-foreign');
    expect(found.map((f) => f.sentenceId)).toEqual([4, 9, 5]);
    expect(found[0].evidence).toContain('another spelling of the same entry has it');
    expect(found[2].evidence).toContain('no spelling of the same entry has it');
    expect(found[2].alternatives.map((a) => a.id)).toEqual([9100]);
  });

  it('finds a kana link whose English points at another entry', () => {
    // Not sentence 7 (the English says hook), not 8 (切る conjugates differently from the linked きる).
    expect(pick(result, 'link-sense').map((f) => [f.sentenceId, f.alternatives.map((a) => a.id)])).toEqual([[6, [1200]]]);
  });

  it('applies the reviewed list, also to a word that left N5, and drops a repaired pair', () => {
    const reviewed = [
      wrong,
      { sentenceId: 4, wordId: 8000, surface: '速く', verdict: 'variant', reason: 'same entry', alternativeId: null },
      { sentenceId: 99, wordId: 1100, surface: 'かぎ', verdict: 'wrong', reason: 'gone', alternativeId: 1200 },
    ];
    const reviewedResult = audit(db, reviewed);
    expect(reviewedResult.confirmedWrong).toBe(1);
    expect(pick(reviewedResult, 'link-sense').map((f) => f.status)).toEqual(['wrong']);
    expect(pick(reviewedResult, 'link-kanji-foreign')[0].status).toBe('fine');
    const notN5 = audit(db, [{ ...wrong, wordId: 1400, sentenceId: 8 }, { ...wrong, wordId: 9100 }]);
    expect(notN5.confirmedWrong).toBe(0);
    const left = path.join(dir, 'left.db');
    makeDb(left);
    const { DatabaseSync } = require('node:sqlite');
    const writable = new DatabaseSync(left);
    writable.exec('UPDATE words SET vocab_jlpt = NULL WHERE id = 1100');
    expect(audit(writable, [wrong]).confirmedWrong).toBe(1);
    writable.close();
  });

  it('rejects a bad reviewed record', () => {
    expect(() => parseReviewed([{ sentenceId: 1, wordId: 2, verdict: 'maybe' }])).toThrow('bad record');
  });

  it('settles a word-level finding for its own word and check only', () => {
    const settled = (records) => audit(db, [], records).findings.filter((f) => f.status !== 'open').map((f) => [f.reason, f.wordId, f.status]);
    // 7000 also has no example, which the verdict on its register leaves open.
    expect(settled([fine])).toEqual([['n5-register', 7000, 'fine']]);
    expect(settled([{ ...fine, wordId: 1000, check: 'n5-homograph' }])).toEqual([['n5-homograph', 1000, 'fine']]);
    expect(settled([{ ...fine, check: 'n5-no-example' }])).toEqual([['n5-no-example', 7000, 'fine']]);
    expect(audit(db, [], [fine]).summary.find((s) => s.check === 'n5-register')).toMatchObject({ total: 1, open: 0, fine: 1 });
    // 1100 has sentence findings only.
    expect(settled([{ ...fine, wordId: 1100, check: 'n5-homograph' }])).toEqual([]);
  });

  it('rejects a bad reviewed word record', () => {
    expect(() => parseReviewedWords({})).toThrow('not an array');
    const bad = [
      null,
      { ...fine, wordId: '7000' },
      { ...fine, wordId: 7000.5 },
      { ...fine, check: 'link-sense' },
      { ...fine, check: 'n5-other' },
      { ...fine, verdict: 'wrong' },
      { ...fine, reason: ' ' },
      { ...fine, reason: undefined },
    ];
    for (const record of bad) expect(() => parseReviewedWords([record])).toThrow('bad record');
    expect(() => parseReviewedWords([fine, { ...fine, reason: 'again' }])).toThrow('twice');
    const both = [fine, { ...fine, check: 'n5-no-example' }];
    expect(parseReviewedWords(both)).toBe(both);
    expect(() => audit(db, [], [{ ...fine, verdict: 'wrong' }])).toThrow('bad record');
  });

  it('takes the reviewed words from --reviewed-words', () => {
    const json = path.join(dir, 'words.json');
    const run = cli([file, '--reviewed-words', list('fine.json', [fine]), '--json', json]);
    expect(run.status).toBe(0);
    const { findings } = JSON.parse(fs.readFileSync(json, 'utf8'));
    expect(findings.filter((f) => f.status === 'fine').map((f) => [f.reason, f.wordId])).toEqual([['n5-register', 7000]]);
    const bad = cli([file, '--reviewed-words', list('bad.json', [{ ...fine, reason: '' }])]);
    expect(bad.status).toBe(2);
    expect(bad.stderr).toContain('bad record');
    expect(cli([file, '--reviewed-words']).status).toBe(2);
  });

  it('writes byte-identical output, leaves the database alone and exits by the confirmed pairs', () => {
    const before = fs.readFileSync(file);
    const clean = list('none.json', []);
    const bad = list('wrong.json', [wrong]);
    const first = cli([file, '--reviewed', bad, '--full', '--json', path.join(dir, 'a.json')]);
    const second = cli([file, '--reviewed', bad, '--full', '--json', path.join(dir, 'b.json')]);
    expect(first.status).toBe(1);
    expect(second.stdout).toBe(first.stdout);
    expect(fs.readFileSync(path.join(dir, 'b.json'), 'utf8')).toBe(fs.readFileSync(path.join(dir, 'a.json'), 'utf8'));
    expect(cli([file, '--reviewed', clean]).status).toBe(0);
    expect(fs.readFileSync(file).equals(before)).toBe(true);
    // Read-only: a missing database is an error, not a new empty file.
    const missing = path.join(dir, 'missing.db');
    expect(cli([missing]).status).toBe(2);
    expect(fs.existsSync(missing)).toBe(false);
  });
});

describe('auditN5 link-inside-word', () => {
  const words = [
    [100, 'きる', 'きる', ['to cut'], { n5: true, usage: 50 }],
    [200, '綺麗', 'きれい', ['pretty'], { usage: 90 }],
    [300, 'きれめ', 'きれめ', ['gap'], { usage: 19 }],
    [400, 'きれつ', 'きれつ', ['crack'], { usage: 90, common: false }],
    [500, '木', 'き', ['tree'], { n5: true, usage: 50 }],
    // Another spelling of one entry never counts against it.
    [101, 'きれる', 'きれる', ['to cut'], { usage: 90 }],
  ];
  const sentences = [
    [1, 'お風呂はきれいですか。', 'x'],
    [2, 'きれ、きれいに。', 'x'],
    [3, 'きれめ。きれつ。', 'x'],
    [4, 'き、れい。きれい。', 'x'],
    [5, '紙をきれる。', 'x'],
    [6, '大きれいだ。', 'x'],
  ];
  const links = [
    [1, 100, 'きれ'], // only inside きれい
    [2, 100, 'きれ'], // also on its own
    [3, 100, 'きれ'], // the longer words are rare or not common
    [4, 500, 'き'], // one letter
    [5, 100, 'きれ'], // inside another spelling of the linked entry
    [6, 100, 'れい'], // covered by a word that starts before it
  ];
  let dir;
  let db;
  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'audit-inside-'));
    makeDb(path.join(dir, 'dict.db'), words, sentences, links);
    db = open(path.join(dir, 'dict.db'));
  });
  afterAll(() => {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('finds a kana surface that only stands inside a longer common word, and applies the reviewed list', () => {
    const found = pick(audit(db), 'link-inside-word');
    expect(found.map((f) => [f.sentenceId, f.status, f.alternatives.map((a) => a.id)])).toEqual([
      [1, 'open', [200]],
      [6, 'open', [200]],
    ]);
    const reviewed = [{ sentenceId: 1, wordId: 100, surface: 'きれ', verdict: 'wrong', alternativeId: 200 }];
    expect(pick(audit(db, reviewed), 'link-inside-word').map((f) => f.status)).toEqual(['wrong', 'open']);
  });
});

describe('auditN5 link-read-otherwise', () => {
  const words = [
    [100, '南', 'みなみ', ['south'], { n5: true }],
    [200, '南下', 'なんか', ['going south'], {}],
    [300, '南口', 'みなみぐち', ['south exit'], {}],
    [400, '花', 'はな', ['flower'], { n5: true }],
    [500, '生花', 'いけばな', ['flower arranging'], {}],
    [600, '八', 'はち', ['eight'], { n5: true }],
    [700, '八歳', 'はっさい', ['eight years old'], {}],
    [800, '後', 'あと', ['after'], { n5: true }],
    [900, '後に', 'のちに', ['later'], {}],
    [1000, '下りる', 'おりる', ['to go down'], { n5: true }],
    [1100, '下り坂', 'くだりざか', ['downhill'], {}],
    [1200, '話す', 'はなす', ['to speak'], { n5: true }],
    [1300, '立ち話', 'たちばなし', ['chat while standing'], {}],
    // Another spelling of the linked entry never counts against it.
    [101, '南風', 'はえ', ['south wind'], {}],
  ];
  const sentences = [
    [1, '船は南下した。', 'x'],
    [2, '南口で会う。', 'x'],
    [3, '生花を習う。', 'x'],
    [4, '八歳です。', 'x'],
    [5, '食事の後に寝る。', 'x'],
    [6, '南下して南へ。', 'x'],
    [7, '下り坂だ。', 'x'],
    [8, '立ち話をした。', 'x'],
    [9, '南風が吹く。', 'x'],
  ];
  const links = [
    [1, 100, '南'], // 南下 is read without みなみ
    [2, 100, '南'], // the reading is inside 南口's
    [3, 400, '花'], // voiced: ばな
    [4, 600, '八'], // はち as はっ
    [5, 800, '後'], // only the surface and a particle
    [6, 100, '南'], // one occurrence is free
    [7, 1000, '下り'], // inflected: お is not in くだりざか
    [8, 1200, '話し'], // inflected: はな, voiced, is in たちばなし
    [9, 100, '南'], // another spelling of the linked entry
  ];
  let dir;
  let db;
  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'audit-read-'));
    makeDb(path.join(dir, 'dict.db'), words, sentences, links);
    db = open(path.join(dir, 'dict.db'));
  });
  afterAll(() => {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('finds a written surface that only stands inside a longer word read without it', () => {
    const found = pick(audit(db), 'link-read-otherwise');
    expect(found.map((f) => [f.sentenceId, f.status, f.alternatives.map((a) => a.id), f.evidence])).toEqual([
      [1, 'open', [200], 'the surface only stands inside 南下 (なんか)'],
      [7, 'open', [1100], 'the surface only stands inside 下り坂 (くだりざか)'],
    ]);
  });

  it('settles it by the reviewed list', () => {
    const reviewed = [
      { sentenceId: 1, wordId: 100, surface: '南', verdict: 'wrong', alternativeId: 200 },
      { sentenceId: 7, wordId: 1000, surface: '下り', verdict: 'variant', alternativeId: null },
    ];
    expect(pick(audit(db, reviewed), 'link-read-otherwise').map((f) => [f.sentenceId, f.status])).toEqual([
      [1, 'wrong'],
      [7, 'fine'],
    ]);
  });
});

/** The build the baseline counts of the plan were taken on; a rebuilt dictionary moves them. */
const BASELINE_BUILD = '2026-12-08T19:53:43.454Z';
const describeIfBuilt = fs.existsSync(DICT) ? describe : describe.skip;

describeIfBuilt('auditN5 on dict.db', () => {
  let result;
  let isN5;
  let isLinked;
  let hasLink;
  let baseline;
  beforeAll(() => {
    const db = open(DICT);
    result = audit(db, REVIEWED);
    const n5 = db.prepare('SELECT 1 FROM words WHERE id = ? AND vocab_jlpt = 5');
    const link = db.prepare('SELECT 1 FROM sentence_words WHERE sentence_id = ? AND word_id = ?');
    const n5Ids = new Set([163296099, 213826099, 254618099, 220896099, 160950099, 127059001].filter((id) => n5.get(id)));
    const pairs = new Set(REVIEWED.filter((r) => link.get(r.sentenceId, r.wordId)).map((r) => r.sentenceId));
    isN5 = (id) => n5Ids.has(id);
    isLinked = (sentenceId) => pairs.has(sentenceId);
    const held = new Set([[10199585, 145987000], [8555901, 126454000]].filter((pair) => link.get(...pair)).map(([sentenceId]) => sentenceId));
    hasLink = (sentenceId) => held.has(sentenceId);
    baseline = db.prepare("SELECT value FROM meta WHERE key = 'built_at'").get().value === BASELINE_BUILD;
    db.close();
  }, 30000);

  // Each case is expected for as long as the database still has it, so a repaired one does not fail the test.
  it('reports the known homographs and words with no example', () => {
    const homographs = new Set(pick(result, 'n5-homograph').map((f) => f.wordId));
    for (const id of [163296099, 213826099, 254618099, 220896099, 160950099]) expect([id, homographs.has(id)]).toEqual([id, isN5(id)]);
    const bare = new Set(pick(result, 'n5-no-example').map((f) => f.wordId));
    if (baseline) expect([...bare]).toEqual([127059001, 254618099]);
    expect(pick(result, 'link-surface-missing')).toEqual([]);
  });

  it('reports the confirmed pairs, and none of the controls by sense', () => {
    const reported = new Set(pick(result, 'reviewed-wrong').map((f) => f.sentenceId));
    for (const id of [10901877, 124379, 82637, 100180, 10917230]) expect([id, reported.has(id)]).toEqual([id, isLinked(id)]);
    expect(result.confirmedWrong).toBe(pick(result, 'reviewed-wrong').length);
    const sense = new Set(pick(result, 'link-sense').map((f) => f.sentenceId));
    for (const id of [103990, 75317, 96690]) expect(sense.has(id)).toBe(false);
  });

  it('finds the kana pairs by sense and the written ones by their kanji', () => {
    const sense = new Set(pick(result, 'link-sense').map((f) => f.sentenceId));
    const kanji = new Set(pick(result, 'link-kanji-foreign').map((f) => f.sentenceId));
    if (isN5(163296099)) expect(sense.has(10901877)).toBe(isLinked(10901877));
    if (isN5(213826099)) expect(sense.has(124379)).toBe(isLinked(124379));
    // 刺される and 掛けた are written in kanji, which the sense check leaves to the kanji check.
    if (baseline) expect([kanji.has(82637), kanji.has(100180)]).toEqual([true, true]);
  });

  it('finds the parts of a longer word', () => {
    const inside = new Set(pick(result, 'link-inside-word').map((f) => f.sentenceId));
    if (baseline) expect([inside.has(1315771), inside.has(2196408)]).toEqual([true, true]);
  });

  it('finds a written surface read otherwise by the longer word', () => {
    // Controls: 十 in 三十分, read with じゅう, and 今日 in 今日は, only a particle longer.
    const controls = [167013, 9034225];
    const otherwise = new Set(pick(result, 'link-read-otherwise').map((f) => f.sentenceId));
    for (const id of [10199585, 8555901]) expect([id, otherwise.has(id)]).toEqual([id, hasLink(id)]);
    for (const id of controls) expect([id, otherwise.has(id)]).toEqual([id, false]);
  });

  // A verdict whose finding is gone (the word left N5, or the dictionary was repaired) has to be removed.
  it('has a finding for every reviewed word', () => {
    const found = new Set(result.findings.filter((f) => f.sentenceId === undefined).map((f) => `${f.wordId} ${f.reason}`));
    expect(parseReviewedWords(REVIEWED_WORDS).map((r) => `${r.wordId} ${r.check}`).filter((key) => !found.has(key))).toEqual([]);
  });

  it('has the baseline counts', () => {
    if (!baseline) return;
    expect(result.totals).toEqual({ n5Words: 669, n5SharedReading: 289, sentenceLinks: 7765, sentences: 6040 });
    const kanji = pick(result, 'link-kanji-foreign');
    expect(kanji).toHaveLength(17);
    expect(kanji.filter((f) => f.evidence.includes('another spelling of the same entry'))).toHaveLength(14);
  });
});
