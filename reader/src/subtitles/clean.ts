import type { Cue } from './types';

/**
 * Subtitle text made ready for the breakdown (docs/pc-reader.md 6.5), the same for every site and file format:
 * - a speaker label at the start of a line, （太郎）, becomes a label, not text
 * - sound descriptions, ［拍手］ 〔笑〕 （笑） (ドアの音), and ♪ marks are left out of the breakdown but kept to show
 * - a reading in brackets right after kanji, 漢字(かんじ), becomes a reading hint (and leaves the text)
 * - line breaks inside a cue are joined (with a space only between two Latin letters or digits)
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

const SPEAKER = /^[（(]([^（）()\n]{1,12})[）)]\s*/;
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

export function cleanLine(raw: string): CleanLine {
  const sounds: string[] = [];
  // Sounds written in Japanese go first, wherever they are: （笑） at the start is not a speaker called 笑.
  let text = raw.replace(ROUND, (match, inner: string) => {
    if (!isSoundWords(inner)) return match;
    sounds.push(match);
    return '';
  });
  let label: string | null = null;
  const speaker = SPEAKER.exec(text);
  // Only at the start: （おかあさん） right after kanji is a reading, but a line that opens with brackets names its
  // speaker. A name has Japanese in it; (door slams) is a description.
  if (speaker && JAPANESE.test(speaker[1])) {
    label = speaker[1].trim();
    text = text.slice(speaker[0].length);
  }
  // Some videos put the line's romaji in round brackets before it: (Fureru kokoro ...) 触れる心. A sound is a few words;
  // a longer Latin bracket beside Japanese text is a transliteration, which would only crowd the line.
  const hasJapanese = JAPANESE.test(text.replace(SOUND, ''));
  text = text.replace(SOUND, (match) => {
    if (hasJapanese && ROMAJI_LINE.test(match)) return '';
    sounds.push(match);
    return '';
  });
  // Line breaks joined: Japanese has no spaces between words.
  text = text
    .split('\n')
    .map((part) => part.trim())
    .filter(Boolean)
    .reduce((joined, part) => (joined && ALNUM.test(joined.at(-1)!) && ALNUM.test(part[0]) ? `${joined} ${part}` : joined + part), '');
  // Readings after kanji: the text keeps the kanji, the reading becomes a hint over them.
  const ruby: CleanLine['ruby'] = [];
  let out = '';
  let last = 0;
  for (const match of text.matchAll(KANJI_READING)) {
    out += text.slice(last, match.index);
    ruby.push({ start: out.length, end: out.length + match[1].length, reading: match[2] });
    out += match[1];
    last = match.index + match[0].length;
  }
  out += text.slice(last);
  return { text: out.trim(), label, sounds, ruby };
}

/** A track's cues with their text cleaned (and the label, sounds and readings kept beside it). */
export function cleanCues(cues: readonly Cue[]): (Cue & { clean: CleanLine })[] {
  return cues.map((cue) => {
    const clean = cleanLine(cue.text);
    return { ...cue, text: clean.text, ruby: clean.ruby.length > 0 ? clean.ruby : cue.ruby, clean };
  });
}
