import { useIsFocused, useLocalSearchParams, useRouter, type Href } from 'expo-router';

import { GapGameScreen } from '@/components/songs/gaps/GapGameScreen';
import { MODES } from '@/components/songs/gaps/modes';
import type { GapMode } from '@/utils/gapRound';

/**
 * The gap game (docs/songs.md 12): full screen, over the tabs. `songId` opens the start screen with that song picked;
 * the Songs tab's Play adds `mode`, `level` and `play=1`, and the round starts at once.
 */
export default function GapsRoute() {
  const { songId, mode, level, play } = useLocalSearchParams<{ songId?: string; mode?: string; level?: string; play?: string }>();
  const router = useRouter();
  const focused = useIsFocused();
  const id = songId === undefined ? NaN : Number(songId);
  return (
    <GapGameScreen
      songId={Number.isInteger(id) && id > 0 ? id : undefined}
      mode={MODES.find((m): m is GapMode => m === mode)}
      level={level === 'one' || level === 'all' ? level : undefined}
      autoPlay={play === '1'}
      focused={focused}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/songs' as Href))}
    />
  );
}
