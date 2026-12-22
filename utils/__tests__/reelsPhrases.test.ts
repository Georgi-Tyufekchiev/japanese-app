import type { FeedLine, SongPiece } from '../reelsFeed';
import { buildFeed, lineSpan } from '../reelsFeed';
import { reelClip } from '../reelsPlay';
import { ENOUGH, endsOpen, mostlyEnglish, phraseTranslation, songPhrases } from '../reelsPhrases';
import { startLineByIndex } from '../reelsStart';
import { pieceWindows } from '../reelsView';
import { hasJapanese, normaliseRepeat } from '../songLines';

// Invented lines only. Pieces are written as "月/が/出た": a particle is grammar, the rest are words.

const PARTICLES = new Set(['が', 'を', 'に', 'へ', 'の', 'は', 'と', 'よ', 'ね']);
const ids = new Map<string, number>();
const idOf = (s: string) => ids.get(s) ?? (ids.set(s, ids.size + 1), ids.size);
const toPiece = (s: string): SongPiece => {
  const word = !PARTICLES.has(s) && hasJapanese(s);
  return { surface: s, reading: null, kind: word ? 'word' : PARTICLES.has(s) ? 'grammar' : 'unknown', wordId: word ? idOf(s) : null, gloss: word ? `gloss ${s}` : null, furigana: [{ text: s, reading: null }] };
};
function song(specs: string[], ms = 3000): FeedLine[] {
  const first = new Map<string, number>();
  const texts = specs.map((s) => s.replaceAll('/', ''));
  return specs.map((spec, i) => {
    const key = normaliseRepeat(texts[i]);
    if (!first.has(key)) first.set(key, i);
    const jp = hasJapanese(texts[i]);
    return { i, tMs: i * ms, text: texts[i], jp, repeat: 1, firstIndex: first.get(key) as number, pieces: jp ? spec.split('/').map(toPiece) : [] };
  });
}
/** Six whole phrases, so that a song has enough and its weak lines stay out. */
const WHOLE = ['月/が/出た/よ', '海/へ/行こう', '犬/が/走る', '花/が/咲いた', '星/を/見た', '雨/が/降った'];
const cardTexts = (lines: FeedLine[]) => lines.filter((l) => l.jp && !l.weak).map((l) => l.text);

describe('whole phrases instead of lines', () => {
  it('joins a line that stops at a particle with the next one', () => {
    const phrases = songPhrases(song([...WHOLE, '小さな/舟/が', '夜/の/海/を', '渡る/よ']));
    const joined = phrases.find((l) => l.i === 6) as FeedLine;
    expect(joined).toMatchObject({ text: '小さな舟が 夜の海を 渡るよ', until: 8 });
    expect(joined.pieces.map((p) => p.surface).join('')).toBe('小さな舟が 夜の海を 渡るよ');
    expect(joined.parts?.map((p) => p.pieces).reduce((a, b) => a + b)).toBe(joined.pieces.length);
  });

  it('does not run on for ever, over a break in the singing, or into English', () => {
    expect(songPhrases(song(['夜/に', '海/に', '山/に', '空/に', '川/に']))[0].until).toBe(2);
    expect(songPhrases(song(['小さな/舟/が', '夜/を/渡る'], 10_000))[0].until).toBeUndefined();
    expect(songPhrases(song(['小さな/舟/が', 'Sailing all night']))[0].until).toBeUndefined();
  });

  it('joins two lines the translator read as one sentence', () => {
    const lines = song(['昨日/見た', '夢/思い出す']);
    expect(songPhrases(lines)[0].until).toBeUndefined();
    expect(songPhrases(lines, { 0: 'I recall the dream I saw', 1: 'I recall the dream I saw' })[0].until).toBe(1);
  });

  it('gives no card to English with a Japanese word in it, or to what is still cut off', () => {
    const phrases = songPhrases(song([...WHOLE, 'You are my 太陽', 'Sailing away', '小さな/舟/が', 'All night']));
    expect(cardTexts(phrases)).toEqual(WHOLE.map((s) => s.replaceAll('/', '')));
    // they stay in the list: a saved word may be in one
    expect(phrases.filter((l) => l.weak).map((l) => l.text)).toEqual(['You are my 太陽', '小さな舟が']);
  });

  it('a song of few whole phrases shows its lesser ones, English ones only when there is nothing else', () => {
    expect(WHOLE.length).toBe(ENOUGH);
    expect(cardTexts(songPhrases(song(['月/が/出た', 'Oh', '小さな/舟/が', 'Oh yeah', 'You are my 太陽'])))).toEqual(['月が出た', '小さな舟が']);
    expect(cardTexts(songPhrases(song(['You are my 太陽', 'Baby'])))).toEqual(['You are my 太陽']);
  });

  it('the same phrase sung again is one group', () => {
    const phrases = songPhrases(song(['小さな/舟/が', '海/を/渡る', '月/が/出た', '小さな/舟/が', '海/を/渡る']));
    expect(phrases.map((l) => [l.i, l.firstIndex, l.repeat])).toEqual([[0, 0, 2], [2, 2, 1], [3, 0, 2]]);
  });

  it('knows an open end from a closed one, and English from Japanese', () => {
    const [open, closed, asked] = song(['舟/が', '舟/が/出た', '舟/が？']);
    expect([open, closed].map(endsOpen)).toEqual([true, false]);
    expect(endsOpen(asked)).toBe(false);
    expect(['You are my 太陽', 'Baby 好き', '夜空に浮かんだ my boat', '夜空に浮かんだ舟'].map(mostlyEnglish)).toEqual([true, true, false, false]);
  });
});

describe('a phrase of several lines plays as one', () => {
  const lines = song(['小さな/舟/が', '海/を/渡る', '月/が/出た']);
  const [phrase] = songPhrases(lines);

  it('its clip runs over all of them', () => {
    expect(lineSpan(lines, 0, phrase.until)).toEqual({ startMs: 0, endMs: 6000 });
    expect(reelClip(lines, 0, 1000, 10, null, phrase.until)).toMatchObject({ startMs: 400, endMs: 7300 });
  });

  it('each line brightens in its own time', () => {
    const windows = pieceWindows(phrase.pieces, [{ pieces: 3, ms: 1000 }, { pieces: 4, ms: 3000 }]);
    expect(windows).toHaveLength(phrase.pieces.length);
    expect(windows[2].end).toBeCloseTo(0.25);
    expect(windows[3].start).toBeCloseTo(0.25);
    expect(windows[6].end).toBeCloseTo(1);
  });

  it('a kanji takes the time of its reading', () => {
    const kokoro = { surface: '心', furigana: [{ text: '心', reading: 'こころ' }] };
    expect(pieceWindows([kokoro, { surface: 'が' }])[0].end).toBeCloseTo(0.75);
  });

  it('shows the English of its lines, a sentence over both only once', () => {
    expect(phraseTranslation(phrase, { 0: 'A small boat', 1: 'crosses the sea' })).toBe('A small boat crosses the sea');
    expect(phraseTranslation(phrase, { 0: 'A small boat', 1: 'The sea it crosses' })).toBe('A small boat / The sea it crosses');
    expect(phraseTranslation(phrase, { 0: 'A small boat,', 1: 'The sea' })).toBe('A small boat, The sea');
    expect(phraseTranslation(phrase, { 0: 'A small boat crosses', 1: 'A small boat crosses' })).toBe('A small boat crosses');
    expect(phraseTranslation(phrase, { 2: 'The moon' })).toBeNull();
    // half of it would pass for the whole
    expect(phraseTranslation(phrase, { 0: 'A small boat' })).toBeNull();
    expect(phraseTranslation(phrase, undefined)).toBeNull();
  });

  it('is found by any of its lines', () => {
    expect(startLineByIndex(songPhrases(lines), 1)?.i).toBe(0);
  });
});

describe('the order', () => {
  const none = new Map<number, 'known'>();
  it('weak lines never come, and lines without their English come last', () => {
    const lines = songPhrases(song([...WHOLE, 'You are my 太陽']), Object.fromEntries(WHOLE.slice(1).map((_, n) => [n + 1, `English ${n}`])));
    const cards = buildFeed([{ slug: 'a', lines }], none, { count: 6 });
    expect(cards.some((c) => c.line.weak)).toBe(false);
    expect(cards.filter((c) => c.type === 'line').at(-1)?.line.i).toBe(0);
  });

  it('mixes the songs, and another one may open the feed', () => {
    const songs = ['a', 'b', 'c'].map((slug) => ({ slug, lines: songPhrases(song(WHOLE)) }));
    const feeds = [1, 2, 3, 4, 5, 6].map((seed) => buildFeed(songs, none, { count: 9, seed }).map((c) => c.slug));
    for (const f of feeds) expect(f.filter((slug, n) => n > 0 && slug === f[n - 1]).length).toBeLessThanOrEqual(2);
    expect(new Set(feeds.map((f) => f[0])).size).toBeGreaterThan(1);
  });

  it('a short song of eight phrases still asks and plays', () => {
    const lines = songPhrases(song([...WHOLE, '小さな/舟/が', '夜/を/渡る', '朝/が/来た']));
    const types = buildFeed([{ slug: 'a', lines }], none, { count: 30, video: ['a'] }).map((c) => c.type);
    expect(types.filter((t) => t === 'quiz').length).toBeGreaterThan(3);
  });
});
