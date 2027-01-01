import type { LyricsSource } from '../../lyrics/store';
import { sha256Json } from '../hash';

/**
 * The identities of a song's preparation (docs/batch-c-song-translation.md C1). `songKey` and `contextKey` must stay
 * byte-identical to `scripts/japanese-quality/offline-policy.mjs`, which the reader can't import (Node): the shared
 * vectors in `offline-vectors.json` check both.
 */

export { sha256Json };

export const songKey = (source: string, texts: readonly string[]) => sha256Json(['jp-song-v1', source, texts.map((t) => t.normalize('NFC'))]);

export const contextKey = (texts: readonly string[], i: number) =>
  sha256Json(['jp-context-v1', ...[i - 1, i, i + 1].map((n) => texts[n]?.normalize('NFC') ?? null)]);

/** What a song is, for another device too: only an LRCLIB record says that. Never the title, the video or the timing. */
export const sourceOf = (song: { source: LyricsSource; lrclibId?: number }): string | null =>
  song.source === 'lrclib' && Number.isSafeInteger(song.lrclibId) && song.lrclibId! > 0 ? `lrclib:${song.lrclibId}` : null;
