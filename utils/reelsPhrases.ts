import { CLIP_MAX_LINE_MS, lineSpan, type FeedLine, type SongPiece } from './reelsFeed';
import { hasJapanese, normaliseRepeat } from './songLines';

/**
 * The lines worth a card (docs/songs.md 11.7). A lyrics file cuts a song where the singer breathes, so many of its lines
 * are half a sentence ("the heart that is still"), or English with one Japanese word in it. Reels shows whole phrases: a line
 * that is cut off is joined with the next ones, and what is still cut off, mostly English or next to nothing gets no card
 * as long as the song has better ones. Pure; the song's own lines stay as they are (clips, timing and the gap game use them).
 */

/** At most this many lines, letters and time make one card. */
export const PHRASE_LINES = 3;
const MAX_CHARS = 28;
const MAX_MS = CLIP_MAX_LINE_MS;
/** A line this long in time ends in a break: what follows is something new. */
const BREAK_MS = 9000;
/** A phrase needs this many different words with a meaning. */
const MIN_WORDS = 2;
/** A song with fewer good phrases than this shows its lesser ones too. */
export const ENOUGH = 6;

/** Why a phrase is no good card, best first. */
type Fault = 'cut' | 'thin' | 'english';

const JAPANESE_CHAR = /[\u3041-\u3096\u30A1-\u30FC\u3400-\u4DBF\u4E00-\u9FFF々]/g;
const LATIN_WORD = /[A-Za-z][A-Za-z'’]*/g;

/** Half or more of what is sung is English: one Latin word weighs as much as two Japanese letters. */
export function mostlyEnglish(text: string): boolean {
  const latin = text.normalize('NFKC').match(LATIN_WORD)?.length ?? 0;
  return latin > 0 && latin * 2 >= (text.match(JAPANESE_CHAR)?.length ?? 0);
}

/** Endings after which a sentence goes on: a particle that needs what follows, or a joining form. */
const OPEN_PARTICLE = new Set(['を', 'に', 'が', 'は', 'の', 'へ', 'と', 'も', 'で', 'や', 'から', 'まで', 'より', 'には', 'では', 'とは', 'のは', 'のに', 'ので', 'なら', 'たら', 'ば', 'けど', 'ながら', 'まま', 'ままの', 'だけの', 'ような', 'ように', 'みたいに', 'みたいな', 'くらい', 'ぐらい', 'ほど', 'って', 'て', 'たり', 'な']);
const OPEN_FORM = /(?:て|で|たら|れば|けば|せば|めば|ながら|たり)$/;
const CLOSED = /[。！？!?」』]\s*$/;

/** Does the line stop in the middle of a sentence? */
export function endsOpen(line: Pick<FeedLine, 'text' | 'pieces'>): boolean {
  if (CLOSED.test(line.text)) return false;
  const last = line.pieces.findLast((p) => p.kind !== 'punct');
  if (!last || !hasJapanese(last.surface)) return false;
  if (last.kind === 'word') return OPEN_FORM.test(last.surface) && last.surface.length > 1 && !!last.form;
  return OPEN_PARTICLE.has(last.surface) || (last.kind === 'grammar' && OPEN_FORM.test(last.surface));
}

/** The different words with a meaning, written in Japanese. */
function wordCount(pieces: readonly SongPiece[]): number {
  return new Set(pieces.filter((p) => p.kind === 'word' && p.wordId != null && hasJapanese(p.surface)).map((p) => p.wordId)).size;
}
const isThin = (line: Pick<FeedLine, 'pieces'>): boolean => wordCount(line.pieces) < MIN_WORDS;

const chars = (text: string): number => Array.from(text.replace(/\s/g, '')).length;
const SPACE: SongPiece = { surface: ' ', reading: null, kind: 'punct', wordId: null, gloss: null, furigana: [] };

/** The lines `from`..`to` (places in `lines`) as one. */
function join(lines: readonly FeedLine[], from: number, to: number): FeedLine {
  if (from === to) return lines[from];
  const parts = lines.slice(from, to + 1);
  return {
    ...parts[0],
    text: parts.map((l) => l.text).join(' '),
    pieces: parts.flatMap((l, n) => (n === 0 ? l.pieces : [SPACE, ...l.pieces])),
    until: parts[parts.length - 1].i,
    parts: parts.map((l, n) => {
      const span = lineSpan(lines, from + n);
      return { pieces: l.pieces.length + (n === 0 ? 0 : 1), ms: span ? span.endMs - span.startMs : null };
    }),
  };
}

/** Where the phrase that starts at `from` ends. `english` gives the line's human translation, when there is one. */
function phraseEnd(lines: readonly FeedLine[], from: number, english: (i: number) => string | undefined): number {
  let to = from;
  while (to - from + 1 < PHRASE_LINES && to + 1 < lines.length) {
    const here = lines[to];
    const next = lines[to + 1];
    if (!next.jp || mostlyEnglish(next.text) || normaliseRepeat(next.text) === normaliseRepeat(here.text)) break;
    const span = lineSpan(lines, to);
    if (span && span.endMs - span.startMs > BREAK_MS) break;
    const all = join(lines, from, to + 1);
    if (chars(all.text) > MAX_CHARS) break;
    const start = lineSpan(lines, from);
    const end = lineSpan(lines, to + 1);
    if (start && end && end.endMs - start.startMs > MAX_MS) break;
    // One English sentence over both lines: the translator read them as one.
    const same = english(here.i) !== undefined && english(here.i) === english(next.i);
    // A last word or two after a short line belongs to it; after a full one it stands for itself.
    const tail = isThin(next) && !endsOpen(next) && wordCount(join(lines, from, to).pieces) <= MIN_WORDS;
    if (!same && !endsOpen(here) && !isThin(join(lines, from, to)) && !tail) break;
    to++;
  }
  return to;
}

function faultOf(line: FeedLine): Fault | null {
  if (mostlyEnglish(line.text)) return 'english';
  if (isThin(line)) return 'thin';
  return endsOpen(line) ? 'cut' : null;
}

/**
 * The song's phrases, in order: each a line of the song or a few joined (`until`, `parts`), the same phrase sung again grouped
 * as lines are. The ones not good enough for a card are marked `weak`; they stay in the list, since a saved word may be in one.
 */
export function songPhrases(lines: readonly FeedLine[], translation?: Readonly<Record<number, string>>): FeedLine[] {
  const english = (i: number): string | undefined => translation?.[i]?.trim() || undefined;
  const phrases: FeedLine[] = [];
  for (let n = 0; n < lines.length; n++) {
    const line = lines[n];
    const to = line.jp && !mostlyEnglish(line.text) ? phraseEnd(lines, n, english) : n;
    phrases.push(join(lines, n, to));
    n = to;
  }
  const groups = new Map<string, FeedLine[]>();
  for (const p of phrases) {
    const key = normaliseRepeat(p.text) || `#${p.i}`;
    const same = groups.get(key);
    if (same) same.push(p);
    else groups.set(key, [p]);
  }
  const faults = new Map([...groups].map(([key, group]) => [key, group[0].jp ? faultOf(group[0]) : null]));
  // A song of few whole phrases shows the lesser ones too, the best of them first.
  let good = [...groups.values()].filter((g) => g[0].jp && g[0].pieces.some((p) => p.kind === 'word')).length - [...faults.values()].filter(Boolean).length;
  const spared = new Set<Fault>();
  for (const fault of ['cut', 'thin', 'english'] as const) {
    if (good >= ENOUGH) break;
    // English with a Japanese word or two is only for a song that has nothing else.
    if (fault === 'english' && good > 0) break;
    spared.add(fault);
    good += [...faults.values()].filter((f) => f === fault).length;
  }
  const translated = lines.some((l) => english(l.i) !== undefined);
  const out: FeedLine[] = [];
  for (const [key, group] of groups) {
    const fault = faults.get(key);
    const weak = fault && !spared.has(fault) ? { weak: true as const } : null;
    const bare = translated && group[0].jp && !phraseTranslation(group[0], translation) ? { bare: true as const } : null;
    for (const p of group) out.push({ ...p, repeat: group.length, firstIndex: group[0].i, ...weak, ...bare });
  }
  return out.sort((a, b) => a.i - b.i);
}

/** The English of a card's line: of each of its lines once (a sentence over two lines is the translation of both). */
export function phraseTranslation(line: Pick<FeedLine, 'i' | 'until'>, translation: Readonly<Record<number, string>> | undefined): string | null {
  if (!translation) return null;
  const found: string[] = [];
  for (let i = line.i; i <= (line.until ?? line.i); i++) {
    const text = translation[i]?.trim();
    if (text && found[found.length - 1] !== text) found.push(text);
  }
  // Translators start every line with a capital: a slash keeps two of them from reading as one odd sentence.
  return found.length ? found.reduce((all, text) => (/^\p{Lu}/u.test(text) && !/[.!?,;:…]$/.test(all) ? `${all} / ${text}` : `${all} ${text}`)) : null;
}
