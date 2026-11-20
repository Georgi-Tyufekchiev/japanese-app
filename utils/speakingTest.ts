import type { WordKnowledge } from '@/types/kanji';

import { katakanaToHiragana } from './kana';
import type { Piece } from './sentence';

/**
 * The speaking test (docs/speaking.md 3), the pure part: what the learner says, whether the recogniser heard it, and
 * the results as text. Temporary, like the screen (app/speaking-test.tsx).
 */

export interface SpeakingWord {
  /** As written. */
  text: string;
  /** In hiragana. */
  reading: string;
  english: string;
  /** Other spellings a recogniser may fairly write (下さい for ください). */
  accept?: string[];
  /** One of the few words offered for recording (3.1). */
  record?: true;
}

/** About 20 N5 words and short phrases: kanji words, kana words, verbs in the ます form, short phrases. */
export const SPEAKING_WORDS: readonly SpeakingWord[] = [
  { text: '水', reading: 'みず', english: 'water', record: true },
  { text: '本', reading: 'ほん', english: 'book' },
  { text: '先生', reading: 'せんせい', english: 'teacher', record: true },
  { text: '学生', reading: 'がくせい', english: 'student' },
  { text: '日本語', reading: 'にほんご', english: 'Japanese' },
  { text: '電車', reading: 'でんしゃ', english: 'train' },
  { text: '駅', reading: 'えき', english: 'station' },
  { text: '友達', reading: 'ともだち', english: 'friend', accept: ['友だち'] },
  { text: '時計', reading: 'とけい', english: 'clock' },
  { text: 'りんご', reading: 'りんご', english: 'apple', accept: ['林檎'] },
  { text: 'テレビ', reading: 'てれび', english: 'television' },
  { text: 'すみません', reading: 'すみません', english: 'excuse me' },
  { text: 'おはようございます', reading: 'おはようございます', english: 'good morning', record: true },
  { text: '食べます', reading: 'たべます', english: 'eat' },
  { text: '飲みます', reading: 'のみます', english: 'drink' },
  { text: '行きます', reading: 'いきます', english: 'go' },
  { text: '起きます', reading: 'おきます', english: 'get up' },
  { text: '水をください', reading: 'みずをください', english: 'water, please', accept: ['水を下さい'], record: true },
  { text: 'これは何ですか', reading: 'これはなんですか', english: 'what is this?' },
  { text: '駅はどこですか', reading: 'えきはどこですか', english: 'where is the station?' },
  { text: '一緒に行きませんか', reading: 'いっしょにいきませんか', english: 'shall we go together?', accept: ['いっしょに行きませんか'] },
];

/** The words offered for recording and playing back (3.1). */
export const RECORD_WORDS: readonly SpeakingWord[] = SPEAKING_WORDS.filter((word) => word.record);

/** Punctuation, spaces and symbols a recogniser may add, none of which the learner says. */
const NOT_SPOKEN = /[\s\p{P}\p{S}]/gu;

/** What is compared: width-folded (NFKC), in hiragana, lower case, without punctuation or spaces. */
export function normalizeHeard(text: string): string {
  return katakanaToHiragana(text.normalize('NFKC')).replace(NOT_SPOKEN, '').toLowerCase();
}

/** Whether the transcript (or one of its alternatives) is the word: as written, in kana, or an accepted spelling. */
export function heardMatches(expected: SpeakingWord, transcript: string, alternatives: readonly string[] = []): boolean {
  const wanted = new Set([expected.text, expected.reading, ...(expected.accept ?? [])].map(normalizeHeard));
  return [transcript, ...alternatives].some((heard) => {
    const normal = normalizeHeard(heard);
    return normal !== '' && wanted.has(normal);
  });
}

export interface SpeakingResult {
  word: SpeakingWord;
  /** What was heard ('' for nothing); null when the recogniser failed. */
  heard: string | null;
  alternatives: string[];
  ms: number | null;
  matched: boolean;
  /** The failure's code, when it failed. */
  error?: string;
}

/** "14 of 20 heard right". */
export function speakingTally(results: readonly SpeakingResult[]): string {
  return `${results.filter((r) => r.matched).length} of ${results.length} heard right`;
}

/** The results as plain text for the Share Sheet. */
export function speakingSummary(info: { engine: string; device: string | null; date: string; results: readonly SpeakingResult[] }): string {
  const lines = [
    `KanjiApp speaking test · ${info.date}`,
    `Engine: ${info.engine}`,
    `Device: ${info.device ?? 'unknown'}`,
    speakingTally(info.results),
    '',
    ...info.results.map((r) => {
      const heard = r.heard === null ? `failed (${r.error ?? 'error'})` : r.heard === '' ? '(nothing)' : r.heard;
      const others = r.alternatives.length > 0 ? ` [${r.alternatives.join(' / ')}]` : '';
      const ms = r.ms === null ? '' : ` · ${r.ms} ms`;
      return `${r.word.text} → ${heard}${others}${ms} · ${r.matched ? 'match' : 'miss'}`;
    }),
  ];
  return lines.join('\n') + '\n';
}

const JAPANESE = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u;

/**
 * The words of a broken-down line the learner hasn't met (knowledge "new", or not in the dictionary), as dictionary
 * forms, each once. `assumed`: words taken as known whatever the data says (the prompt's basics).
 */
export function unmetWords(
  pieces: readonly Piece[],
  knowledge: ReadonlyMap<number, WordKnowledge>,
  assumed: ReadonlySet<string> = new Set(),
): string[] {
  const out: string[] = [];
  const add = (text: string) => {
    if (!assumed.has(text) && !out.includes(text)) out.push(text);
  };
  for (const piece of pieces) {
    if (piece.kind === 'word') {
      if ((knowledge.get(piece.match.word.id) ?? 'new') === 'new') add(piece.match.word.word);
    } else if (piece.kind === 'unknown' && JAPANESE.test(piece.text)) {
      add(piece.text);
    }
  }
  return out;
}
