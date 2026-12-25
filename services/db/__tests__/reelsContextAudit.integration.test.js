/** @jest-environment node */
/**
 * The three wrong answer keys of version 3.0 (scripts/japanese-quality/audit/README.md) stay fixed: した inside あした, "one cup" for a full
 * train, "how many people" for a nationality. The word must be right on the screen and a question about it must not be wrong.
 */
const { createNodeDatabase } = require('../__testSupport__/nodeDatabase');
let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));
jest.mock('../../lrclib', () => ({ ...jest.requireActual('../../lrclib'), getSongLyrics: jest.fn() }));
const { importSong, loadReelSong } = require('../songImport');
const { buildFeed } = require('../../../utils/reelsFeed');
const { songPhrases } = require('../../../utils/reelsPhrases');
const { quizUsable, answerQuiz, FRESH_UI } = require('../../../utils/reelsQuiz');
const { glossLabel } = require('../../../utils/reelsView');
const lines = `今日は四月一日です。
誕生日は五月一日です。
一日に三回薬を飲みます。
明日は一日中休みです。
一月一日は休みです。
きょうは何曜日ですか。
この本は何円ですか。
あの人は何人ですか。
何人来ますか。
この人は日本人です。
きのう日本に来ました。
駅で先生に会いました。
田中先生の話を聞きます。
先生に名前を聞きました。
田中さんに音楽を聞かせました。
私は友達に道を聞きました。
この歌を聞いてください。
その話はもう聞きました。
朝ご飯を食べませんか。
水をもういっぱいください。
お腹がいっぱいです。
電車はもういっぱいです。
お風呂に入ります。
今日はいい天気ですね。
この店は結構高いです。
いいえ、もうけっこうです。
もう少し待ってください。
もう宿題をしましたか。
いいえ、まだです。
大丈夫ですか。
日本語が上手ですね。
妹は六歳です。
子どもが一人います。
一人で映画を見ました。
家族は四人です。
犬が一匹います。
猫が三匹います。
ビールを三杯飲みました。
本を六冊買いました。
紙を一枚ください。
今は七時半です。
明日は八時に起きます。
午後九時に寝ます。
毎朝四時に起きます。
駅まで十分かかります。
時間は十分あります。
今年は二十歳になります。
昨日は二十日でした。
学校は四月から始まります。
あしたは何日ですか。
日本語を勉強しています。
図書館で勉強しました。
友達と電話しました。
友達に電話をかけます。
宿題をしましたか。
お先に失礼します。
朝ご飯はパンと卵です。
雨が降っています。
雨が上がりました。
荷物を持ちましょうか。
顔を洗ってから、歯を磨きます。
私は目が悪いです。
駅の前で会いましょう。
店はもう閉まっています。
電気をつけてください。
テレビを消してください。
帽子をかぶっています。
シャツを着て、靴をはきます。
この部屋はきれいですね。
お元気ですか。
元気です。
喉が渇きました。
今日は仕事を休みます。
気をつけてください。
お世話になりました。
よろしくお願いします。
お疲れさまでした。
ごちそうさまでした。
いただきます。
行ってきます。
お帰りなさい。
ただいま。
おじゃまします。`.split('\n');
let song;
const accepted = [];
beforeAll(async () => {
  mockDb = createNodeDatabase();
  const synced = lines.map((s, i) => '[' + String(Math.floor(i/10)).padStart(2,'0') + ':' + String(i%10*6).padStart(2,'0') + '.00]' + s).join('\n');
  require('../../lrclib').getSongLyrics.mockResolvedValue({
    id: 9000009, title: '言葉', artist: '練習', durationSec: 510, synced, plain: lines.join('\n')
  });
  song = await loadReelSong(await importSong(9000009));
  const sources = [{ slug: song.slug, lines: songPhrases(song.lines, undefined) }];
  for (const seed of [6, 12, 21, 32, 111]) {
    const cards = buildFeed(sources, new Map(), { seed, count: 100, hearing: [] });
    for (const [i,c] of cards.entries()) {
      if (c.kind !== 'meaning' || !quizUsable(c)) continue;
      c.choices.forEach((choice,k) => {
        if (answerQuiz(c,FRESH_UI,k)?.right) accepted.push({line:c.line.text, target:c.answerPiece.surface, label:glossLabel(choice.gloss),seed, card:i+1});
      });
    }
  }
}, 120000);

test('the fixture imports and generates playable graded questions', () => {
  expect(song.lines).toHaveLength(lines.length);
  expect(accepted.length).toBeGreaterThan(0);
});

test.each([
  ['あしたは何日ですか。', 'した', /to do/i],
  ['電車はもういっぱいです。', 'いっぱい', /cup|glass/i],
  ['あの人は何人ですか。', '何人', /how many people/i],
])('no incorrect graded answer for %s', (text, target, bad) => {
  expect(accepted.filter(a => a.line.includes(text) && a.target === target && bad.test(a.label))).toEqual([]);
});

test.each([
  ['あしたは何日ですか。', 'あした', /tomorrow/i],
  ['電車はもういっぱいです。', 'いっぱい', /full|packed|crowded/i],
  ['あの人は何人ですか。', '何人', /nationality|what country|which country/i],
  ['水をもういっぱいください。', 'いっぱい', /cup|glass/i],
  ['何人来ますか。', '何人', /how many people/i],
])('check the analysis even if the quiz skips %s', (text, surface, right) => {
  const match = song.lines.find(l => l.text === text).pieces.find(p => p.surface === surface);
  expect(match?.gloss ?? '(missing or split)').toMatch(right);
  if (surface === '何人') expect(match.reading).toBe(text.startsWith('あの人') ? 'なにじん' : 'なんにん');
});
