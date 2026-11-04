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
