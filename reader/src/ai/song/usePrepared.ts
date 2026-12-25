import { useEffect, useMemo } from 'react';
import { browser } from 'wxt/browser';

import { sentenceRange, type BrokenLine } from '@/utils/lineJoin';

import type { OverlayStatus } from '../../overlay/store';
import type { SongInfo } from '../../lyrics/store';
import type { LyricLine } from '../../lyrics/types';
import { AI_SETTINGS_KEY } from '../translate';
import { openSong, refreshPreparation, usePrepared, type SongInput } from './client';
import { sourceOf } from './keys';
import type { SongPrepStatus } from './messages';
import type { SongRow } from './plan';

/**
 * A lyrics panel's view of the song's preparation (docs/batch-c-song-translation.md C4): the rows it would send, the
 * status for exactly these lines, and the prepared English by line.
 */

const given = (lyric: LyricLine, english: string | null | undefined) => [english, lyric.translation].find((t) => t?.trim()) ?? null;

/**
 * The rows as sent. A line without English that reads as one sentence with a line that has some is `uncertain`: that
 * English may already be its own.
 */
export function songRows(lyrics: readonly LyricLine[], english: readonly (string | null)[], lines: readonly BrokenLine[]): SongRow[] {
  const own = lyrics.map((lyric, i) => given(lyric, english[i]));
  const some = own.some(Boolean);
  return lyrics.map((lyric, i) => {
    let alignment: SongRow['alignment'] = 'own';
    if (some && !own[i]) {
      const { start, end } = sentenceRange(lines, lyrics, i);
      if (own.slice(start, end).some(Boolean)) alignment = 'uncertain';
    }
    return { text: lyric.text, english: own[i], alignment };
  });
}

const NO_PREPARED: ReadonlyMap<number, string> = new Map();

export interface SongPreparation {
  source: string | null;
  status: SongPrepStatus | null;
  prepared: ReadonlyMap<number, string>;
}

export function useSongPreparation(
  song: SongInfo | null,
  lyrics: readonly LyricLine[],
  english: readonly (string | null)[],
  lines: readonly BrokenLine[],
  reading: OverlayStatus['kind'],
): SongPreparation {
  const source = song ? sourceOf(song) : null;
  // With English of the source's own, the sentences across lines have to be read first.
  const ready = !lyrics.some((lyric, i) => given(lyric, english[i])) || (reading === 'loaded' && lines.length >= lyrics.length);
  const input = useMemo<SongInput | null>(() => {
    if (!source || !ready) return null;
    const rows = songRows(lyrics, english, lines);
    return { source, rows, lyrics, key: JSON.stringify([source, rows.map((r) => [r.english, r.alignment])]) };
  }, [source, ready, lyrics, english, lines]);

  useEffect(() => openSong(lyrics, input), [lyrics, input]);

  useEffect(() => {
    const changed = (changes: Record<string, unknown>, area: string) => {
      if (area === 'local' && AI_SETTINGS_KEY in changes) void refreshPreparation();
    };
    browser.storage?.onChanged.addListener(changed);
    return () => browser.storage?.onChanged.removeListener(changed);
  }, []);

  const status = usePrepared((s) => (s.lyrics === lyrics && s.input?.source === source ? s.status : null));
  const prepared = useMemo(() => (status?.rows.length ? new Map(status.rows.map((r) => [r.index, r.english])) : NO_PREPARED), [status]);
  return { source, status, prepared };
}
