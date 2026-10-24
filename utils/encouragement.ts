/** A short Japanese phrase with its English meaning, for feedback and greetings. */
export interface Phrase {
  ja: string;
  en: string;
}

const PASS_PHRASES: readonly Phrase[] = [
  { ja: 'いいね！', en: 'Nice!' },
  { ja: 'すごい！', en: 'Great!' },
  { ja: '完璧！', en: 'Perfect!' },
  { ja: 'その調子！', en: 'Keep it up!' },
  { ja: 'よし！', en: 'Got it!' },
];

const MISS_PHRASES: readonly Phrase[] = [
  { ja: 'ドンマイ', en: 'No worries' },
  { ja: 'もう一回', en: 'One more time' },
  { ja: '惜しい！', en: 'So close!' },
];

/** Feedback after a graded answer; `n` (e.g. answers so far) varies the phrase without randomness. */
export function feedbackPhrase(passed: boolean, n: number): Phrase {
  const phrases = passed ? PASS_PHRASES : MISS_PHRASES;
  return phrases[((n % phrases.length) + phrases.length) % phrases.length];
}

/** Greeting for the local time of day. */
export function greeting(hour: number): Phrase {
  if (hour >= 5 && hour < 11) return { ja: 'おはよう', en: 'Good morning' };
  if (hour >= 11 && hour < 18) return { ja: 'こんにちは', en: 'Good afternoon' };
  return { ja: 'こんばんは', en: 'Good evening' };
}

/**
 * The teacher's stamp on a finished session: よくできました ("well done") for 80% or better,
 * がんばりました ("good effort") otherwise. Null when nothing was answered.
 */
export function sessionStamp(correct: number, total: number): Phrase | null {
  if (total === 0) return null;
  return correct / total >= 0.8 ? { ja: 'よくできました', en: 'Well done' } : { ja: 'がんばりました', en: 'Good effort' };
}

/**
 * The Review tab's headline: what today holds, always framed forwards. `left` is what is due or new today,
 * `started` how many kanji the learner has started.
 */
export function reviewHeadline(left: number, started: number): Phrase {
  if (started === 0) return { ja: 'はじめよう', en: "Let's begin: write your first kanji" };
  if (left === 0) return { ja: '今日はばっちり！', en: 'All done for today. Practise anything below, or rest' };
  return { ja: '今日も一歩ずつ', en: 'One step at a time' };
}
