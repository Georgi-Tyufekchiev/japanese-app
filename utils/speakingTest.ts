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

/**
 * About 40 N5 words and phrases, in order: kanji words, kana words, set phrases, verbs in the ます form, then short
 * sentences.
 */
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
  { text: '天気', reading: 'てんき', english: 'weather' },
  { text: '映画', reading: 'えいが', english: 'film' },
  { text: '病院', reading: 'びょういん', english: 'hospital' },
  { text: 'りんご', reading: 'りんご', english: 'apple', accept: ['林檎'] },
  { text: 'テレビ', reading: 'てれび', english: 'television' },
  { text: 'コーヒー', reading: 'こーひー', english: 'coffee' },
  { text: 'すみません', reading: 'すみません', english: 'excuse me' },
  { text: 'おはようございます', reading: 'おはようございます', english: 'good morning', record: true },
  { text: 'ありがとうございます', reading: 'ありがとうございます', english: 'thank you' },
  { text: 'いただきます', reading: 'いただきます', english: 'said before eating', accept: ['頂きます'] },
  { text: 'お願いします', reading: 'おねがいします', english: 'please', accept: ['おねがいします'] },
  { text: '分かりません', reading: 'わかりません', english: 'I don’t understand', accept: ['わかりません', '解りません'] },
  { text: '食べます', reading: 'たべます', english: 'eat' },
  { text: '飲みます', reading: 'のみます', english: 'drink' },
  { text: '行きます', reading: 'いきます', english: 'go' },
  { text: '起きます', reading: 'おきます', english: 'get up' },
  { text: '勉強します', reading: 'べんきょうします', english: 'study' },
  { text: '水をください', reading: 'みずをください', english: 'water, please', accept: ['水を下さい'], record: true },
  { text: 'これは何ですか', reading: 'これはなんですか', english: 'what is this?' },
  { text: '駅はどこですか', reading: 'えきはどこですか', english: 'where is the station?' },
  { text: 'トイレはどこですか', reading: 'といれはどこですか', english: 'where is the toilet?' },
  { text: 'これはいくらですか', reading: 'これはいくらですか', english: 'how much is this?' },
  { text: '今何時ですか', reading: 'いまなんじですか', english: 'what time is it now?' },
  { text: 'もう一度お願いします', reading: 'もういちどおねがいします', english: 'once more, please' },
  { text: '一緒に行きませんか', reading: 'いっしょにいきませんか', english: 'shall we go together?', accept: ['いっしょに行きませんか'] },
  { text: '明日は雨です', reading: 'あしたはあめです', english: 'it will rain tomorrow' },
  { text: '電車で行きます', reading: 'でんしゃでいきます', english: 'I go by train' },
  { text: '毎朝コーヒーを飲みます', reading: 'まいあさこーひーをのみます', english: 'I drink coffee every morning' },
  { text: '日本語を勉強しています', reading: 'にほんごをべんきょうしています', english: 'I am studying Japanese' },
  { text: '昨日友達と映画を見ました', reading: 'きのうともだちとえいがをみました', english: 'yesterday I saw a film with a friend', accept: ['昨日友だちと映画を見ました'] },
  { text: '週末は何をしますか', reading: 'しゅうまつはなにをしますか', english: 'what do you do at the weekend?' },
];

/** At most this many words in one round of the recognition test when they come from the learner's words. */
export const SPEAKING_TEST_MAX = 40;

/** The words offered for recording and playing back (3.1). */
export const RECORD_WORDS: readonly SpeakingWord[] = SPEAKING_WORDS.filter((word) => word.record);

/** Punctuation, spaces and symbols a recogniser may add, none of which the learner says. */
const NOT_SPOKEN = /[\s\p{P}\p{S}]/gu;

/** What is compared: width-folded (NFKC), in hiragana, lower case, without punctuation or spaces. */
export function normalizeHeard(text: string): string {
  return katakanaToHiragana(text.normalize('NFKC')).replace(NOT_SPOKEN, '').toLowerCase();
}

/**
 * Whether what was heard sounds like the word: a reading of the transcript or an alternative (from the breakdown)
 * equals the word's reading. Catches a phrase written with other kanji or kana than the list's; a homophone with other
 * kanji also passes, which is fair for speaking.
 */
export function readingMatches(expected: SpeakingWord, heardReadings: readonly string[]): boolean {
  const wanted = normalizeHeard(expected.reading);
  return heardReadings.some((reading) => normalizeHeard(reading) === wanted);
}

/** Whether the transcript (or one of its alternatives) is the word: as written, in kana, or an accepted spelling. */
export function heardMatches(expected: SpeakingWord, transcript: string, alternatives: readonly string[] = []): boolean {
  const wanted = new Set([expected.text, expected.reading, ...(expected.accept ?? [])].map(normalizeHeard));
  return [transcript, ...alternatives].some((heard) => {
    const normal = normalizeHeard(heard);
    return normal !== '' && wanted.has(normal);
  });
}

/** `transcriber`: SpeechTranscriber (iOS 26); `legacy`: SFSpeechRecognizer with on-device recognition only. */
export type RecognitionEngine = 'transcriber' | 'legacy';

/**
 * The engine to use: SFSpeechRecognizer where it has on-device Japanese (it starts listening at once), else
 * SpeechTranscriber (also when the build can't tell).
 */
export function chooseEngine(legacyOnDevice: boolean | null): RecognitionEngine {
  return legacyOnDevice === true ? 'legacy' : 'transcriber';
}

export interface SpeakingResult {
  word: SpeakingWord;
  /** What was heard ('' for nothing); null when the recogniser failed. */
  heard: string | null;
  alternatives: string[];
  /** From the end of listening to the answer. */
  ms: number | null;
  /** From the tap until the microphone was running. */
  startMs?: number | null;
  matched: boolean;
  /** The failure's code, when it failed. */
  error?: string;
  /** Matched by the reading of what was heard, not its spelling (readingMatches). */
  byReading?: true;
  /** The learner skipped it (couldn't read it, or didn't want to say it): not counted. */
  skipped?: true;
}

/** The result for a word the learner skipped. */
export const skippedResult = (word: SpeakingWord): SpeakingResult => ({
  word,
  heard: null,
  alternatives: [],
  ms: null,
  matched: false,
  skipped: true,
});

/** "14 of 20 heard right", plus " · 2 skipped"; skipped words are not counted. */
export function speakingTally(results: readonly SpeakingResult[]): string {
  const said = results.filter((r) => !r.skipped);
  const skipped = results.length - said.length;
  const tally = `${said.filter((r) => r.matched).length} of ${said.length} heard right`;
  return skipped > 0 ? `${tally} · ${skipped} skipped` : tally;
}

/** "match", "match (reading)", "miss" or "skipped". */
export function resultLabel(result: SpeakingResult): string {
  if (result.skipped) return 'skipped';
  if (!result.matched) return 'miss';
  return result.byReading ? 'match (reading)' : 'match';
}

/** " · start 40 ms · answer 85 ms" (each part only when known; " · 85 ms" without a start time, as before). */
export function resultTimes(result: Pick<SpeakingResult, 'ms' | 'startMs'>): string {
  const start = result.startMs ?? null;
  if (start === null) return result.ms === null ? '' : ` · ${result.ms} ms`;
  return ` · start ${start} ms${result.ms === null ? '' : ` · answer ${result.ms} ms`}`;
}

/** The results as plain text for the Share Sheet. */
export function speakingSummary(info: {
  engine: string;
  device: string | null;
  date: string;
  /** Which words and how they were shown ("My words · English → Japanese"); the fixed list when absent. */
  setup?: string;
  results: readonly SpeakingResult[];
}): string {
  const lines = [
    `KanjiApp speaking test · ${info.date}`,
    `Engine: ${info.engine}`,
    `Device: ${info.device ?? 'unknown'}`,
    ...(info.setup ? [`Words: ${info.setup}`] : []),
    speakingTally(info.results),
    '',
    ...info.results.map((r) => {
      if (r.skipped) return `${r.word.text} → skipped`;
      const heard = r.heard === null ? `failed (${r.error ?? 'error'})` : r.heard === '' ? '(nothing)' : r.heard;
      const others = r.alternatives.length > 0 ? ` [${r.alternatives.join(' / ')}]` : '';
      return `${r.word.text} → ${heard}${others}${resultTimes(r)} · ${resultLabel(r)}`;
    }),
  ];
  return lines.join('\n') + '\n';
}

const JAPANESE = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u;
const KANA_ONLY = /^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u;
/** The honorific prefix お / ご as JMdict writes it. */
const HONORIFIC = '御';

/**
 * The words of a broken-down line the learner hasn't met (knowledge "new", or not in the dictionary), as dictionary
 * forms, each once. `assumed`: words taken as known whatever the data says (the prompt's basics), by spelling, or by
 * reading when the line writes the word in kana (こんにちは matched to 今日は). The honorific prefix お / ご (御) is
 * never counted: お元気 is 元気.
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
      const word = piece.match.word;
      if (word.word === HONORIFIC) continue;
      if (assumed.has(word.word) || (KANA_ONLY.test(piece.text) && assumed.has(word.reading))) continue;
      if ((knowledge.get(word.id) ?? 'new') === 'new') add(word.word);
    } else if (piece.kind === 'unknown' && JAPANESE.test(piece.text)) {
      add(piece.text);
    }
  }
  return out;
}
