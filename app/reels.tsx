import { useIsFocused, useLocalSearchParams, useRouter, type Href } from 'expo-router';

import { ReelsScreen } from '@/components/songs/reels/ReelsScreen';
import { setSongsPart } from '@/components/songs/songsTabState';
import { useStackRoutes } from '@/hooks/useStackRoutes';

/** A whole number param, or undefined. */
const wholeParam = (value: string | undefined): number | undefined => {
  const n = value === undefined || value === '' ? NaN : Number(value);
  return Number.isInteger(n) && n >= 0 ? n : undefined;
};

/**
 * Lyric reels (docs/songs.md 11): full screen, over the tabs. `songId` plays that song only, starting on line `line`
 * (`SongLine.i`) or else on the saved line at `at` ms; without `songId` all songs are mixed. `liked=1` plays the liked
 * lines instead, from the one with the key `from`.
 */
export default function ReelsRoute() {
  const { songId, at, line, liked, from } = useLocalSearchParams<{ songId?: string; at?: string; line?: string; liked?: string; from?: string }>();
  const router = useRouter();
  const routes = useStackRoutes();
  const focused = useIsFocused();
  const id = wholeParam(songId);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/songs' as Href));
  return (
    <ReelsScreen
      songId={id !== undefined && id > 0 ? id : undefined}
      at={wholeParam(at)}
      line={wholeParam(line)}
      liked={liked === '1' ? { from } : undefined}
      focused={focused}
      onBack={back}
      onAddSongs={() => {
        setSongsPart('library');
        back();
        router.navigate('/songs' as Href);
      }}
      onPlayAll={() => router.replace('/reels' as Href)}
      // over the reels, which wait paused, so Back returns to the same line
      onOpenPattern={(pattern) => router.push(routes.pattern(pattern))}
    />
  );
}
