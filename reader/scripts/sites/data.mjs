// What the stand-in sites play: short invented lines (no one's lyrics or subtitles), their English, and the videos.
// The harness (`../sites.mjs`) builds each site's caption files from these.

/** [Japanese, English], one line every five seconds from the first second. */
export const TALK = [
  ['今日はいい天気ですね。', 'Nice weather today.'],
  ['駅まで一緒に歩きましょう。', "Let's walk to the station together."],
  ['新しい本を読んでいます。', "I'm reading a new book."],
  ['猫が窓の外を見ている。', 'The cat is looking out of the window.'],
  ['また明日会いましょう。', "Let's meet again tomorrow."],
];
export const OTHER = [
  ['朝ご飯を食べました。', 'I had breakfast.'],
  ['雨が気になります。', 'The rain worries me.'],
];
export const SONG = [
  ['青い空の下を歩く', 'Walking under a blue sky'],
  ['風が髪を揺らす', 'The wind moves my hair'],
  ['遠い町を思い出す', 'I remember a far town'],
  ['君の声が聞こえる', 'I can hear your voice'],
];
export const FILE_LINES = [
  ['字幕ファイルの一行目です。'],
  ['二行目はここです。'],
];

export const startOf = (i) => 1000 + i * 5000;
const DURATION = 4000;

export const json3 = (lines, col = 0) =>
  JSON.stringify({ events: lines.map((l, i) => ({ tStartMs: startOf(i), dDurationMs: DURATION, segs: [{ utf8: l[col] }] })) });

export const imsc = (lines, col = 0, lang = 'ja') => `<?xml version="1.0" encoding="UTF-8"?>
<tt xmlns="http://www.w3.org/ns/ttml" xmlns:ttp="http://www.w3.org/ns/ttml#parameter" ttp:tickRate="10000000" xml:lang="${lang}"><body><div>
${lines.map((l, i) => `<p begin="${startOf(i) * 10000}t" end="${(startOf(i) + DURATION) * 10000}t">${l[col]}</p>`).join('\n')}
</div></body></tt>`;

const clock = (ms) => (ms / 1000).toFixed(3);

export const appleTtml = (lines) => `<?xml version="1.0" encoding="UTF-8"?>
<tt xmlns="http://www.w3.org/ns/ttml" xmlns:itunes="http://music.apple.com/lyric-ttml-internal" itunes:timing="Line" xml:lang="ja">
<head><metadata><iTunesMetadata xmlns="http://music.apple.com/lyric-ttml-internal"><translations><translation xml:lang="en">${lines.map((l, i) => `<text for="L${i}">${l[1]}</text>`).join('')}</translation></translations></iTunesMetadata></metadata></head>
<body><div>${lines.map((l, i) => `<p begin="${clock(startOf(i))}" end="${clock(startOf(i) + DURATION)}" itunes:key="L${i}">${l[0]}</p>`).join('')}</div></body></tt>`;

export const lrc = (lines) => lines.map((l, i) => `[00:${String(startOf(i) / 1000).padStart(2, '0')}.00]${l[0]}`).join('\n');

export const srt = (lines) =>
  lines.map((l, i) => `${i + 1}\n00:00:${String(startOf(i) / 1000).padStart(2, '0')},000 --> 00:00:${String((startOf(i) + DURATION) / 1000).padStart(2, '0')},000\n${l[0]}\n`).join('\n');

/** What the stand-in LRCLIB has: one song. */
export const LRCLIB_SONG = { id: 4242, trackName: '夏の道', artistName: 'テスト楽団', duration: 40, syncedLyrics: lrc(SONG), plainLyrics: '' };

export const LENGTH_S = 40;

/** YouTube's videos, by id. `ja` / `en`: the tracks made by people. */
export const YOUTUBE = {
  aaaaaaaaaa1: { title: '日本の一日', author: 'テストの先生', lines: TALK, tracks: ['ja', 'en'] },
  aaaaaaaaaa2: { title: '朝の話', author: 'テストの先生', lines: OTHER, tracks: ['ja'] },
  aaaaaaaaaa3: { title: 'テスト楽団「夏の道」', author: 'テスト楽団', category: 'Music', lines: SONG, tracks: [] },
  aaaaaaaaaa4: { title: 'テスト楽団「知らない歌」', author: 'テスト楽団', category: 'Music', lines: SONG, tracks: [] },
  aaaaaaaaaa5: { title: 'English only', author: 'Someone', lines: TALK, tracks: ['en'] },
  aaaaaaaaaa6: { title: 'テスト楽団「夏の道」 字幕付き', author: 'テスト楽団', category: 'Music', lines: SONG, tracks: ['ja'] },
  aaaaaaaaaa7: { title: '生放送', author: 'テストの先生', lines: TALK, tracks: [], live: true },
  aaaaaaaaaa8: { title: '読み込めない話', author: 'テストの先生', lines: TALK, tracks: ['ja'], fails: true },
};

export const NETFLIX = {
  81000001: { title: 'テストの番組', episodeTitle: '第一話', season: 1, episode: 1, lines: TALK, tracks: ['ja', 'en'] },
  81000002: { title: 'テストの番組', episodeTitle: '第二話', season: 1, episode: 2, lines: OTHER, tracks: ['ja'] },
  81000003: { title: '画像の字幕', lines: TALK, tracks: ['ja'], image: true },
  81000004: { title: 'No Japanese', lines: TALK, tracks: ['en'] },
  81000005: { title: '読み込めない', lines: TALK, tracks: ['ja'], fails: true },
};

/** Apple Music's songs: Apple's own lyrics, LRCLIB's only, and none anywhere. */
export const APPLE = {
  1000000001: { title: '青い歌', artist: 'テスト楽団', lines: SONG, apple: true },
  1000000002: { title: '夏の道', artist: 'テスト楽団', lines: SONG },
  1000000003: { title: '知らない歌', artist: 'テスト楽団', lines: SONG },
};
