import { spokenText } from '@/utils/subtitleText';

import type { Cue } from './types';

/**
 * Subtitle text made ready for the breakdown (docs/pc-reader.md 6.5), the same for every site and file format:
 * - a speaker label at the start of a line, （太郎）, becomes a label, not text; so do the tags after a dialogue dash,
 *   -（部員）うわぁ-（新崎）ほな, and a row that is only a bracket, （携帯電話のバイブレーター), is a sound (utils/subtitleText.ts)
 * - sound descriptions, ［拍手］ 〔笑〕 （笑） (ドアの音), and ♪ marks are left out of the breakdown but kept to show
 * - a reading in brackets right after kanji, 漢字(かんじ), becomes a reading hint (and leaves the text)
 * - line breaks inside a cue are joined (with a space only between two Latin letters or digits)
 * - readings the file gives (Netflix ruby) move with the text they are over

 */
export interface CleanLine {
  /** What the breakdown reads, and the overlay shows word by word. */
  text: string;
  /** Who speaks, when the line says so. */
  label: string | null;
  /** Sound descriptions and music marks, shown dimmed, never broken down. */
  sounds: string[];
  /** Readings the line gives for its kanji, as offsets into `text`. */
  ruby: { start: number; end: number; reading: string }[];
}

const SPEAKER = /(^|\n)[ \t　]*[（(]([^（）()\n]{1,12})[）)][ \t　]*/g;
/** Round brackets that may hold a sound written in Japanese: （笑） （拍手） （ドアの音）. */
const ROUND = /[（(]([^（）()\n]{1,10})[）)]/g;
const SOUND_WORDS = new Set(['笑', '笑い', '笑い声', '拍手', '歓声', '泣', '泣き声', '歌声', 'ため息', '溜息', '咳', '咳払い', '音楽', '悲鳴', '銃声']);
/** Japanese ending in 音 (足音, ドアの音): a sound. Not 声: （天の声） names a speaker. */
const SOUND_NOUN = /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー]{0,8}音$/u;
const isSoundWords = (inner: string) => SOUND_WORDS.has(inner.trim()) || SOUND_NOUN.test(inner.trim());
/** Square, tortoise-shell and lenticular brackets hold descriptions, not speech; so do brackets of only Latin text. */
const SOUND = /［[^］]*］|\[[^\]]*\]|〔[^〕]*〕|【[^】]*】|[（(][^（）()\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]*[）)]|[♪♫♬]+/gu;
/** Round brackets of four or more Latin words: a romaji line, not a sound (door slams). */
const ROMAJI_LINE = /^[（(]\s*\S+(?:\s+\S+){3,}\s*[）)]$/;
/** 漢字(かんじ), and the katakana readings songs and games use: 本気(マジ). */
const KANJI_READING = /([\p{Script=Han}々〆ヶ]+)[（(]([\p{Script=Hiragana}\p{Script=Katakana}ー]+)[）)]/gu;
const ALNUM = /[A-Za-z0-9]/;
const JAPANESE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

/** Text with, for each UTF-16 unit, its offset in the raw line (-1 when cleaning added it), so readings follow it. */
interface Tracked {
  text: string;
  from: number[];
}

/** Every match replaced by what `replace` returns; what is kept of the match (all of it, or its start) keeps its offsets. */
function edit(t: Tracked, pattern: RegExp, replace: (match: RegExpMatchArray) => string): Tracked {
  let text = '';
  const from: number[] = [];
  let last = 0;
  for (const match of t.text.matchAll(pattern)) {
    const at = match.index!;
    text += t.text.slice(last, at);
    from.push(...t.from.slice(last, at));
    const out = replace(match);
    text += out;
    from.push(...(match[0].startsWith(out) ? t.from.slice(at, at + out.length) : new Array<number>(out.length).fill(-1)));
    last = at + match[0].length;
  }
  text += t.text.slice(last);
  from.push(...t.from.slice(last));
  return { text, from };
}

/** A reading over raw[start, end), placed on the cleaned text; null when cleaning took or split its kanji. */
function place(t: Tracked, reading: { start: number; end: number; reading: string }) {
  const start = t.from.indexOf(reading.start);
  const end = start + reading.end - reading.start;
  if (start < 0 || end > t.text.length) return null;
  for (let i = start; i < end; i++) if (t.from[i] !== reading.start + (i - start)) return null;
  return { start, end, reading: reading.reading };
}

/**
 * `ruby`: readings the file gives (Netflix's), as offsets into `raw`; they come out on the cleaned text with the ones
 * from brackets, and are dropped with a label or sound they were in.
 */
export function cleanLine(raw: string, ruby: Cue['ruby'] = []): CleanLine {
  const sounds: string[] = [];
  // Offsets are UTF-16 units, as everywhere else (not code points).
  let t: Tracked = { text: raw, from: Array.from({ length: raw.length }, (_, i) => i) };
  // Sounds written in Japanese go first, wherever they are: （笑） at the start is not a speaker called 笑.
  t = edit(t, ROUND, (match) => {
    if (!isSoundWords(match[1])) return match[0];
    sounds.push(match[0]);
    return '';
  });
  // Speaker tags after a dialogue dash and rows of nothing but a bracket (utils/subtitleText.ts, breakdown.md 7.6.5).
  const spoken = spokenText(t.text);
  if (spoken.text !== t.text) {
    const kept = t.from;
    t = { text: spoken.text, from: spoken.from.map((at) => kept[at]) };
    sounds.push(...spoken.captions);
  }
  let label: string | null = spoken.tags.length > 0 ? spoken.tags.join('・') : null;
  // Only at the start of a row: （おかあさん） right after kanji is a reading, but a row that opens with brackets names
  // its speaker (closed captions give each row its own, and a sound taken out above can leave the label on row 2). A
  // name has Japanese in it; (door slams) is a description. The first speaker is the line's label.
  t = edit(t, SPEAKER, (match) => {
    if (!JAPANESE.test(match[2])) return match[0];
    label ??= match[2].trim();
    return match[1];
  });
  // Some videos put the line's romaji in round brackets before it: (Fureru kokoro ...) 触れる心. A sound is a few words;
  // a longer Latin bracket beside Japanese text is a transliteration, which would only crowd the line.
  const hasJapanese = JAPANESE.test(t.text.replace(SOUND, ''));
  t = edit(t, SOUND, ([match]) => {
    if (hasJapanese && ROMAJI_LINE.test(match)) return '';
    sounds.push(match);
    return '';
  });
  // Line breaks joined: Japanese has no spaces between words.
  t = edit(t, LINE_BREAK, (match) => {
    const at = match.index!;
    const before = t.text[at - 1];
    const after = t.text[at + match[0].length];
    return before && after && ALNUM.test(before) && ALNUM.test(after) ? ' ' : '';
  });
  t = edit(t, EDGE_SPACE, () => '');
  // Readings after kanji: the text keeps the kanji, the reading becomes a hint over them.
  const readings: { start: number; end: number; reading: string }[] = [...(ruby ?? [])];
  t = edit(t, KANJI_READING, (match) => {
    const at = match.index!;
    readings.push({ start: t.from[at], end: t.from[at + match[1].length - 1] + 1, reading: match[2] });
    return match[1];
  });
  const placed = readings
    .map((r) => place(t, r))
    .filter((r): r is CleanLine['ruby'][number] => r !== null)
    .sort((a, b) => a.start - b.start)
    // Two readings over the same kanji (the file's and a bracket's): the first kept.
    .filter((r, i, all) => i === 0 || r.start >= all[i - 1].end);
  return { text: t.text, label, sounds, ruby: placed };
}

/** A line break with the spaces around it, and the spaces at either end of the line. */
const LINE_BREAK = /\s*\n\s*/g;
const EDGE_SPACE = /^\s+|\s+$/g;

/** A track's cues with their text cleaned (and the label, sounds and readings kept beside it). */
export function cleanCues(cues: readonly Cue[]): (Cue & { clean: CleanLine })[] {
  return cues.map((cue) => {
    const clean = cleanLine(cue.text, cue.ruby);
    return { startMs: cue.startMs, endMs: cue.endMs, text: clean.text, ...(clean.ruby.length > 0 ? { ruby: clean.ruby } : {}), clean };
  });
}
