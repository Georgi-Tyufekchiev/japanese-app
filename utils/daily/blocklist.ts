/**
 * Words the daily games leave out because they read badly in a puzzle (docs/daily-games.md 2). Fragments that are only a
 * prefix, suffix or counter (時半) are dropped by rule (`isFragment`); this list is for what the rule can't see.
 * Keyed by spelling, each with its reason.
 */
export const BLOCKED_WORDS: Readonly<Record<string, string>> = {
  時半: 'a clock-time fragment (3時半), not a word on its own',
};

export const isBlockedWord = (spelling: string): boolean =>
  Object.prototype.hasOwnProperty.call(BLOCKED_WORDS, spelling);

/**
 * Words too vague for a "similar meaning" group in Nakama: WordNet's "be / exist / do / become" senses link them to
 * anything (入る ~ 生きる ~ ある ~ おる), keyed by the text as shown.
 */
export const VAGUE_FOR_MEANING: ReadonlySet<string> = new Set(['ある', 'いる', 'おる', 'する', 'なる', 'できる', 'やる']);
