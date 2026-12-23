import { useIsFocused, useLocalSearchParams, useRouter, type Href } from 'expo-router';

import { GapGameScreen } from '@/components/songs/gaps/GapGameScreen';
import { setSongsPart } from '@/components/songs/songsTabState';

/**
 * The gap game (docs/songs.md 12): full screen, over the tabs. `songId` opens the start screen with that song picked;
 * the Songs tab's Play adds `level` and `play=1`, and the round starts at once.
 */
export default function GapsRoute() {
  const { songId, level, play } = useLocalSearchParams<{ songId?: string; level?: string; play?: string }>();
  const router = useRouter();
  const focused = useIsFocused();
  const id = songId === undefined ? NaN : Number(songId);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/songs' as Href));
  return (
    <GapGameScreen
      songId={Number.isInteger(id) && id > 0 ? id : undefined}
      level={level === 'one' || level === 'all' ? level : undefined}
      autoPlay={play === '1'}
      focused={focused}
      onBack={back}
      onAddSongs={() => {
        setSongsPart('library');
        back();
        router.navigate('/songs' as Href);
      }}
    />
  );
}
