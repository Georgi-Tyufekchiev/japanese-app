import { useIsFocused, useLocalSearchParams, useRouter, type Href } from 'expo-router';

import { ReelsScreen } from '@/components/songs/reels/ReelsScreen';
import { setSongsPart } from '@/components/songs/songsTabState';

/** A whole number param, or undefined. */
const wholeParam = (value: string | undefined): number | undefined => {
  const n = value === undefined || value === '' ? NaN : Number(value);
  return Number.isInteger(n) && n >= 0 ? n : undefined;
};

/**
 * Lyric reels (docs/songs.md 11): full screen, over the tabs. `songId` plays that song only, starting on line `line`
 * (`SongLine.i`) or else on the saved line at `at` ms; without `songId` all songs are mixed.
 */
export default function ReelsRoute() {
  const { songId, at, line } = useLocalSearchParams<{ songId?: string; at?: string; line?: string }>();
  const router = useRouter();
  const focused = useIsFocused();
  const id = wholeParam(songId);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/songs' as Href));
  return (
    <ReelsScreen
      songId={id !== undefined && id > 0 ? id : undefined}
      at={wholeParam(at)}
      line={wholeParam(line)}
      focused={focused}
      onBack={back}
      onAddSongs={() => {
        setSongsPart('library');
        back();
        router.navigate('/songs' as Href);
      }}
      onPlayAll={() => router.replace('/reels' as Href)}
      // the reels are over the tabs, the page is in one: they close first (as the grammar drill does)
      onOpenPattern={(pattern) => {
        back();
        router.push({ pathname: '/lessons/grammar/[id]', params: { id: pattern } }, { withAnchor: true });
      }}
    />
  );
}
