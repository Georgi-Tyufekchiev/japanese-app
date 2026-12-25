/** @jest-environment node */
/**
 * What the independent review of the graded questions found (scripts/japanese-quality/audit/reels-grading.md), kept for good:
 * the same kana in sentences that ask for different words, and forms that say something else than the dictionary's meaning.
 * Kinds of phrase, not the review's own lines alone (docs/breakdown.md 7.13, docs/japanese-quality.md 5).
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');
const { songsOf } = require('../__testSupport__/gradedQuestions');
const { mayAsk, refusals, shortLabel } = require('../../../utils/learningEvidence');
let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));
jest.mock('../../lrclib', () => ({ ...jest.requireActual('../../lrclib'), getSongLyrics: jest.fn() }));

const describeIfBuilt = hasDictionary ? describe : describe.skip;

describeIfBuilt('the graded questions the review found wrong', () => {
  beforeAll(() => {
    mockDb = createNodeDatabase();
  });
  /** The pieces of an invented song line, as Reels gets them. */
  let next = 9400000;
  const piecesOf = async (text) => (await songsOf([{ text }], (next += 10)))[0].feed.lines[0].pieces;
  const cut = async (text) => (await piecesOf(text)).filter((p) => p.kind !== 'punct').map((p) => p.surface);
  const word = async (text, surface) => (await piecesOf(text)).find((p) => p.surface === surface);

  it.each([
    ['本を何冊かいましたか。', 'かいました'],
    ['卵をいくつかいましたか。', 'かいました'],
    ['りんごを三つかいました。', 'かいました'],
    ['切手を五枚かいました。', 'かいました'],
    ['ここまできました。', 'きました'],
    ['海まできた。', 'きた'],
    ['オレンジをむいてください。', 'むいて'],
    // the same kana where the other cut is the right one
    ['犬がいました。', 'いました'],
    ['公園に猫が何匹かいました。', 'いました'],
    ['仕事をする人がいました。', 'いました'],
    ['宿題がやっとできました。', 'できました'],
    ['友達ができた。', 'できた'],
    ['掃除をする時もあります。', 'あります'],
  ])('%s has %s', async (text, surface) => {
    expect((await cut(text)).some((s) => s.startsWith(surface))).toBe(true);
  });

  it.each(['おれたちは友達だ。', 'おれは学生だ。', 'おれの名前はケンです。', 'おれも行く。'])('%s: おれ is "I"', async (text) => {
    expect(shortLabel((await word(text, 'おれ')).gloss)).toBe('I');
  });

  it('a noun is taken before the stem of a verb written the same', async () => {
    expect((await word('指にとげが刺さった。', 'とげ')).gloss).toMatch(/thorn|splinter/);
  });

  it('a meaning that is settled does not clear a doubt about the cut', async () => {
    for (const piece of await piecesOf('歩いてここまできた。')) if (piece.contested) expect(refusals(piece, 'meaning')).toContain('boundary_conflict');
    const made = (await songsOf([{ text: '歩いてここまできた。' }, { text: '学校まできたよ。' }, { text: 'おれたちは友達だ。' }, { text: 'ごはんをたいた。' }], 9500000)).flatMap((s) => s.feed.lines.flatMap((l) => l.pieces));
    expect(made.some((p) => p.contested)).toBe(true);
    for (const piece of made.filter((p) => p.contested)) for (const exercise of ['meaning', 'clue', 'hearing', 'example']) expect(mayAsk(piece, exercise)).toBe(false);
  });

  it('kana that two everyday verbs share is not asked, unless the sentence takes only one', async () => {
    expect(refusals(await word('昔、犬をかいました。', 'かいました'), 'meaning')).toEqual(['identity_unclear']);
    expect(refusals(await word('母がきました。', 'きました'), 'meaning')).toEqual([]);
    expect(refusals(await word('本を何冊買いましたか。', '買いました'), 'meaning')).toEqual([]);
  });

  it.each([
    ['朝ご飯を食べません。', '食べません'],
    ['昨日は学校に行きませんでした。', '行きませんでした'],
    ['まだ食べていません。', '食べていません'],
    ['今は食べない。', '食べない'],
    ['昨日は食べなかった。', '食べなかった'],
  ])('%s: %s is heard, never asked as the bare verb', async (text, surface) => {
    const piece = await word(text, surface);
    expect(refusals(piece, 'meaning')).toEqual(['form_changes_meaning']);
    expect(mayAsk(piece, 'hearing')).toBe(true);
  });

  it.each([
    ['朝ご飯を食べます。', '食べます'],
    ['昨日は学校に行きました。', '行きました'],
    ['昨日は寒かったです。', '寒かった'],
  ])('%s: %s is still asked', async (text, start) => {
    const piece = (await piecesOf(text)).find((p) => p.surface.startsWith(start));
    expect(refusals(piece, 'meaning')).toEqual([]);
  });

  it.each(['これは高くない。', '昨日は寒くなかったです。', 'この部屋は静かじゃない。'])('%s: no adjective is asked as what it denies', async (text) => {
    const said = (await piecesOf(text)).filter((p) => /ない|なかった/.test(p.surface) && !/^な/.test(p.surface));
    for (const piece of said) expect(mayAsk(piece, 'meaning')).toBe(false);
  });

  it('every meaning in the dictionary makes a label with whole brackets', async () => {
    const seen = new Set();
    const broken = [];
    for (const { senses } of await mockDb.getAllAsync('SELECT senses FROM words')) {
      for (const sense of JSON.parse(senses)) {
        for (const gloss of sense.glosses) {
          if (seen.has(gloss)) continue;
          seen.add(gloss);
          const label = shortLabel(gloss);
          let depth = 0;
          let whole = label !== '';
          for (const ch of label) {
            depth += ch === '(' ? 1 : ch === ')' ? -1 : 0;
            if (depth < 0) whole = false;
          }
          // :) is a gloss
          if ((!whole || depth !== 0) && (gloss.match(/\(/g) ?? []).length === (gloss.match(/\)/g) ?? []).length) broken.push([gloss, label]);
        }
      }
    }
    expect(seen.size).toBeGreaterThan(100000);
    expect(broken).toEqual([]);
  }, 30000);
});
