import type { FuriganaSegment, Word } from '@/types/kanji';
import { deinflect, matchesConjugation } from '@/utils/deinflect';
import { GRAMMAR_BY_TEXT, GRAMMAR_MAX_LENGTH, type GrammarEntry } from '@/utils/grammar';
import { usuallyKana } from '@/utils/grammarNotes';

/**
 * Sentence breakdown: splits Japanese text into dictionary words (conjugations undone), grammar pieces
 * and unknown parts. Every possible split is scored and the best one wins (dynamic programming over
 * character positions): longer pieces beat shorter ones, common words beat rare ones, a word matched
 * by its spelling beats one matched by its reading, and unknown text costs.
 *
 * Two phases so the dictionary can be queried once: `breakdownTerms` lists every term that could
 * matter, then `breakDownSentence` runs with the words found for them.
 */

/** Longest piece considered, in characters. */
const MAX_PIECE = 16;

export interface WordMatch {
  word: Word;
  /** From the dictionary form to the text, e.g. ['Negative', 'Past']. */
  steps: string[];
}

/** A reading the text gave that is not the dictionary's (運命 sung さだめ, usually うんめい); see utils/readingHints.ts. */
export interface SungReading {
  text: string;
  reading: string;
  /** What the dictionary reads it as, in hiragana. */
  usual: string;
}

/** A piece of a broken-down sentence; `start` is where it begins in the text, in UTF-16 units (as `text.slice`). */
export type Piece =
  | {
      kind: 'word';
      text: string;
      start: number;
      match: WordMatch;
      furigana: FuriganaSegment[];
      /** Other dictionary words that fit exactly the same text, best first. */
      alternatives: WordMatch[];
      sung?: SungReading[];
    }
  | { kind: 'grammar'; text: string; start: number; grammar: GrammarEntry; furigana: FuriganaSegment[]; sung?: SungReading[] }
  | { kind: 'unknown'; text: string; start: number; furigana: FuriganaSegment[]; sung?: SungReading[] }
  | { kind: 'punctuation'; text: string; start: number };

const KANJI = /[\p{Script=Han}々〆]/u;
const KATAKANA = /[ァ-ヺー・]/;
/** Anything that is not part of a word: punctuation, brackets, spaces, symbols. */
const PUNCTUATION = /[\s\p{P}\p{S}]/u;

const isKanji = (ch: string) => KANJI.test(ch);
const hasKanji = (text: string) => Array.from(text).some(isKanji);

/** Every substring that could be a word: no punctuation, at most MAX_PIECE characters. */
function* substrings(chars: string[]): Generator<{ start: number; end: number; text: string }> {
  for (let start = 0; start < chars.length; start += 1) {
    if (PUNCTUATION.test(chars[start])) continue;
    let text = '';
    for (let end = start + 1; end <= Math.min(chars.length, start + MAX_PIECE); end += 1) {
      if (PUNCTUATION.test(chars[end - 1])) break;
      text += chars[end - 1];
      yield { start, end, text };
    }
  }
}

/** Candidate dictionary forms of a piece (a ru-verb's stem can end in kanji: 見 -> 見る). */
function forms(text: string, cache: Map<string, ReturnType<typeof deinflect>>) {
  let found = cache.get(text);
  if (!found) {
    found = deinflect(text);
    cache.set(text, found);
  }
  return found;
}

/** The nouns of noun + する verbs: 勉強する -> 勉強. */
const suruNoun = (term: string) => (term.endsWith('する') && term.length > 2 ? term.slice(0, -2) : null);

/** Every spelling or reading the dictionary should be asked about for this text. */
export function breakdownTerms(text: string): string[] {
  const chars = Array.from(text.normalize('NFC'));
  const cache = new Map<string, ReturnType<typeof deinflect>>();
  const terms = new Set<string>();
  for (const { text: piece } of substrings(chars)) {
    for (const { term } of forms(piece, cache)) {
      terms.add(term);
      const noun = suruNoun(term);
      if (noun) terms.add(noun);
    }
  }
  return [...terms];
}

interface Candidate {
  start: number;
  end: number;
  score: number;
  piece: Piece;
}

/**
 * Less common words (no common JMdict spelling) only stand in for text the common words can't explain, and
 * then a little behind a common word that fits as well.
 */
const UNCOMMON_WEIGHT = 0.75;

/**
 * Nouns that carry grammar (〜ところだ, 〜ことにする, 〜ものだ, 〜ために, 〜はずだ, 〜わけだ, 〜ように, 〜とき) and are
 * mostly written in kana even though their dictionary spelling has a kanji: in kana they are a full match, so
 * 帰ったところだ is ところ + だ, not と + ころ (頃) + だ.
 */
const FORMAL_NOUNS = new Set(['所', '事', '物', '為', '筈', '訳', '様', '時']);

/** A word that normally comes before or after another (御 as お, 達 as たち): it may be a single kana. */
const isAffix = (word: Word) => word.senses.some((s) => s.pos.includes('pref') || s.pos.includes('suf'));

/** Score of a dictionary match (higher is better). */
function wordScore(length: number, match: WordMatch, bySpelling: boolean): number {
  const { word } = match;
  let weight = word.common === false ? UNCOMMON_WEIGHT : 1;
  // Kana text matched to a word normally written in kanji (はいる -> 入る) is a weak match.
  // Rare ones (萌芽 for ほうが) even less so.
  if (!bySpelling && !(word.word === word.reading || usuallyKana(word.senses) || FORMAL_NOUNS.has(word.word)))
    weight *= word.usage > 0 ? 0.3 : 0.15;
  // A single kana as a word (な, ね as nouns) is rarely right outside the grammar table.
  if (length === 1 && !hasKanji(word.word)) weight *= 0.3;
  // The old negative on a one-kana verb (いる + ぬ, きる + ぬ) is almost always a word ending in ぬ (いぬ 犬, きぬ 絹).
  if (length <= 2 && match.steps[match.steps.length - 1]?.startsWith('ぬ:')) weight *= 0.2;
  // A bare ます-stem (読み) is usually the noun when there is one.
  if (match.steps[match.steps.length - 1] === 'ます-stem') weight *= 0.8;
  // Set phrases written with kanji (今日は "hello", 雨が降る) only win when nothing else explains the
  // text; in kana (すみません, かもしれない) they are usually meant as the phrase.
  const pos = word.senses[0]?.pos ?? [];
  if ((pos.includes('exp') || pos.includes('int')) && bySpelling && hasKanji(word.word)) weight *= 0.4;
  // Words common in everyday sentences beat rare ones with the same reading (成る over 生る).
  weight *= 1 + 0.05 * Math.log2(1 + word.usage);
  weight *= 0.97 ** match.steps.length;
  return length * length * weight;
}

const GRAMMAR_WEIGHT = 1.25;
const UNKNOWN_COST = 2;
/** How much a likely pair adds: CONTEXT_WEIGHT · the pair's PMI in the corpus (word_bigrams). */
const CONTEXT_WEIGHT = 0.3;
/** Dictionary words tried per span, so context can pick another word for the same text (吸う / 擦る). */
const MATCHES_PER_SPAN = 3;

/** The key of a piece in the corpus' word pairs: its word id, or "g:" + a grammar piece's text. */
export function pieceKey(piece: Piece): string | null {
  if (piece.kind === 'word') return String(piece.match.word.id);
  if (piece.kind === 'grammar') return `g:${piece.text}`;
  return null;
}

/**
 * Furigana for a word as it appears: the dictionary word's segments for the part they share, then the
 * conjugated ending (食べる [食:た][べる] -> 食べなかった [食:た][べなかった]).
 */
export function surfaceFurigana(word: Pick<Word, 'word' | 'furigana' | 'conjugation'>, text: string): FuriganaSegment[] {
  if (!hasKanji(text)) return [{ text }];
  if (word.word === text && word.furigana.length > 0) return word.furigana;
  const wordChars = Array.from(word.word);
  const textChars = Array.from(text);
  let shared = 0;
  while (shared < wordChars.length && shared < textChars.length && wordChars[shared] === textChars[shared]) shared += 1;

  const out: FuriganaSegment[] = [];
  let used = 0;
  for (const segment of word.furigana) {
    const length = Array.from(segment.text).length;
    if (used + length > shared) break;
    out.push({ ...segment });
    used += length;
  }
  if (used < textChars.length) out.push({ text: textChars.slice(used).join('') });

  // 来る: the reading of 来 depends on what follows (こない, きます, くれば).
  if (word.conjugation === 'vk') {
    const at = out.findIndex((s) => s.text.endsWith('来'));
    const next = out[at + 1]?.text.charAt(0) ?? '';
    if (at >= 0 && out[at].reading) {
      const kana = /^[まてた]/.test(next) ? 'き' : /^[るれ]/.test(next) ? 'く' : 'こ';
      out[at] = { ...out[at], reading: out[at].reading!.slice(0, -1) + kana };
    }
  }
  return out;
}

/**
 * Breaks a sentence into pieces. `lookup` returns the dictionary words whose spelling or reading is
 * exactly the given term; `guessReading` gives a likely reading for a kanji the breakdown could not
 * place in any word (its furigana is then only a guess).
 */
export function breakDownSentence(
  input: string,
  lookup: (term: string) => readonly Word[],
  guessReading: (kanji: string) => string | null = () => null,
  pairScore: (prev: string, next: string) => number = () => 0,
): Piece[] {
  const chars = Array.from(input.normalize('NFC'));
  // The search goes by character; pieces say where they start in UTF-16 units (𠮟 and emoji are two).
  const offsets = [0];
  for (const ch of chars) offsets.push(offsets[offsets.length - 1] + ch.length);
  const cache = new Map<string, ReturnType<typeof deinflect>>();
  const byEnd: Candidate[][] = chars.map(() => []);
  const add = (candidate: Candidate) => byEnd[candidate.end - 1].push(candidate);

  // Dictionary words and grammar pieces, first collected per span.
  const spans: {
    start: number;
    end: number;
    text: string;
    matches: { match: WordMatch; bySpelling: boolean }[];
    grammar: GrammarEntry | undefined;
  }[] = [];
  for (const { start, end, text } of substrings(chars)) {
    const length = end - start;
    const matches: { match: WordMatch; bySpelling: boolean }[] = [];
    const seen = new Set<number>();
    for (const { term, type, steps } of forms(text, cache)) {
      const consider = (word: Word, bySpelling: boolean) => {
        if (seen.has(word.id)) return;
        // A single kana read as a word written in kanji (ら as 等, く as 句) is almost never right, nor is a
        // single kana as a less common word (ト). A single kanji can be one (嘘).
        if (length === 1 && !bySpelling && hasKanji(word.word) && !isAffix(word)) return;
        if (length === 1 && word.common === false && !hasKanji(text)) return;
        seen.add(word.id);
        matches.push({ match: { word, steps }, bySpelling });
      };
      for (const word of lookup(term)) {
        const bySpelling = word.word === term;
        // Text with kanji must match a spelling; kana text may match a reading.
        if (!bySpelling && hasKanji(term)) continue;
        if (matchesConjugation(type, word.conjugation)) consider(word, bySpelling);
      }
      const noun = type === 'vs-i' || type === null ? suruNoun(term) : null;
      if (noun) {
        for (const word of lookup(noun)) {
          const bySpelling = word.word === noun;
          if (!bySpelling && hasKanji(noun)) continue;
          if (word.conjugation === 'vs' || word.senses.some((s) => s.pos.includes('vs'))) consider(word, bySpelling);
        }
      }
    }
    const grammar = length <= GRAMMAR_MAX_LENGTH ? GRAMMAR_BY_TEXT.get(text) : undefined;
    spans.push({ start, end, text, matches, grammar });
  }

  // Spans a learner reads as known pieces: a grammar piece, or a common word matched as written (a
  // single-character one only next to grammar: 彼 + の, not 善 + 人). A less common word that these could
  // tile instead (読み終わる = 読み + 終わる, お腹が空く = お腹 + が + 空く, 彼の = 彼 + の) would swallow words
  // the learner knows, so it is left out there. 善人 and 世間体 stay words.
  const GRAMMAR = 1;
  const SINGLE = 2;
  const knownPieces = new Map<number, { end: number; kind: number }[]>();
  for (const span of spans) {
    const length = span.end - span.start;
    const common = span.matches.some(
      ({ match: { word }, bySpelling }) => word.common !== false && (bySpelling || word.word === word.reading),
    );
    const kind = span.grammar !== undefined ? GRAMMAR : common ? (length >= 2 ? 0 : SINGLE) : null;
    if (kind !== null) knownPieces.set(span.start, [...(knownPieces.get(span.start) ?? []), { end: span.end, kind }]);
  }
  const tiledByKnownPieces = (start: number, end: number): boolean => {
    // Positions reached, each with the kinds of piece used on the way (GRAMMAR | SINGLE bits).
    const reached = new Map<number, Set<number>>([[start, new Set([0])]]);
    for (let at = start; at < end; at += 1) {
      for (const used of reached.get(at) ?? []) {
        for (const piece of knownPieces.get(at) ?? []) {
          if (piece.end > end || (at === start && piece.end === end)) continue;
          const next = reached.get(piece.end) ?? new Set<number>();
          next.add(used | piece.kind);
          reached.set(piece.end, next);
        }
      }
    }
    return [...(reached.get(end) ?? [])].some((used) => !(used & SINGLE) || (used & GRAMMAR) !== 0);
  };

  for (const { start, end, text, matches: all, grammar } of spans) {
    const length = end - start;
    const hasUncommon = all.some(({ match }) => match.word.common === false);
    const matches = hasUncommon && tiledByKnownPieces(start, end) ? all.filter(({ match }) => match.word.common !== false) : all;
    const scored = matches
      .map(({ match, bySpelling }) => ({ match, score: wordScore(length, match, bySpelling) }))
      .sort((a, b) => b.score - a.score || a.match.steps.length - b.match.steps.length);
    // The best few words each get a candidate; the other words for the same text are its alternatives.
    scored.slice(0, MATCHES_PER_SPAN).forEach((chosen, rank) => {
      add({
        start,
        end,
        score: chosen.score,
        piece: {
          kind: 'word',
          text,
          start: offsets[start],
          match: chosen.match,
          furigana: surfaceFurigana(chosen.match.word, text),
          alternatives: scored.filter((_, i) => i !== rank).map((r) => r.match),
        },
      });
    });
    if (grammar) {
      // The grammar table explains particles better than the dictionary does, so on the same text it wins.
      add({
        start,
        end,
        score: Math.max(length * length * GRAMMAR_WEIGHT, (scored[0]?.score ?? 0) * 1.01),
        piece: { kind: 'grammar', text, start: offsets[start], grammar, furigana: [{ text }] },
      });
    }
  }

  // Fallbacks so every position can be passed: punctuation, unknown runs of katakana or Latin text,
  // and single unknown characters.
  for (let start = 0; start < chars.length; start += 1) {
    const ch = chars[start];
    if (PUNCTUATION.test(ch)) {
      add({ start, end: start + 1, score: 0, piece: { kind: 'punctuation', text: ch, start: offsets[start] } });
      continue;
    }
    let end = start + 1;
    const sameRun = KATAKANA.test(ch) ? KATAKANA : /[\p{Script=Latin}\p{N}]/u.test(ch) ? /[\p{Script=Latin}\p{N}]/u : null;
    if (sameRun) while (end < chars.length && sameRun.test(chars[end])) end += 1;
    for (const stop of new Set([start + 1, end])) {
      const text = chars.slice(start, stop).join('');
      const furigana = Array.from(text).map((c): FuriganaSegment => {
        const reading = isKanji(c) ? guessReading(c) : null;
        return reading ? { text: c, reading } : { text: c };
      });
      add({
        start,
        end: stop,
        score: -UNKNOWN_COST,
        piece: { kind: 'unknown', text, start: offsets[start], furigana },
      });
    }
  }

  // The best path through the sentence (Viterbi): for each candidate, the best way to reach it, counting
  // its score plus how often the corpus puts it right after the piece before (context). Ties go to fewer pieces.
  interface Path {
    score: number;
    pieces: number;
    via: Candidate | null;
    key: string | null;
    previous: Path | null;
  }
  const startPath: Path = { score: 0, pieces: 0, via: null, key: null, previous: null };
  const endingAt: Path[][] = chars.map(() => []);
  for (let end = 1; end <= chars.length; end += 1) {
    for (const candidate of byEnd[end - 1]) {
      const before = candidate.start === 0 ? [startPath] : endingAt[candidate.start - 1];
      const key = pieceKey(candidate.piece);
      let chosen: Path | null = null;
      for (const path of before) {
        if (path.score === -Infinity) continue;
        const pair = path.key && key ? pairScore(path.key, key) : 0;
        const score = path.score + candidate.score + CONTEXT_WEIGHT * pair;
        const pieces = path.pieces + 1;
        if (!chosen || score > chosen.score + 1e-9 || (Math.abs(score - chosen.score) <= 1e-9 && pieces < chosen.pieces)) {
          chosen = { score, pieces, via: candidate, key, previous: path };
        }
      }
      if (chosen) endingAt[end - 1].push(chosen);
    }
  }
  let last: Path | null = null;
  for (const path of chars.length > 0 ? endingAt[chars.length - 1] : []) {
    if (!last || path.score > last.score + 1e-9 || (Math.abs(path.score - last.score) <= 1e-9 && path.pieces < last.pieces)) {
      last = path;
    }
  }
  const pieces: Piece[] = [];
  for (let path = last; path?.via; path = path.previous) pieces.unshift(path.via.piece);
  // Adjacent unknown characters read better as one piece.
  return pieces.reduce<Piece[]>((out, piece) => {
    const last = out[out.length - 1];
    if (piece.kind === 'unknown' && last?.kind === 'unknown') {
      out[out.length - 1] = { ...last, text: last.text + piece.text, furigana: [...last.furigana, ...piece.furigana] };
    } else out.push(piece);
    return out;
  }, []);
}
