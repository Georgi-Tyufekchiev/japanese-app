import { useIsFocused, useLocalSearchParams, useRouter, type Href } from 'expo-router';

import { GapGameScreen } from '@/components/songs/gaps/GapGameScreen';

/** The gap game (docs/songs.md 12): full screen, over the tabs. `songId` opens the start screen with that song picked. */
export default function GapsRoute() {
  const { songId } = useLocalSearchParams<{ songId?: string }>();
  const router = useRouter();
  const focused = useIsFocused();
  const id = songId === undefined ? NaN : Number(songId);
  return (
    <GapGameScreen
      songId={Number.isInteger(id) && id > 0 ? id : undefined}
      focused={focused}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/words' as Href))}
    />
  );
}
