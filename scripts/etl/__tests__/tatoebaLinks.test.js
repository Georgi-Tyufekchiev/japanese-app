/**
 * The Tatoeba links (scripts/etl/tatoebaLinks.js, docs/tatoeba.md 8.2): choosing the lines, the link records and
 * their validation against the current texts and word ids.
 *
 * @jest-environment node
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
  describeLinkStats,
  indexLineIds,
  lineHash,
  LINK_RULES,
  linkRecord,
  linksFile,
  loadLinks,
  selectLinkLines,
  validateLinks,
} = require('../tatoebaLinks');

const CORPUS = [
  'A: 彼は学生です。\the is a student.#ID=100_2001',
  'B: 彼 は 学生 です',
  'A: 雨が降る。\tIt rains.#ID=101_2002',
  'B: 雨 が 降る',
  'A: 行ごとに B が無い。\tNo B line.#ID=102_2003',
  'A: 猫がいる。\tA cat.#ID=103_2004',
  'B: 猫 が 居る',
  '',
].join('\r\n');

const word = (id, text) => ({ kind: 'word', text, start: 0, match: { word: { id } } });

describe('indexLineIds', () => {
  it('takes the y of #ID=x_y, only for lines with a B line, and reads CRLF', () => {
    expect([...indexLineIds(CORPUS)].sort()).toEqual([2001, 2002, 2004]);
  });
});

describe('selectLinkLines', () => {
  const sentences = [
    { id: 2001, text: '彼は学生です。' },
    { id: 3003, text: 'ちょっと待って。' },
    { id: 3001, text: '雨だ。' },
    { id: 3002, text: '英語なし。' },
    { id: 3004, text: '消えた翻訳。' },
  ];
  const links = [
    { jpn: 2001, eng: 11 },
    { jpn: 3003, eng: 12 },
    { jpn: 3001, eng: 13 },
    { jpn: 3004, eng: 99 },
  ];

  it('keeps lines with an existing English line and no index line, by id', () => {
    const picked = selectLinkLines({ sentences, links, englishIds: new Set([11, 12, 13]), indexIds: new Set([2001]) });
    expect(picked).toEqual([
      { id: 3001, text: '雨だ。' },
      { id: 3003, text: 'ちょっと待って。' },
    ]);
  });
});

describe('lineHash', () => {
  it('is stable, short, and changes with the text', () => {
    expect(lineHash('雨だ。')).toBe(lineHash('雨だ。'));
    expect(lineHash('雨だ。')).toMatch(/^[0-9a-f]{16}$/);
    expect(lineHash('雨だ。')).not.toBe(lineHash('雨だ！'));
  });
});

describe('linkRecord', () => {
  it('keeps word pieces with their surfaces and counts the unknown ones', () => {
    const pieces = [word(1001, '雨'), { kind: 'grammar', text: 'が', start: 1 }, { kind: 'unknown', text: 'xyz', start: 2 }, word(1002, '降る'), { kind: 'punctuation', text: '。', start: 6 }];
    expect(JSON.parse(linkRecord(7, '雨がxyz降る。', pieces))).toEqual({
      id: 7,
      v: LINK_RULES,
      hash: lineHash('雨がxyz降る。'),
      words: [
        [1001, '雨'],
        [1002, '降る'],
      ],
      unknown: 1,
    });
  });
});

describe('validateLinks', () => {
  const texts = new Map([
    [1, '雨だ。'],
    [2, '猫がいる。'],
    [3, '変わった行。'],
    [4, '単語が消えた。'],
  ]);
  const wordIds = new Set([10, 11, 12]);
  const record = (id, text, words, unknown = 0) => JSON.stringify({ id, v: LINK_RULES, hash: lineHash(text), words, unknown });

  it('keeps the valid links and counts every kind of skip', () => {
    const content = [
      record(1, '雨だ。', [[10, '雨']]),
      record(2, '猫がいる。', [[11, '猫'], [12, 'いる']], 1),
      record(3, '変わる前の行。', [[10, '行']]),
      record(4, '単語が消えた。', [[10, '単語'], [99, '消える']]),
      record(5, '削除された行。', [[10, '行']]),
      '{"id":6,"hash":"x"}',
      'not json',
      '',
    ].join('\r\n');
    const { links, stats } = validateLinks(content, texts, wordIds);
    expect([...links.keys()]).toEqual([1, 2]);
    expect(links.get(2)).toEqual({
      words: [
        { wordId: 11, surface: '猫' },
        { wordId: 12, surface: 'いる' },
      ],
      unknown: 1,
    });
    expect(stats).toEqual({ read: 5, linked: 2, skippedHash: 1, skippedWordId: 1, skippedGone: 1, skippedOld: 0, malformed: 2, missing: false });
  });

  it('skips and counts the links made by other rules, and says how to make them again', () => {
    const old = JSON.stringify({ id: 1, hash: lineHash('雨だ。'), words: [[10, '雨']], unknown: 0 });
    const other = JSON.stringify({ id: 2, v: LINK_RULES + 1, hash: lineHash('猫がいる。'), words: [[11, '猫']], unknown: 0 });
    const { links, stats } = validateLinks([old, other].join('\n'), texts, wordIds);
    expect(links.size).toBe(0);
    expect(stats).toMatchObject({ read: 2, skippedOld: 2, malformed: 0 });
    expect(describeLinkStats(stats)).toContain('2 made by older rules (run npm run tatoeba:link)');
  });

  it('keeps the last record of a line that appears twice', () => {
    const content = [record(1, '雨だ。', [[10, '雨']]), record(1, '雨だ。', [[11, '雨']])].join('\n');
    expect(validateLinks(content, texts, wordIds).links.get(1).words).toEqual([{ wordId: 11, surface: '雨' }]);
  });

  it('describes its figures in one line', () => {
    const content = [record(1, '雨だ。', [[10, '雨']]), record(3, '別の行。', [[10, '行']])].join('\n');
    expect(describeLinkStats(validateLinks(content, texts, wordIds).stats)).toBe(
      '1 of 2 Tatoeba links valid; skipped 1 by text hash, 0 by word id, 0 no longer in the export',
    );
  });
});

describe('loadLinks', () => {
  let dir;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tatoeba-links-'));
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  it('reports a missing file and stores nothing', () => {
    const { links, stats } = loadLinks(dir, new Map(), new Set());
    expect(links.size).toBe(0);
    expect(stats.missing).toBe(true);
    expect(describeLinkStats(stats)).toContain('only index lines will be stored');
  });

  it('reads the file from tatoeba/links.jsonl', () => {
    fs.mkdirSync(path.dirname(linksFile(dir)), { recursive: true });
    fs.writeFileSync(linksFile(dir), `${JSON.stringify({ id: 1, v: LINK_RULES, hash: lineHash('雨だ。'), words: [[10, '雨']], unknown: 0 })}\n`);
    const { links, stats } = loadLinks(dir, new Map([[1, '雨だ。']]), new Set([10]));
    expect(links.size).toBe(1);
    expect(stats.missing).toBe(false);
  });
});
