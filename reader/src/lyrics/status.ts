/** What a song panel says when it has no lyrics to show (Apple Music, YouTube). */
export type SongStatus =
  | { kind: 'idle' }
  | { kind: 'waiting' }
  | { kind: 'shown' }
  | { kind: 'none' }
  | { kind: 'notice'; message: string }
  | { kind: 'error'; message: string };
