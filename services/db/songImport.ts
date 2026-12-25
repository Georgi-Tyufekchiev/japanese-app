import { getSongLyrics } from '@/services/lrclib';
import type { Word } from '@/types/kanji';
import { oddlyUsed } from '@/utils/companions';
import { meaningIsPlain } from '@/utils/everydaySense';
import { meansAlike } from '@/utils/glossLikeness';
import { GRAMMAR_BY_TEXT } from '@/utils/grammar';
import { findPattern, patternsInLine } from '@/utils/grammarPatterns';
import type { FeedLine, FeedSong, FuriganaPart, SongPiece, WordOption } from '@/utils/reelsFeed';
import type { OffsetMark } from '@/utils/songTiming';
import { lrcOffsetMs } from '@/utils/lrc';
import { shortGloss } from '@/utils/fittingGloss';
import { labelKey } from '@/utils/learningEvidence';
import { contextMeaning } from '@/utils/songContext';
import { sungMeaning } from '@/utils/songSenses';
import { songLinesFromLrc, type SongLine } from '@/utils/songLines';
import { timedByStarter } from '@/utils/songStarter';
import { surfaceFurigana, type Piece, type WordMatch } from '@/utils/sentence';

import { loadStarter } from '../songStarter';
import { breakDownTexts } from './breakdown';
import { getDatabaseInfo } from './queries';
import { SET_PHRASE_PIECES, withSetPhrases, type SetPhrase } from './setPhrases';
import { correctedPieces } from './songWords';
import { addSong, getSong, listSongs, setSongLines, setSongOffset, setSongOffsetMarks, setSongTimed, type Song } from './songs';

/**
 * From an LRCLIB pick to a song the reels can play (docs/songs.md 11.3). `importSong` fetches the lyrics, makes the
 * lines, breaks the Japanese ones down once each and stores them; `loadReelSong` gives the song in the shape
 * `buildFeed` takes, and makes the breakdown again when `dict.db` was rebuilt, so old songs get better with the
 * dictionary. LRCLIB errors (`LrclibError`) pass through untouched.
 */

export type SongImportErrorCode = 'no-lyrics';

/** The song has no lyrics we can use (an instrumental, or nothing LRCLIB can give): nothing is stored. */
export class SongImportError extends Error {
  readonly code: SongImportErrorCode;
  constructor(code: SongImportErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'SongImportError';
    this.code = code;
  }
}

/** Bump when the way pieces are made from a breakdown changes: stored lines are then made again. */
const LINES_FORMAT = 13;
/** Until this format the lines followed the file's `[offset:…]` tag. */
const OFFSET_FOLLOWED_UNTIL = 2;
/** What identifies the built dictionary: its schema, its build time (`dict.meta`) and the format of the stored pieces. */
export async function currentDictVersion(): Promise<string> {
  const info = await getDatabaseInfo();
  return `f${LINES_FORMAT}|${info.schema_version ?? '?'}|${info.built_at ?? '?'}`;
}

const wordGloss = (word: Word): string => shortGloss(word.senses[0]?.glosses ?? [word.meaning]);

/** One breakdown piece as the reels use it; the reading is the furigana joined (null when no kanji has one). */
export function toSongPiece(piece: Piece, pieces: readonly Piece[] = [piece]): SongPiece {
  if (piece.kind === 'punctuation') {
    return { surface: piece.text, reading: null, kind: 'punct', wordId: null, gloss: null, furigana: [{ text: piece.text, reading: null }] };
  }
  const furigana = piece.furigana.map((s) => ({ text: s.text, reading: s.reading || null }));
  const at = pieces.indexOf(piece);
  const sung = sungMeaning(pieces, at);
  const context = contextMeaning(pieces, at);
  // 田中: shown as a name, never asked
  const own = piece.kind === 'unknown' ? (piece.name ? 'name' : null) : piece.kind === 'grammar' ? piece.grammar.meaning : (context?.text ?? sung?.text ?? null);
  const made: SongPiece = {
    surface: piece.text,
    reading: readingOf(furigana),
    kind: piece.kind,
    wordId: piece.kind === 'word' ? piece.match.word.id : null,
    gloss: own ? shortGloss([own]) : null,
    furigana,
  };
  if (piece.kind === 'grammar') made.grammarKind = piece.grammar.kind;
  if (sung?.settled || context?.text || context?.ruled) made.settled = true;
  if (piece.kind === 'word' && !made.settled && (!meaningIsPlain(piece.match.word) || oddlyUsed(pieces, at))) made.open = true;
  if (piece.kind === 'word' && piece.doubted) {
    delete made.settled;
    made.open = true;
  }
  if (context?.doubt) {
    made.uncertain = true;
    if (context.options.length > 1) made.options = context.options.map((m) => optionOf(m, piece.text));
  }
  // a meaning that is settled says nothing about where the word begins; the words around it, naming it, do
  if (piece.kind === 'word' && piece.contested && !context?.named) Object.assign(made, { uncertain: true, contested: true });
  if (context?.unnamed) Object.assign(made, { wordId: null, gloss: null });
  else if (piece.kind === 'word') {
    const { word, steps } = piece.match;
    if (word.conjugation && /^(v|adj)/.test(word.conjugation)) made.predicate = true;
    if (word.senses[0]?.pos.includes('vt') && !word.senses[0].pos.includes('vi')) made.done = true;
    if (/^adv/.test(word.senses[0]?.pos[0] ?? '')) made.adverb = true;
    if (steps.length > 0) {
      made.form = steps.join(' · ');
      // a word sung in kana keeps its dictionary form in kana
      made.base = KANJI.test(piece.text) ? surfaceBase(word) : [{ text: word.reading, reading: null }];
    }
  }
  return made;
}

const KANJI = /\p{Script=Han}/u;

const readingOf = (furigana: readonly FuriganaPart[]): string | null =>
  furigana.some((s) => s.reading) ? furigana.map((s) => s.reading ?? s.text).join('') : null;

/** One of the words a doubtful piece may be, as it would stand in the line. */
function optionOf({ word }: WordMatch, text: string): WordOption {
  const furigana = surfaceFurigana(word, text).map((s) => ({ text: s.text, reading: s.reading || null }));
  return { wordId: word.id, reading: readingOf(furigana), gloss: wordGloss(word), base: surfaceBase(word), furigana };
}

/** The dictionary form with its furigana, as the word has it. */
function surfaceBase(word: Word): FuriganaPart[] {
  if (word.furigana.length === 0) return [{ text: word.word, reading: null }];
  return word.furigana.map((s) => ({ text: s.text, reading: s.reading || null }));
}

/** A line's pieces, with the grammar patterns and set phrases found in it marked on the pieces they are at. */
export function toSongPieces(pieces: readonly Piece[], phrases: readonly SetPhrase[] = []): SongPiece[] {
  const made = pieces.map((piece) => toSongPiece(piece, pieces));
  for (const pattern of patternsInLine(pieces)) {
    for (const at of findPattern(pattern, pieces)) (made[at].patterns ??= []).push(pattern.id);
  }
  made.forEach((piece, i) => casual(made, piece, i));
  made.forEach((piece, i) => explaining(made, piece, i));
  for (const { first, word, steps } of phrases) {
    const gloss = wordGloss(word);
    // 手 in 手に入れる is no hand, 夢 in 夢を見る is a dream
    for (const at of [first, first + SET_PHRASE_PIECES - 1]) if (!made[at].settled && !meansAlike(made[at].gloss, word.senses[0]?.glosses.join('; '))) made[at].open = true;
    if (gloss) made[first].phrase = { size: SET_PHRASE_PIECES, base: surfaceBase(word), gloss, ...(steps.length > 0 ? { form: steps.join(' · ') } : {}) };
  }
  return made;
}

const IS = GRAMMAR_BY_TEXT.get('だ')?.meaning ?? null;
const BY = GRAMMAR_BY_TEXT.get('で')?.meaning ?? null;
const MUSE = GRAMMAR_BY_TEXT.get('ね')?.meaning ?? null;
/** The step な of a describing word is named so too (`utils/deinflect.ts`). */
const BEFORE_NOUN = 'before a noun';
const LATIN = /^[A-Za-z]/;
const DO_NOT = "don't … / without …";
/** な after these is the singer's "…, isn't it": 聞きたいな, 切ないな, しちゃうな. Else after a plain verb it is "don't". */
const MUSED = /(?:Want to|Negative|Past|ちゃう)/;

/**
 * な and じゃ, which the breakdown takes for the words な "don't" and じゃ "be; is" (docs/songs.md 11.10): な joins to a noun
 * (モノクロな世界), is the だ of なの and なんだ, or is said to oneself; じゃ is で with the は of では.
 */
function casual(made: SongPiece[], piece: SongPiece, i: number): void {
  if (piece.kind !== 'word') return;
  const [before, after] = [made[i - 1], made[i + 1]];
  const as = (gloss: string | null, kind: SongPiece['grammarKind']) => {
    if (!gloss) return;
    Object.assign(piece, { kind: 'grammar', wordId: null, gloss, grammarKind: kind });
    delete piece.uncertain;
    delete piece.contested;
    delete piece.open;
    delete piece.options;
  };
  if (piece.surface === 'じゃ') as(BY, 'particle');
  if (piece.surface !== 'な') return;
  // し過ぎな毎日: too much, before a noun; 行きな alone is a command
  if (/過ぎ$|すぎ$/.test(before?.surface ?? '') && after?.kind === 'word') return as(BEFORE_NOUN, 'ending');
  if (before?.predicate && !(before.surface.endsWith('な') || /^(?:の|ん)/.test(after?.surface ?? ''))) {
    if (MUSED.test(before.form ?? '') || before.surface.endsWith('い')) as(MUSE, 'particle');
    return;
  }
  if (/^(?:の|ん)/.test(after?.surface ?? '')) as(IS, 'copula');
  else if (after && (after.kind !== 'punct' || LATIN.test(made[i + 2]?.surface ?? ''))) as(BEFORE_NOUN, 'ending');
  else as(MUSE, 'particle');
}

/**
 * なの, なのよ, 行くの at the end of a line is the casual んです (the n-desu refresher: casual 〜んだ / 〜の), not the
 * の that links two nouns; and the な of 好きなんだ or 好きなの is not the な "before a noun". The で of 見ないで is no place.
 */
function explaining(made: SongPiece[], piece: SongPiece, i: number): void {
  if (piece.kind !== 'grammar') return;
  const before = made[i - 1];
  if (!before) return;
  // 見ないで: the で of a request or of "without", not the で of a place
  if (piece.surface === 'で' && before.predicate && /(?:^| · )Negative$/.test(before.form ?? '') && before.surface.endsWith('ない')) {
    piece.gloss = DO_NOT;
    piece.grammarKind = 'ending';
    if (piece.patterns) piece.patterns = piece.patterns.filter((id) => id !== 'de-place');
    return;
  }
  const last = made.slice(i + 1).every((p) => p.kind === 'punct' || p.surface === 'よ' || p.surface === 'ね');
  const guessed = /^(?:だろう|でしょ)/.test(made[i + 1]?.surface ?? '');
  const final = piece.surface === 'の' && (last || guessed) && (before.surface === 'な' || !!before.predicate) && !piece.patterns?.includes('no-question');
  if (final) {
    piece.patterns = ['n-desu'];
    piece.gloss = 'explanation (plain)';
    piece.grammarKind = 'ending';
  }
  if ((final || piece.surface === 'んだ') && before.kind === 'word' && before.surface.endsWith('な')) {
    delete before.form;
    delete before.base;
    delete before.patterns;
  }
}

/** The lines of an LRC (or plain) text with their pieces; the Japanese lines are broken down in one call, repeats once. */
async function buildLines(source: string, durationSec: number): Promise<FeedLine[]> {
  return withPieces(linesOrNone(source, durationSec));
}

/**
 * Which of the song's words may be said with the same English, in any of their dictionary senses (送る and 取る "to take"), or
 * with a part of it (この "this" beside 今度 "this time"): `SongPiece.near`. Kept as ids, as only the song's own words are ever
 * choices beside each other.
 */
const inWords = (text: string): string[] => (text.match(/[a-z][a-z']*/g) ?? []).filter((w) => !/^(?:be|do|of|to|a|an|the)$/.test(w));
function markNear(made: readonly SongPiece[], broken: readonly Piece[]): void {
  const wanted = new Set(made.flatMap((p) => (p.kind === 'word' && p.wordId != null ? [p.wordId] : [])));
  const glosses = new Map<number, { keys: Set<string>; label: string[]; parts: string[] }>();
  for (const piece of broken) {
    if (piece.kind !== 'word') continue;
    for (const { word } of [piece.match, ...piece.alternatives]) {
      if (!wanted.has(word.id) || glosses.has(word.id)) continue;
      const keys = new Set(word.senses.flatMap((s) => s.glosses.map(labelKey)).filter(Boolean));
      glosses.set(word.id, { keys, label: inWords(labelKey(word.senses[0]?.glosses[0])), parts: [...keys].flatMap(inWords) });
    }
  }
  const saidBy = new Map<string, Set<number>>();
  const says = (key: string, id: number) => saidBy.set(key, (saidBy.get(key) ?? new Set()).add(id));
  for (const [id, { keys, label }] of glosses) {
    for (const k of keys) says(`=${k}`, id);
    // one word only: "this", "front"; a longer label is hardly ever inside another meaning
    if (label.length === 1) says(label[0], id);
  }
  const near = new Map<number, number[]>();
  for (const [id, { keys, parts }] of glosses) {
    const found = new Set([...[...keys].map((k) => `=${k}`), ...parts].flatMap((key) => [...(saidBy.get(key) ?? [])]));
    found.delete(id);
    if (found.size > 0) near.set(id, [...found].sort((a, b) => a - b));
  }
  for (const piece of made) if (piece.wordId != null && near.has(piece.wordId)) piece.near = near.get(piece.wordId);
}

async function withPieces(lines: readonly SongLine[]): Promise<FeedLine[]> {
  const texts = [...new Set(lines.filter((l) => l.jp).map((l) => l.text))];
  const byText = new Map<string, SongPiece[]>();
  if (texts.length > 0) {
    const broken = await withSetPhrases(await correctedPieces(await breakDownTexts(texts)));
    texts.forEach((text, n) => byText.set(text, toSongPieces(broken[n].pieces, broken[n].phrases)));
    markNear([...byText.values()].flat(), broken.flatMap((b) => b.pieces));
  }
  return lines.map((line) => ({ ...line, pieces: line.jp ? (byText.get(line.text) ?? []) : [] }));
}

/** Lines of a source text, or [] when it has none (a `LyricsError` is "no lines"). */
function linesOrNone(source: string | null, durationSec: number): SongLine[] {
  if (!source) return [];
  try {
    return songLinesFromLrc(source, durationSec > 0 ? durationSec * 1000 : undefined);
  } catch {
    return [];
  }
}

/**
 * Adds the LRCLIB song with its lyrics and broken-down lines, and returns its id. A song added before is returned as it
 * is, with no fetch. Synced lyrics are preferred; plain ones stand in. Throws `SongImportError('no-lyrics')` (nothing
 * stored) for an instrumental or a song without usable lyrics, and `LrclibError` for the network.
 */
export async function importSong(lrclibId: number, now: Date = new Date()): Promise<number> {
  const existing = (await listSongs()).find((s) => s.lrclibId === lrclibId);
  if (existing) return existing.id;

  const lyrics = await getSongLyrics(lrclibId);
  const candidates = [
    { source: lyrics.synced, synced: true },
    { source: lyrics.plain, synced: false },
  ];
  let picked = candidates.find((c) => linesOrNone(c.source, lyrics.durationSec).length > 0);
  const timed = picked?.source && !picked.synced ? timedByStarter(loadStarter(), lrclibId, picked.source) : null;
  if (timed) picked = { source: timed, synced: true };
  if (!picked || !picked.source) throw new SongImportError('no-lyrics');

  const lines = await withPieces(linesOrNone(picked.source, lyrics.durationSec));
  const version = await currentDictVersion();
  const id = await addSong(
    { lrclibId, artist: lyrics.artist, title: lyrics.title, durationSec: lyrics.durationSec, synced: picked.synced, lrc: picked.source },
    now,
  );
  await setSongLines(id, JSON.stringify(lines), version);
  return id;
}

/** A song as the reels take it: `buildFeed`'s song (the slug is the song's id) plus what the screens need. */
export interface ReelSong extends FeedSong {
  songId: number;
  artist: string;
  title: string;
  durationSec: number;
  synced: boolean;
  videoId: string | null;
  /** The learner's stored offset; null: never set. */
  offsetMs: number | null;
  /** Other shifts from some line on (`utils/songTiming.ts`). */
  offsetMarks?: readonly OffsetMark[];
  listId: number | null;
  lines: readonly FeedLine[];
}

function parseStoredLines(json: string | null): FeedLine[] | null {
  if (!json) return null;
  try {
    const value: unknown = JSON.parse(json);
    if (!Array.isArray(value)) return null;
    const ok = value.every(
      (l) => typeof l === 'object' && l !== null && typeof l.i === 'number' && typeof l.text === 'string' && typeof l.jp === 'boolean' && Array.isArray(l.pieces),
    );
    return ok ? (value as FeedLine[]) : null;
  } catch {
    return null;
  }
}

/**
 * Lines made while the `[offset:…]` tag was followed stood that much off. A timing the learner set for them made up for it,
 * so it moves the other way: what they hear stays where they put it.
 */
async function withoutTagOffset(song: Song): Promise<Song> {
  const format = Number(/^f(\d+)\|/.exec(song.dictVersion ?? '')?.[1] ?? 0);
  const tagMs = song.lrc && song.synced && song.linesJson && format <= OFFSET_FOLLOWED_UNTIL ? lrcOffsetMs(song.lrc) : 0;
  if (tagMs === 0) return song;
  const offsetMs = song.offsetMs === null ? null : song.offsetMs - tagMs;
  const offsetMarks = song.offsetMarks.map((m) => ({ fromMs: m.fromMs + tagMs, offsetMs: m.offsetMs - tagMs }));
  if (offsetMs !== null) await setSongOffset(song.id, offsetMs);
  if (offsetMarks.length > 0) await setSongOffsetMarks(song.id, offsetMarks);
  return { ...song, offsetMs, offsetMarks };
}

const toReelSong = (song: Song, lines: readonly FeedLine[]): ReelSong => ({
  slug: String(song.id),
  songId: song.id,
  artist: song.artist,
  title: song.title,
  durationSec: song.durationSec,
  synced: song.synced,
  videoId: song.videoId,
  offsetMs: song.offsetMs,
  offsetMarks: song.offsetMarks,
  listId: song.listId,
  lines,
});

/**
 * The song for `buildFeed`, or null when there is no such song. Its broken-down lines are made again (and stored) when
 * they were made under another dictionary version, or are missing.
 */
export async function loadReelSong(songId: number): Promise<ReelSong | null> {
  const song = await getSong(songId);
  if (!song) return null;
  // Lines without times are looked up in the starter list first.
  const lines = song.synced || !song.lrc ? await storedLines(song) : null;
  return lines ? toReelSong(song, lines) : inTurn(songId);
}

const storedLines = async (song: Song): Promise<FeedLine[] | null> => (song.dictVersion === (await currentDictVersion()) ? parseStoredLines(song.linesJson) : null);

/**
 * Making a song's lines holds the phone for a moment, and after an update every song needs it while a screen asks for all of
 * them. So they are made one at a time, with room for a touch in between, and never the same song twice at once. A song
 * asked for again while it waits goes first: it is the one that was tapped.
 */
const waiting: { songId: number; make: () => Promise<void> }[] = [];
const making = new Map<number, Promise<ReelSong | null>>();
let turning = false;

function inTurn(songId: number): Promise<ReelSong | null> {
  const going = making.get(songId);
  if (going) {
    const at = waiting.findIndex((w) => w.songId === songId);
    if (at > 0) waiting.unshift(...waiting.splice(at, 1));
    return going;
  }
  const made = new Promise<ReelSong | null>((resolve, reject) => {
    waiting.push({ songId, make: () => makeReelSong(songId).then(resolve, reject) });
  }).finally(() => making.delete(songId));
  making.set(songId, made);
  if (!turning) void takeTurns();
  return made;
}

async function takeTurns(): Promise<void> {
  turning = true;
  for (let next = waiting.shift(); next; next = waiting.shift()) {
    await next.make();
    if (waiting.length > 0) await new Promise((resolve) => setTimeout(resolve, 0));
  }
  turning = false;
}

async function makeReelSong(songId: number): Promise<ReelSong | null> {
  let song = await getSong(songId);
  if (!song) return null;
  // Added before the starter list had its times.
  const timed = !song.synced && song.lrc ? timedByStarter(loadStarter(), song.lrclibId, song.lrc) : null;
  if (timed) {
    await setSongTimed(song.id, timed);
    song = { ...song, lrc: timed, synced: true, linesJson: null };
  }
  const version = await currentDictVersion();
  let lines = song.dictVersion === version ? parseStoredLines(song.linesJson) : null;
  if (!lines) {
    lines = song.lrc ? await buildLines(song.lrc, song.durationSec) : [];
    song = await withoutTagOffset(song);
    if (song.lrc) await setSongLines(song.id, JSON.stringify(lines), version);
  }
  return toReelSong(song, lines);
}
