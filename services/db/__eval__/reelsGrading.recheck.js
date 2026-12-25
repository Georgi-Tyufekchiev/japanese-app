/** @jest-environment node */
// Opt-in regression check. See scripts/japanese-quality/audit/reels-grading.md for the baseline and command.
const { createNodeDatabase } = require('../__testSupport__/nodeDatabase');
let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));
jest.mock('../../lrclib', () => ({ ...jest.requireActual('../../lrclib'), getSongLyrics: jest.fn() }));
const { songsOf } = require('../__testSupport__/gradedQuestions');
const { startSession, moreCards } = require('../../../utils/reelsSession');
const { playable, answerQuiz, FRESH_UI } = require('../../../utils/reelsQuiz');
const { glossLabel } = require('../../../utils/reelsView');

const polite = [
  '朝ご飯を食べません。',
  '昨日は学校に行きませんでした。',
  'お酒は飲みません。',
  '英語が分かりません。',
  'この本は読みません。',
  '今日は働きません。',
  '昨日は何も買いませんでした。',
  '今は食べない。',
  '朝ご飯を食べます。',
  '毎朝走ります。',
  'バスで行きます。',
  '牛乳を飲みます。',
  'これは高くないです。',
  '昨日は寒くなかったです。',
  'テレビを見ません。',
  '友達に会いません。',
  '今日は泳ぎません。',
];
const kana = [
  'りんごを三つかいました。',
  '駅できっぷをかいました。',
  'パンをいくつかいましたか。',
  '本を何冊かいましたか。',
  '本を何冊買いましたか。',
  '牛乳を二本かいました。',
  'シャツを何枚かいましたか。',
  'きのう、スーパーで魚をかいました。',
  'ここまできました。',
  '歩いてここまできた。',
  '家から駅まできました。',
  '学校まできたよ。',
  'おれの名前はケンです。',
  'おれは学生だ。',
  'おれも行く。',
  'おれたちは友達だ。',
  '犬がいました。',
  '朝ご飯を食べます。',
  '毎朝走ります。',
  'バスで行きます。',
  '牛乳を飲みます。',
  '紙を二枚買いました。',
  '公園に猫がいました。',
  '先生はもう来ました。',
  'やっとできた。',
];

async function replay(lines) {
  mockDb = createNodeDatabase();
  const songs = await songsOf(lines.map((text) => ({ text })));
  const feed = songs.map((song) => song.feed);
  const ids = new Set(feed.flatMap((s) => s.lines.flatMap((l) => l.pieces.map((p) => p.wordId).filter(Boolean))));
  const found = new Map();
  // Retain the first sighting of each distinct answer, even when it appears in both learner states.
  for (const fresh of [true, false]) {
    const knowledge = new Map(fresh ? [] : [...ids].map((id) => [id, 'learning']));
    const inputs = { knowledge, video: [], hearing: [], savedFrom: {} };
    for (const seed of [6, 12, 21, 32, 111, 1, 2, 3, 4, 5, 7, 8, 9, 10, 11, 13, 14, 15, 16, 17]) {
      let session = startSession(feed, inputs, seed);
      while (session.cards.length < 100) {
        const next = moreCards(session, inputs);
        if (next.cards.length === session.cards.length) break;
        session = next;
      }
      for (const [index, raw] of session.cards.slice(0, 100).entries()) {
        const card = playable(raw);
        if (card.kind !== 'meaning') continue;
        const { surface, form, settled, uncertain, contested, open } = card.answerPiece;
        const text = lines.find((line) => line.includes(surface) && card.line.text.includes(line));
        if (!text) continue;
        const key = card.choices.findIndex((_, k) => answerQuiz(card, FRESH_UI, k)?.right);
        if (key < 0) throw new Error('No accepted answer for ' + text);
        const options = card.choices.map((g) => glossLabel(g.gloss));
        const accepted = options[key];
        const id = JSON.stringify([text, surface, accepted]);
        if (!found.has(id)) found.set(id, { text, surface, accepted, options, form, settled, uncertain, contested, open, fresh, seed, position: index + 1, type: card.type });
      }
    }
  }
  return [...found.values()];
}

let verbs, words;
beforeAll(async () => {
  verbs = await replay(polite);
  words = await replay(kana);
  if (process.env.RECHECK_OUT) require('node:fs').writeFileSync(process.env.RECHECK_OUT, JSON.stringify({ verbs, words }, null, 2));
}, 120000);

test('affirmatives, genuine existence and unambiguous purchase remain playable', () => {
  expect(verbs.some((r) => r.surface === '食べます' && r.accepted === 'to eat')).toBe(true);
  expect(words.some((r) => r.text === '犬がいました。' && r.surface === 'いました' && /to be .*animate/.test(r.accepted))).toBe(true);
  expect(words.some((r) => r.surface === '買いました' && r.accepted === 'to buy')).toBe(true);
});
const describeKey = (r) => [r.text, r.surface, r.accepted];
test('a negative predicate cannot require its bare affirmative gloss', () => {
  expect(verbs.filter((r) => /ません(でした)?$/.test(r.surface) && /^to (?!not )/.test(r.accepted)).map(describeKey)).toEqual([]);
});
test('a meaning question cannot start inside the purchase or join まで to 来る', () => {
  expect(words.filter((r) =>
    (r.text.includes('かいました') && r.surface === 'いました') ||
    (r.text.includes('までき') && /^でき(た|ました)$/.test(r.surface))
  ).map(describeKey)).toEqual([]);
});
test('the first person pronoun with たち cannot be graded as break', () => {
  expect(words.filter((r) => r.text.includes('おれたち') && r.surface === 'おれ' && r.accepted === 'to break').map(describeKey)).toEqual([]);
});
