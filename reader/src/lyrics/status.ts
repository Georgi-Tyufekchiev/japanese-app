/** What a song panel says when it has no lyrics to show (Apple Music, YouTube). */
export type SongStatus =
  | { kind: 'idle' }
  | { kind: 'waiting' }
  | { kind: 'shown' }
  /** `signedOut`: the site says the learner is not signed in, so its own lyrics were not to be had. */
  | { kind: 'none'; signedOut?: boolean }
  /** The video's own captions are shown; the learner may still ask for the song's lyrics instead. */
  | { kind: 'captions' }
  | { kind: 'notice'; message: string }
  /** `retry`: asking again can help (LRCLIB was out of reach). */
  | { kind: 'error'; message: string; retry?: () => void };
