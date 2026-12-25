import type { SongAsk, SongReason } from '@/utils/songWire';

/**
 * A song the phone asked for (docs/songs.md 18). The link's socket and the queue live in the offscreen document
 * (`phoneQueue.ts`); the model, LRCLIB and storage live in the background script (`phonePort.ts`). One port is one run
 * of one song: closing it stops the run.
 */

export const SONG_PHONE_PORT = 'onigi-song-phone';

export type PhoneRunMessage = ({ type: 'start' } & SongAsk) | { type: 'stop' } | { type: 'ping' };

/** `queued`: another song is being prepared on the PC, so this one waits its turn. */
export type PhoneRunResult =
  | { kind: 'file'; text: string }
  | { kind: 'blocked'; reason: SongReason | 'queued' }
  | { kind: 'failed'; reason: SongReason };

export type PhoneRunReply = { type: 'pong' } | { type: 'progress'; done: number; total: number } | { type: 'end'; result: PhoneRunResult };
