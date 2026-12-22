import { useEffect, useRef, useState } from 'react';

import type { ReelSong } from '@/services/db/songImport';
import { setSongOffset } from '@/services/db/songs';
import { effectiveOffsetMs, timingUnsure } from '@/utils/reelsPlay';

/** Each song's lyric offset (the learner's, else a guess from the video's length) and the lengths the player has reported. */
export function useSongTiming(songs: readonly ReelSong[]) {
  const [offsets, setOffsets] = useState<Record<number, number | null>>(() => Object.fromEntries(songs.map((s) => [s.songId, s.offsetMs])));
  const [durations, setDurations] = useState<Record<string, number>>({});
  const live = useRef({ offsets, durations });
  useEffect(() => {
    live.current = { offsets, durations };
  });

  const lengthOf = (song: ReelSong): number | null => (song.videoId ? (live.current.durations[song.videoId] ?? null) : null);
  const offsetOf = (song: ReelSong): number => effectiveOffsetMs(live.current.offsets[song.songId], lengthOf(song), song.durationSec);
  const unsureOf = (song: ReelSong): boolean => timingUnsure(live.current.offsets[song.songId], lengthOf(song), song.durationSec);
  const hasOffset = (song: ReelSong): boolean => live.current.offsets[song.songId] != null;

  const learnLength = (videoId: string, sec: number) => {
    setDurations((d) => (d[videoId] === sec ? d : { ...d, [videoId]: sec }));
    live.current.durations = { ...live.current.durations, [videoId]: sec };
  };
  const storeOffset = async (song: ReelSong, ms: number) => {
    live.current.offsets = { ...live.current.offsets, [song.songId]: ms };
    setOffsets(live.current.offsets);
    await setSongOffset(song.songId, ms).catch(() => undefined);
  };

  /** For the Timing sheet: the offset in use, and whether it is only a guess. */
  const shown = (song: ReelSong): { offsetMs: number; unsure: boolean } => {
    const length = song.videoId ? durations[song.videoId] : null;
    return {
      offsetMs: effectiveOffsetMs(offsets[song.songId], length, song.durationSec),
      unsure: timingUnsure(offsets[song.songId], length, song.durationSec),
    };
  };
  return { lengthOf, offsetOf, unsureOf, hasOffset, learnLength, storeOffset, shown };
}

export type SongTiming = ReturnType<typeof useSongTiming>;
