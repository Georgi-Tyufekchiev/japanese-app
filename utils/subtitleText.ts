/**
 * What is spoken in a subtitle cue (docs/breakdown.md 7.6.5). Pure, shared code.
 *
 * Dialogue cues name the speaker in round brackets after a dash, `-（部員）うわぁ-（新崎）ほな`, and describe sounds in a
 * bracket on a row of their own, `（携帯電話のバイブレーター）`. Neither is speech: 秋紀 would be read as 秋 + 紀, and
 * the sound's words as a sentence. Only brackets holding Japanese count (a Latin one, `(door slams)`, is the reader's
 * cleaning's business); 〈…〉 is text on a screen or a phone and is spoken, so it stays.
 */

export interface SpokenText {
  /** The cue without speaker tags and caption rows, dashes and everything else as written. */
  text: string;
  /** For each UTF-16 unit of `text`, its offset in the raw text (so readings over the text can follow). */
  from: number[];
  /** The text split at each dash that opened a tagged part, and at line breaks; dashes and spaces off. */
  parts: string[];
  /** The speakers named, in order, once each: 部員, 新崎. */
  tags: string[];
  /** The rows, and the brackets, taken out because they describe a sound or name a speaker: （携帯電話のバイブレーター）. */
  captions: string[];
  /** Something was taken out and nothing spoken is left. Such a cue is never an unread line. */
  captionOnly: boolean;
}

/** Hyphen, minus, dashes and the horizontal bar: the dialogue dash. */
const DASH = '-‐‑–—―－─';
const BRACKET = '[（(][^（）()\\n]{1,16}[）)]';
const SPACE = '[ \\t　]*';
/** A row of nothing but speaker or sound brackets, each after an optional dash. */
const CAPTION_ROW = new RegExp(`^(?:${SPACE}[${DASH}]?${SPACE}${BRACKET})+${SPACE}$`);
/** A speaker tag: a dash, then the bracket, then the spaces after it. */
const TAG = new RegExp(`([${DASH}])${SPACE}(${BRACKET})${SPACE}`, 'g');
const JAPANESE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
const SPEAKABLE = /[\p{L}\p{N}]/u;

const inner = (bracket: string) => bracket.slice(1, -1).trim();
const holdsJapanese = (bracket: string) => JAPANESE.test(bracket);

/** Splits a cue into what is spoken and what only names a speaker or describes a sound. */
export function spokenText(raw: string): SpokenText {
  const drop = new Uint8Array(raw.length);
  const cutBefore = new Set<number>();
  const tags: string[] = [];
  const captions: string[] = [];
  let removed = false;

  const rows: { start: number; text: string }[] = [];
  let at = 0;
  for (const row of raw.split('\n')) {
    rows.push({ start: at, text: row });
    at += row.length + 1;
  }
  for (const [n, row] of rows.entries()) {
    const brackets = [...row.text.matchAll(new RegExp(BRACKET, 'g'))].map((m) => m[0]);
    if (brackets.length > 0 && brackets.every(holdsJapanese) && CAPTION_ROW.test(row.text)) {
      // The row is only brackets: the whole row goes, with one line break beside it.
      captions.push(row.text.trim());
      drop.fill(1, row.start, row.start + row.text.length);
      if (n < rows.length - 1) drop[row.start + row.text.length] = 1;
      else if (row.start > 0) drop[row.start - 1] = 1;
      removed = true;
      continue;
    }
    for (const m of row.text.matchAll(TAG)) {
      if (!holdsJapanese(m[2])) continue;
      const tag = inner(m[2]);
      if (!tags.includes(tag)) tags.push(tag);
      const from = row.start + m.index! + m[1].length;
      drop.fill(1, from, row.start + m.index! + m[0].length);
      cutBefore.add(row.start + m.index!);
      removed = true;
    }
  }

  let text = '';
  const from: number[] = [];
  const cuts: number[] = [];
  for (let i = 0; i < raw.length; i++) {
    if (drop[i]) continue;
    if (cutBefore.has(i) || (raw[i] === '\n' && text.length > 0)) cuts.push(text.length);
    text += raw[i];
    from.push(i);
  }
  const bounds = [0, ...cuts, text.length];
  const parts = bounds
    .slice(0, -1)
    .map((s, i) => text.slice(s, bounds[i + 1]).replace(new RegExp(`^[\\s${DASH}]+|\\s+$`, 'g'), ''))
    .filter((p) => SPEAKABLE.test(p));
  return { text, from, parts, tags, captions, captionOnly: removed && !SPEAKABLE.test(text) };
}
