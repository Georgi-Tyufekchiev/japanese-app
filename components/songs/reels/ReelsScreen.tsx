import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';

import { LoadState } from '@/components/songs/LoadState';
import { AlwaysDark } from '@/hooks/useTheme';

import { loadBoot, type Loaded } from './reelsBoot';
import { ReelsPlayer } from './ReelsPlayer';

export interface ReelsScreenProps {
  /** One song's reels; all the songs mixed when omitted. */
  songId?: number;
  /** With `songId`: the time kept with a saved line (`utils/reelsStart.ts`); the reels start on that line. */
  at?: number;
  /** With `songId`: the song line (`SongLine.i`) to start on; tried before `at`. */
  line?: number;
  /** The liked lines, going round, instead of the songs' reels; `from` is the key of the one to start on. */
  liked?: { from?: string };
  /** False while another screen is over this one: the video pauses. */
  focused: boolean;
  /** Back to Songs. */
  onBack: () => void;
  /** Leaves the reels for a grammar pattern's page. */
  onOpenPattern: (id: string) => void;
  /** Leaves for where songs are added (the Songs tab's Library). */
  onAddSongs: () => void;
  /** The mixed reels, in place of this screen. */
  onPlayAll: () => void;
}

/** Lyric reels (docs/songs.md 11): swipe up for the next line of your songs over their video; tap a word, save it. */
export function ReelsScreen(props: ReelsScreenProps) {
  // Always dark (docs/songs.md 11.2): the shared pieces over it and its sheets follow.
  return (
    <AlwaysDark value>
      <Reels {...props} />
    </AlwaysDark>
  );
}

function Reels({ songId, at, line, liked, focused, onBack, onOpenPattern, onAddSongs, onPlayAll }: ReelsScreenProps) {
  const [loaded, setLoaded] = useState<Loaded>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const ofLiked = !!liked;
  const from = liked?.from;
  useEffect(() => {
    let alive = true;
    loadBoot(songId, at, line, ofLiked ? { from } : undefined)
      .then((result) => {
        if (alive) setLoaded(result);
      })
      .catch(() => {
        if (alive) setLoaded({ status: 'failed' });
      });
    return () => {
      alive = false;
    };
  }, [songId, at, line, ofLiked, from, attempt]);

  if (loaded.status === 'ready') return <ReelsPlayer boot={loaded.boot} focused={focused} onBack={onBack} onOpenPattern={onOpenPattern} />;

  const add = { label: 'Add songs', onPress: onAddSongs };
  const playAll = { label: 'Play all songs', onPress: onPlayAll };
  const retry = () => {
    setLoaded({ status: 'loading' });
    setAttempt((n) => n + 1);
  };
  const shown = {
    loading: { message: null, action: undefined },
    failed: { message: 'Could not load your songs', action: { label: 'Try again', onPress: retry } },
    none: { message: 'No songs yet', action: add },
    gone: { message: 'This song is no longer here', action: playAll },
    noLines: {
      message: ofLiked ? 'No liked lines here' : songId === undefined ? 'No lines to study in your songs' : 'No lines to study in this song',
      action: loaded.status === 'noLines' && loaded.others ? playAll : add,
    },
  }[loaded.status];
  return (
    <>
      <StatusBar style="light" />
      <LoadState message={shown.message} action={shown.action} failed={loaded.status === 'failed'} onBack={loaded.status === 'loading' ? undefined : onBack} />
    </>
  );
}
