/** What a song panel says when it has no lyrics to show (Apple Music, YouTube). */
export type SongStatus =
  | { kind: 'idle' }
  | { kind: 'waiting' }
  | { kind: 'shown' }
  | { kind: 'none' }
  /** The video's own captions are shown; the learner may still ask for the song's lyrics instead. */
  | { kind: 'captions' }
  | { kind: 'notice'; message: string }
  | { kind: 'error'; message: string };
