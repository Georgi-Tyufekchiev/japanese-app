import { useEffect, useRef, useState } from 'react';

import type { ReelSong } from '@/services/db/songImport';
import { setSongOffset, setSongOffsetMarks } from '@/services/db/songs';
import { loadStarter } from '@/services/songStarter';
import { effectiveOffsetMs, timingUnsure } from '@/utils/reelsPlay';
import { timedLengthSec } from '@/utils/songStarter';
import type { OffsetMark, SongOffset } from '@/utils/songTiming';

/** What the learner set for a song: the shift of the whole song (null: never set) and the lines another one starts at. */
interface Stored {
  baseMs: number | null;
  marks: readonly OffsetMark[];
}
const UNSET: Stored = { baseMs: null, marks: [] };

export interface ShownTiming {
  offset: SongOffset;
  /** The learner has set something (Reset takes it back). */
  isSet: boolean;
  /** Only a guess from the video's length. */
  unsure: boolean;
}

function timingOf(stored: Stored, videoSec: number | null, song: ReelSong): ShownTiming {
  const songSec = timedLengthSec(loadStarter(), song);
  const isSet = stored.baseMs !== null || stored.marks.length > 0;
  return {
    offset: { baseMs: effectiveOffsetMs(stored.baseMs, videoSec, songSec), marks: stored.marks },
    isSet,
    unsure: !isSet && timingUnsure(null, videoSec, songSec),
  };
}

/** Each song's lyric timing (the learner's, else a guess from the video's length) and the lengths the player has reported. */
export function useSongTiming(songs: readonly ReelSong[]) {
  const [stored, setStored] = useState<Record<number, Stored>>(() =>
    Object.fromEntries(songs.map((s) => [s.songId, { baseMs: s.offsetMs, marks: s.offsetMarks ?? [] }])),
  );
  const [durations, setDurations] = useState<Record<string, number>>({});
  const live = useRef({ stored, durations });
  useEffect(() => {
    live.current = { stored, durations };
  });

  const lengthOf = (song: ReelSong): number | null => (song.videoId ? (live.current.durations[song.videoId] ?? null) : null);
  const now = (song: ReelSong): ShownTiming => timingOf(live.current.stored[song.songId] ?? UNSET, lengthOf(song), song);
  const offsetOf = (song: ReelSong): SongOffset => now(song).offset;
  const unsureOf = (song: ReelSong): boolean => now(song).unsure;

  const learnLength = (videoId: string, sec: number) => {
    setDurations((d) => (d[videoId] === sec ? d : { ...d, [videoId]: sec }));
    live.current.durations = { ...live.current.durations, [videoId]: sec };
  };
  /** Keeps what changed. A base that is still the guess stays a guess when only a mark was set. */
  const store = async (song: ReelSong, next: Stored) => {
    const before = live.current.stored[song.songId] ?? UNSET;
    live.current.stored = { ...live.current.stored, [song.songId]: next };
    setStored(live.current.stored);
    if (next.baseMs !== before.baseMs) await setSongOffset(song.songId, next.baseMs).catch(() => undefined);
    if (next.marks !== before.marks && next.marks.length + before.marks.length > 0) await setSongOffsetMarks(song.songId, next.marks).catch(() => undefined);
  };
  const storeOffset = (song: ReelSong, offset: SongOffset, keepGuess = false) => {
    const before = live.current.stored[song.songId] ?? UNSET;
    return store(song, { baseMs: keepGuess && before.baseMs === null ? null : offset.baseMs, marks: offset.marks });
  };
  /** Nothing set any more: the guess from the video's length again. */
  const reset = (song: ReelSong) => store(song, UNSET);

  /** For drawing (the Timing sheet, Settings). */
  const shown = (song: ReelSong): ShownTiming => timingOf(stored[song.songId] ?? UNSET, song.videoId ? (durations[song.videoId] ?? null) : null, song);
  return { lengthOf, offsetOf, unsureOf, learnLength, storeOffset, reset, shown };
}

export type SongTiming = ReturnType<typeof useSongTiming>;
