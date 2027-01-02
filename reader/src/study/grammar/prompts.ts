/**
 * Which patterns can be practised, and which sentences are safe to ask about. A few patterns with one meaning; each
 * sentence must show that meaning plainly, so anything doubtful is left out (the learner cannot see a wrong answer).
 */
import type { Piece } from '@/utils/sentence';

export const DEFAULT_PROMPT = 'What does the highlighted part add here?';
export const PERMISSION_PROMPT = 'What is the speaker asking permission to do?';

type Check = (pieces: readonly Piece[], highlight: readonly number[]) => boolean;

/** What may follow a pattern that ends its sentence: politeness and the softest sentence endings. */
const CLOSERS = new Set(['です', 'ですか', 'でした', 'だ', 'だった', 'ですよ', 'ですね', 'か', 'よ', 'ね', 'よね', 'かな', 'の', 'なの', 'のか', 'わ', 'ぞ']);

/** The sentence ends with the pattern, so it is what the sentence says, not part of a clause or a noun's description. */
const ends: Check = (pieces, highlight) =>
  pieces.slice(Math.max(...highlight) + 1).every((p) => p.kind === 'punctuation' || CLOSERS.has(p.text));

const steps = (piece: Piece | undefined): readonly string[] => (piece?.kind === 'word' ? piece.match.steps : []);

const stepped = (pieces: readonly Piece[], highlight: readonly number[], start: string) =>
  highlight.some((i) => steps(pieces[i]).some((s) => s.startsWith(start)));

const isVerb = (piece: Piece | undefined): boolean => piece?.kind === 'word' && (piece.match.word.conjugation?.startsWith('v') ?? false);

/**
 * The verb before the pattern's こと, 前 or つもり, wherever the marked stretch begins (行った|こと|ある marks the verb
 * too; 行った|ことがある does not).
 */
const verbBefore = (pieces: readonly Piece[], highlight: readonly number[]): Piece | undefined => {
  const anchor = highlight.find((i) => /^(こと|事|前|まえ|つもり)/.test(pieces[i].text));
  return anchor === undefined ? undefined : pieces[anchor - 1];
};

/** That verb is in one of these forms ('' = the dictionary form). */
const after = (forms: readonly string[]): Check => (pieces, highlight) => {
  const verb = verbBefore(pieces, highlight);
  if (!isVerb(verb)) return false;
  return forms.includes(steps(verb).join(' '));
};

// ことがある also says "there is something": these verbs read that way (困ったことがある, 分かったことがある).
const SOMETHING_HAPPENED = new Set(['困る', '変わる', '分かる', '解る', '分る', '気づく', '気付く', '決まる', '思いつく']);

const PILOT: Record<string, Check> = {
  // Not なくてもいい ("don't have to"), not 賭けてもいい, not とってもいい ("very good").
  'te-mo-ii': (pieces, highlight) =>
    ends(pieces, highlight) &&
    !stepped(pieces, highlight, 'Negative') &&
    !stepped(pieces, highlight, 'てもらう') &&
    highlight.every((i) => {
      const piece = pieces[i];
      if (piece.kind !== 'word') return true;
      return piece.match.word.word !== '賭ける' && (!piece.text.startsWith('とって') || pieces[i - 1]?.text === 'を');
    }),
  'te-wa-ikenai': ends,
  // Not てもらいたい ("I want you to") or としたい, not 学生みたい ("like a student") or 頭がいたい ("hurts") read as たい.
  tai: (pieces, highlight) =>
    ends(pieces, highlight) &&
    !stepped(pieces, highlight, 'てもらう') &&
    highlight.every((i) => {
      const piece = pieces[i];
      if (piece.kind !== 'word') return true;
      const before = pieces[i - 1];
      if (['もらう', '貰う', '頂く', 'いただく'].includes(piece.match.word.word)) return false;
      // 〜としたい is "I would take it that".
      if (piece.match.word.word === 'する' && before?.text === 'と') return false;
      if (piece.text.includes('いた') && before?.text === 'が') return false;
      return !piece.text.includes('みた') || before === undefined || before.kind !== 'word';
    }),
  'koto-ga-dekiru': (pieces, highlight) => ends(pieces, highlight) && after([''])(pieces, highlight),
  // 行ったことがある only: not することがある ("sometimes"), お願いしたいことがある, いいことがあった.
  'koto-ga-aru': (pieces, highlight) => {
    const verb = verbBefore(pieces, highlight);
    const last = pieces[Math.max(...highlight)].text;
    return (
      ends(pieces, highlight) &&
      after(['Past'])(pieces, highlight) &&
      !(verb?.kind === 'word' && SOMETHING_HAPPENED.has(verb.match.word.word)) &&
      !/[ただ]$/.test(last)
    );
  },
  'te-kudasai': (pieces, highlight) => ends(pieces, highlight) && !stepped(pieces, highlight, 'Negative'),
  'naide-kudasai': ends,
  nakereba: ends,
  // Not 送ったつもり ("thought I had").
  tsumori: (pieces, highlight) => ends(pieces, highlight) && after(['', 'Negative'])(pieces, highlight),
  // A verb before 前に: not 駅の前に ("in front of").
  'mae-ni': after(['']),
};

export const PILOT_PATTERNS: readonly string[] = Object.keys(PILOT);

export const canAsk = (patternId: string, pieces: readonly Piece[], highlight: readonly number[]): boolean =>
  highlight.length > 0 && (PILOT[patternId]?.(pieces, highlight) ?? false);

/** The permission question only for てもいい asked as a question, with no が or は that could name someone else. */
export function promptFor(patternId: string, pieces: readonly Piece[], highlight: readonly number[]): string {
  if (patternId !== 'te-mo-ii' || !canAsk(patternId, pieces, highlight)) return DEFAULT_PROMPT;
  const rest = pieces.slice(Math.max(...highlight) + 1).map((p) => p.text).join('');
  const asked = /[？?]/.test(rest) || /(か|かな)。?$/.test(rest);
  return asked && !pieces.some((p) => p.text === 'が' || p.text === 'は') ? PERMISSION_PROMPT : DEFAULT_PROMPT;
}
