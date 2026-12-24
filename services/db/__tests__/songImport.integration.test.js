/**
 * Songs import (docs/songs.md 11.3): an LRCLIB pick becomes a song the reels can play. LRCLIB is mocked; the lyrics are
 * invented lines, never real ones. Against the built dict.db; skipped until `npm run db:build`.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));
jest.mock('../../lrclib', () => ({ ...jest.requireActual('../../lrclib'), getSongLyrics: jest.fn() }));

const describeIfBuilt = hasDictionary ? describe : describe.skip;

const INVENTED_LRC = [
  '[ar:Test Band]',
  '[00:01.00]今日は新しい靴で学校へ行く',
  "[00:05.00]Let's go together tonight",
  '[00:09.00]♪',
  '[00:10.00]空が青くて海がきれいだ',
  '[00:14.00]今日は新しい靴で学校へ行く',
  '[00:18.00]月が出た',
].join('\n');
const INVENTED_PLAIN = '月が出た\n海が見える\n月が出た';

const lyrics = (over) => ({ id: 4242, title: 'Blue Moon Road', artist: 'Test Band', durationSec: 200, synced: INVENTED_LRC, plain: null, ...over });

describeIfBuilt('songImport', () => {
  const { getSongLyrics, LrclibError } = require('../../lrclib');
  const breakdown = require('../breakdown');
  const songs = require('../songs');
  const songImport = require('../songImport');
  const { buildFeed } = require('../../../utils/reelsFeed');
  const at = new Date(2026, 11, 21, 12);
  let breakSpy;

  beforeEach(() => {
    mockDb = createNodeDatabase();
    getSongLyrics.mockReset();
    getSongLyrics.mockResolvedValue(lyrics());
    breakSpy = jest.spyOn(breakdown, 'breakDownTexts');
  });
  afterEach(() => breakSpy.mockRestore());

  it('reads a final なの and なんだ as explaining, not as の of two nouns or な before a noun', async () => {
    const [nano, nanda] = (await breakdown.breakDownTexts(['海が好きなのよ', '海が好きなんだ'])).map((b) => songImport.toSongPieces(b.pieces));
    for (const pieces of [nano, nanda]) {
      const word = pieces.find((p) => p.surface.startsWith('好き'));
      expect(word.form).toBeUndefined();
      expect(pieces.filter((p) => p.patterns?.includes('n-desu'))).toHaveLength(1);
      expect(pieces.some((p) => p.patterns?.includes('no-possessive'))).toBe(false);
    }
  });

  it('gives a song the times of the starter list, also one added before the list had them', async () => {
    const { loadStarter } = require('../../songStarter');
    const track = loadStarter().albums.flatMap((a) => a.tracks).find((t) => t.lineTimes);
    const plain = track.lineTimes.slice(1).map((_, n) => `月が出た${'あ'.repeat(n % 3)}`).join('\n');
    getSongLyrics.mockResolvedValue(lyrics({ id: track.lrclibId, synced: null, plain }));
    const id = await songImport.importSong(track.lrclibId, at);
    expect((await songs.getSong(id)).synced).toBe(true);

    await mockDb.runAsync('UPDATE songs SET synced = 0, lrc = ? WHERE id = ?', plain, id);
    const song = await songImport.loadReelSong(id);
    expect(song.synced).toBe(true);
    expect(song.lines[0].tMs).toBe(track.lineTimes[0]);
    expect((await songs.getSong(id)).synced).toBe(true);
  });

  it('imports synced lyrics: lines, repeats broken down once, pieces with word ids that exist', async () => {
    const id = await songImport.importSong(4242, at);
    expect(breakSpy).toHaveBeenCalledTimes(1);
    expect(breakSpy.mock.calls[0][0]).toEqual(['今日は新しい靴で学校へ行く', '空が青くて海がきれいだ', '月が出た']);

    const stored = await songs.getSong(id);
    expect(stored).toMatchObject({ lrclibId: 4242, artist: 'Test Band', title: 'Blue Moon Road', synced: true, durationSec: 200 });
    expect(stored.dictVersion).toBe(await songImport.currentDictVersion());

    const song = await songImport.loadReelSong(id);
    expect(song.slug).toBe(String(id));
    expect(song.lines.map((l) => l.text)).toEqual([
      '今日は新しい靴で学校へ行く',
      "Let's go together tonight",
      '空が青くて海がきれいだ',
      '今日は新しい靴で学校へ行く',
      '月が出た',
    ]); // the "♪" line is not lyrics
    expect(song.lines[0]).toMatchObject({ i: 0, tMs: 1000, jp: true, repeat: 2, firstIndex: 0 });
    expect(song.lines[3]).toMatchObject({ repeat: 2, firstIndex: 0 });
    expect(song.lines[1]).toMatchObject({ jp: false, pieces: [] });
    expect(song.lines[3].pieces).toEqual(song.lines[0].pieces);

    const pieces = song.lines.filter((l) => l.jp).flatMap((l) => l.pieces);
    const words = pieces.filter((p) => p.kind === 'word');
    expect(words.length).toBeGreaterThan(5);
    const ids = [...new Set(words.map((p) => p.wordId))];
    const found = await mockDb.getAllAsync('SELECT id FROM words WHERE id IN (SELECT value FROM json_each(?))', JSON.stringify(ids));
    expect(found).toHaveLength(ids.length);
    for (const p of words) {
      expect(p.gloss).toEqual(expect.any(String));
      expect(p.furigana.length).toBeGreaterThan(0);
    }
    expect(pieces.some((p) => p.kind === 'grammar' && p.gloss && p.wordId === null)).toBe(true);
    expect(pieces.some((p) => p.kind === 'punct')).toBe(false); // no punctuation in these lines
    expect(song.lines[0].pieces.map((p) => p.surface).join('')).toBe('今日は新しい靴で学校へ行く');
    const shoes = pieces.find((p) => p.surface === '靴');
    expect(shoes).toMatchObject({ kind: 'word', reading: 'くつ', furigana: [{ text: '靴', reading: 'くつ' }] });
  });

  it('gives the shape buildFeed takes, with the video and the offset', async () => {
    const id = await songImport.importSong(4242, at);
    await songs.setSongVideo(id, 'abcDEF12345');
    await songs.setSongOffset(id, 2500);
    const song = await songImport.loadReelSong(id);
    expect(song).toMatchObject({ videoId: 'abcDEF12345', offsetMs: 2500, artist: 'Test Band', title: 'Blue Moon Road', listId: null });
    const cards = buildFeed([song], new Map(), { count: 6, video: [song.slug] });
    expect(cards.length).toBeGreaterThan(0);
    expect(cards.every((c) => c.slug === String(id) && song.lines.includes(c.line))).toBe(true);
    expect(cards[0].type).toBe('line');
  });

  it('adding the same LRCLIB song again returns its id and fetches nothing', async () => {
    const id = await songImport.importSong(4242, at);
    expect(getSongLyrics).toHaveBeenCalledTimes(1);
    expect(await songImport.importSong(4242, at)).toBe(id);
    expect(getSongLyrics).toHaveBeenCalledTimes(1);
    expect(await songs.listSongs()).toHaveLength(1);
  });

  it('trusts the stored lines under the same dictionary version and makes them again under another', async () => {
    const id = await songImport.importSong(4242, at);
    breakSpy.mockClear();
    const version = await songImport.currentDictVersion();

    await songs.setSongLines(id, '[]', version);
    expect((await songImport.loadReelSong(id)).lines).toEqual([]);
    expect(breakSpy).not.toHaveBeenCalled();

    await songs.setSongLines(id, '[]', 'f1|10|an older build');
    const redone = await songImport.loadReelSong(id);
    expect(breakSpy).toHaveBeenCalledTimes(1);
    expect(redone.lines).toHaveLength(5);
    expect(await songs.getSong(id)).toMatchObject({ dictVersion: version });
    expect(JSON.parse((await songs.getSong(id)).linesJson)).toHaveLength(5);

    // Damaged stored lines are made again too.
    await songs.setSongLines(id, '{not json', version);
    expect((await songImport.loadReelSong(id)).lines).toHaveLength(5);
    expect(await songImport.loadReelSong(999)).toBeNull();
  });

  it('leaves out the file\'s own offset tag, and keeps what the learner set under it', async () => {
    getSongLyrics.mockResolvedValue(lyrics({ id: 88, synced: `[offset:-1500]\n${INVENTED_LRC}` }));
    const id = await songImport.importSong(88, at);
    expect((await songImport.loadReelSong(id)).lines[0].tMs).toBe(1000);
    // Lines stored while the tag was followed came at 2500: with a shift of 400 the learner heard them at 2900.
    await songs.setSongLines(id, '[]', 'f2|10|an older build');
    await songs.setSongOffset(id, 400);
    const redone = await songImport.loadReelSong(id);
    expect(redone.lines[0].tMs + redone.offsetMs).toBe(2900);
    expect((await songs.getSong(id)).offsetMs).toBe(redone.offsetMs);
    // once only
    expect((await songImport.loadReelSong(id)).offsetMs).toBe(redone.offsetMs);
  });

  it('gives the readings of a spelling the dictionary only has in another form', async () => {
    const [{ pieces }] = await breakdown.breakDownTexts(['想い出を歌う']);
    expect(pieces[0].furigana).toEqual([
      { text: '想', reading: 'おも' },
      { text: 'い' },
      { text: '出', reading: 'で' },
    ]);
  });

  it('falls back to plain lyrics (no times)', async () => {
    getSongLyrics.mockResolvedValue(lyrics({ id: 77, synced: null, plain: INVENTED_PLAIN }));
    const id = await songImport.importSong(77, at);
    expect(await songs.getSong(id)).toMatchObject({ synced: false });
    const song = await songImport.loadReelSong(id);
    expect(song.lines.map((l) => [l.tMs, l.text, l.repeat])).toEqual([
      [null, '月が出た', 2],
      [null, '海が見える', 1],
      [null, '月が出た', 2],
    ]);
    expect(song.lines.every((l) => l.pieces.some((p) => p.kind === 'word'))).toBe(true);
  });

  it('gives no-lyrics, storing nothing, for an instrumental or a song without usable lyrics', async () => {
    getSongLyrics.mockResolvedValue(lyrics({ id: 5, synced: null, plain: null }));
    await expect(songImport.importSong(5, at)).rejects.toMatchObject({ name: 'SongImportError', code: 'no-lyrics' });
    getSongLyrics.mockResolvedValue(lyrics({ id: 6, synced: '[00:01.00]♪\n[00:05.00]...', plain: '♪' }));
    await expect(songImport.importSong(6, at)).rejects.toBeInstanceOf(songImport.SongImportError);
    expect(await songs.listSongs()).toEqual([]);
    expect(breakSpy).not.toHaveBeenCalled();
  });

  it('lets LRCLIB errors through as they are, storing nothing', async () => {
    getSongLyrics.mockRejectedValue(new LrclibError('offline'));
    await expect(songImport.importSong(9, at)).rejects.toMatchObject({ name: 'LrclibError', code: 'offline' });
    getSongLyrics.mockRejectedValue(new LrclibError('not-found'));
    await expect(songImport.importSong(9, at)).rejects.toMatchObject({ code: 'not-found' });
    expect(await songs.listSongs()).toEqual([]);
  });
});

// docs/reels-n5-plan.md, the reproduction appendix for Q1: invented lines that are hard on purpose.
const HARD_LINES = [
  '家のかぎをなくした', 'ドアの鍵を開ける', 'かぎに服をかける', '春になる', '先生になりたい', '電話が鳴る', 'だんだん寒くなる', '段々暗くなった', '駅まで十分かかる', '時間がかかる',
  '風邪にかかった', '電話をかける', 'めがねをかける', '橋をかける', 'いすにかけてください', 'あめが降っている', 'あめを食べた', 'きょうはいい天気だ', '明日は何曜日ですか', '一日中雨だった',
  '今日は一月一日です', '一人で行く', '二人で帰ろう', 'この店は人気がある', '友達に会いたい', 'ここではきものを脱ぐ', '花が好きです', 'シャツを着る', '紙を切る', '何時に起きる',
  '電車に乗った', '学校に行っている', '猫がいる', 'お金がいる', '雨がやんだ', '水を飲みたい', '今日は大丈夫', 'もう帰っちゃった', 'よくわかんない', '君を待ってる',
];
const two = (n) => String(n).padStart(2, '0');
const stamped = (lines) => lines.map((t, i) => `[${two(Math.floor((i * 5) / 60))}:${two((i * 5) % 60)}.00]${t}`).join('\n');
/** The right entry of every word of these lines that a question could ask about. */
const RIGHT = { 猫がいる: 157798099, お金がいる: 154664000, 橋をかける: 220896099, 電話をかける: 120761000, かぎに服をかける: 120761000, 風邪にかかった: 160950099, 時間がかかる: 120759000, 駅まで十分かかる: 120759000 };
/** A word of a line and the only entry a question may ask it as. */
const ENTRY = [['あめが降っている', 'あめ', 117190000], ['あめを食べた', 'あめ', 115352099], ['段々暗くなった', '段々', 159735000], ['駅まで十分かかる', '十分', 133507001], ['今日は一月一日です', '一日', 222504001]];
/** Questions the same sessions asked before doubtful words were left out. */
const BASELINE = 80;

describeIfBuilt('questions about hard lines', () => {
  const { getSongLyrics } = require('../../lrclib');
  const songs = require('../songs');
  const songImport = require('../songImport');
  const { getWordCosts } = require('../songGlosses');
  const { songPhrases } = require('../../../utils/reelsPhrases');
  const { startSession } = require('../../../utils/reelsSession');
  const { isRightChoice, playable } = require('../../../utils/reelsQuiz');

  beforeEach(() => {
    mockDb = createNodeDatabase();
    getSongLyrics.mockReset().mockResolvedValue(lyrics({ durationSec: 210, synced: stamped(HARD_LINES) }));
  });

  it('asks only words the line settles, accepts the right entry, and keeps asking', async () => {
    const song = await songImport.loadReelSong(await songImport.importSong(4242, new Date(2026, 11, 22)));
    const costs = await getWordCosts(song.lines.flatMap((l) => l.pieces.map((p) => p.wordId)).filter((id) => id != null));
    const phrases = [{ slug: song.slug, lines: songPhrases(song.lines) }];
    const asked = [];
    for (let seed = 1; seed <= 20; seed++) {
      const session = startSession(phrases, { knowledge: new Map(), video: [], savedFrom: {}, reach: { costs, lesson: null } }, seed);
      asked.push(...session.cards.slice(0, 30).filter((card) => card.type !== 'line'));
    }
    expect(asked.filter((card) => card.answerPiece.uncertain)).toEqual([]);
    for (const card of asked) {
      expect(card.choices.filter((c) => isRightChoice(card, c))).toHaveLength(1);
      for (const [text, surface, id] of ENTRY) {
        if (card.line.text.includes(text) && card.answerPiece.surface === surface) expect([text, card.answerPiece.wordId]).toEqual([text, id]);
      }
      if (/いる|かける|かかる|かかった|かけて/.test(card.answerPiece.surface)) {
        const line = Object.keys(RIGHT).find((t) => card.line.text.includes(t));
        if (line) expect([line, card.answerPiece.wordId]).toEqual([line, RIGHT[line]]);
      }
    }
    expect(asked.length).toBeGreaterThanOrEqual(BASELINE * 0.8);
  });

  it('only grades いれたら when the imported line settles the meaning', async () => {
    const lines = ['このままいれたら', 'これをこのままいれたら', '猫がいる', '水を飲む'];
    getSongLyrics.mockResolvedValue(lyrics({ synced: stamped(lines) }));
    const song = await songImport.loadReelSong(await songImport.importSong(4242, new Date(2026, 11, 22)));
    const [open, clear, cat, water] = song.lines;
    const cardFor = (line) => {
      const answerPiece = line.pieces.at(-1);
      return {
        type: 'quiz', kind: 'meaning', slug: song.slug, line, key: song.slug + ':' + line.i,
        answerPiece, choices: [cat.pieces[0], answerPiece, water.pieces[0]],
      };
    };
    const ambiguous = cardFor(open);
    const resolved = cardFor(clear);
    expect(ambiguous.answerPiece.surface).toBe('いれたら');
    expect(playable(ambiguous).type).toBe('line');
    expect(ambiguous.choices.some((choice) => isRightChoice(ambiguous, choice))).toBe(false);
    expect(resolved.answerPiece).toMatchObject({ surface: 'いれたら', wordId: 146561000 });
    expect(playable(resolved).type).toBe('quiz');
    expect(resolved.choices.filter((choice) => isRightChoice(resolved, choice))).toEqual([resolved.answerPiece]);
    expect(playable({ ...resolved, choices: [ambiguous.answerPiece, ...resolved.choices.slice(1)] }).type).toBe('line');
  });

  it.each([5, 6, 7, 8, 9, 10])('refreshes format %i once with corrected words and the learner’s timing', async (format) => {
    getSongLyrics.mockResolvedValue(lyrics({ synced: stamped(['お金がいる', '橋をかける', 'このままいる', 'このままいれたら', 'あとは任せた']) }));
    const id = await songImport.importSong(4242, new Date(2026, 11, 22));
    const built = await songImport.loadReelSong(id);
    const old = built.lines.map((l) => ({ ...l, pieces: l.pieces.map((p) => ({ ...p, wordId: p.wordId && 1 })) }));
    const version = (await songImport.currentDictVersion()).replace(/^f\d+/, `f${format}`);
    await songs.setSongLines(id, JSON.stringify(old), version);
    await songs.setSongOffset(id, 700);
    await songs.setSongOffsetMarks(id, [{ fromMs: 4000, offsetMs: 900 }]);
    const spy = jest.spyOn(require('../breakdown'), 'breakDownTexts');

    const song = await songImport.loadReelSong(id);
    expect(song.lines[3].pieces.at(-1)).toMatchObject({ surface: 'いれたら', uncertain: true });
    expect(song.lines[4].pieces[0].gloss).toContain('the rest');
    expect(song.lines[2].pieces.map((p) => p.wordId)).toContain(157798099);
    expect(song.lines[2].pieces.map((p) => p.wordId)).not.toContain(130207000);
    expect(song.lines.flatMap((l) => l.pieces.map((p) => p.wordId))).toEqual(expect.arrayContaining([154664000, 220896099]));
    expect(song.offsetMs).toBe(700);
    expect(song.offsetMarks).toEqual([{ fromMs: 4000, offsetMs: 900 }]);
    expect((await songs.getSong(id)).dictVersion).toMatch(/^f12\|/);
    await songImport.loadReelSong(id);
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });

  // docs/japanese-quality.md 6
  it('corrects an old song when it is opened and leaves the learner’s words, lines and reviews as they are', async () => {
    getSongLyrics.mockResolvedValue(lyrics({ synced: stamped(['先生に聞いてください', 'お腹がすきました', 'もう結構です']) }));
    const id = await songImport.importSong(4242, new Date(2026, 11, 22));
    const built = await songImport.loadReelSong(id);
    // as format 10 had it: "to hear", asked with no doubt
    const wrong = (p) => (p.surface.startsWith('聞い') ? { ...p, gloss: 'to hear', settled: undefined } : p);
    const old = built.lines.map((l) => ({ ...l, pieces: l.pieces.map(wrong) }));
    await songs.setSongLines(id, JSON.stringify(old), (await songImport.currentDictVersion()).replace(/^f\d+/, 'f10'));
    const word = old[0].pieces.find((p) => p.surface.startsWith('聞い')).wordId;
    await songs.saveSongWord({ songId: id, wordId: word, lineText: old[0].text, startMs: 1000, endMs: 3000 }, new Date(2026, 11, 22));
    await require('../flashcards').recordFlashcardReview('word', word, 'good', { now: new Date(2026, 11, 23) });
    const learners = async () => Promise.all(['mined_sentences', 'srs_cards', 'review_log', 'my_words', 'word_list_items'].map((t) => mockDb.getAllAsync(`SELECT * FROM ${t}`)));
    const before = await learners();
    for (const rows of before) expect(rows.length).toBeGreaterThan(0);

    const song = await songImport.loadReelSong(id);
    const asked = song.lines[0].pieces.find((p) => p.wordId === word);
    expect(asked.gloss).toMatch(/^to ask/);
    expect(await learners()).toEqual(before);
  });
});

// docs/reels-n5-plan.md Q2d: the line, its breakdown and what Save takes are one entry.
describeIfBuilt('one word everywhere on a card', () => {
  const { getSongLyrics } = require('../../lrclib');
  const songImport = require('../songImport');
  const { lineBreakdown } = require('../../../utils/lineBreakdown');
  const { newWordIds } = require('../../../utils/reelsView');

  beforeAll(() => {
    mockDb = createNodeDatabase();
  });

  it.each([
    ['お金がいる', 'いる', 154664000, 'need'],
    ['橋をかける', 'かける', 220896099, 'suspend'],
    ['風邪にかかった', 'かかった', 160950099, 'contract'],
    ['あめが降っている', 'あめ', 117190000, 'rain'],
    ['段々暗くなった', '段々', 159735000, 'gradual'],
  ])('%s: %s is %s', async (text, surface, id, english) => {
    getSongLyrics.mockReset().mockResolvedValue(lyrics({ id, synced: `[00:01.00]${text}`, plain: null }));
    const song = await songImport.loadReelSong(await songImport.importSong(id, new Date(2026, 11, 22)));
    const [line] = song.lines;
    const piece = line.pieces.find((p) => p.surface === surface);
    expect([piece.wordId, !!piece.uncertain]).toEqual([id, false]);
    expect(piece.gloss).toContain(english);
    expect(newWordIds(line, () => undefined)).toContain(id);
    const block = lineBreakdown(line.pieces, null).find((b) => b.parts.map((p) => p.text).join('').startsWith(surface));
    expect(block.english.map((b) => b.text).join(' ')).toContain(english);
    const read = (parts) => parts.map((p) => p.reading ?? p.text).join('');
    expect(read(block.parts).startsWith(read(piece.furigana))).toBe(true);
  });
});
