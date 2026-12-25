import { useEffect, useRef, useState, type RefObject } from 'react';

import type { ReelSong } from '@/services/db/songImport';
import type { SongTranslation } from '@/services/db/songTranslations';
import { fillMissingEnglish } from '@/services/songTranslation';
import { hintsCoverSong } from '@/utils/songEnglish';

interface Options {
  songs: readonly ReelSong[];
  stored: ReadonlyMap<string, SongTranslation>;
  /** The PC's English, by slug: a song it covers whole needs none of Apple's. */
  hints: ReadonlyMap<string, Readonly<Record<number, string>>>;
  alive: RefObject<boolean>;
}

/**
 * The line English of the songs. One that has none gets Apple's on-device one (✦) while Reels is open, song by song, the
 * first card's song first; its cards show it as soon as it is there (docs/songs.md 14). A song whose every Japanese line has the
 * PC's English is left alone: Apple's would never be shown.
 */
export function useSongEnglish({ songs, stored, hints, alive }: Options): ReadonlyMap<string, SongTranslation> {
  const [english, setEnglish] = useState(stored);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const without = songs.filter((song) => !stored.has(song.slug) && !hintsCoverSong(song.lines, hints.get(song.slug)));
    const slugs = new Map(without.map((song) => [song.songId, song.slug]));
    void fillMissingEnglish([...slugs.keys()], {
      isCancelled: () => !alive.current,
      onSong: (made) => {
        const slug = slugs.get(made.songId);
        if (alive.current && slug) setEnglish((all) => new Map(all).set(slug, made));
      },
    });
  }, [songs, stored, hints, alive]);
  return english;
}
