import { useIsFocused, useLocalSearchParams, useRouter, type Href } from 'expo-router';

import { ReelsScreen } from '@/components/songs/reels/ReelsScreen';

/** Lyric reels (docs/songs.md 11): full screen, over the tabs. `songId` plays that song only; without it all songs are mixed. */
export default function ReelsRoute() {
  const { songId } = useLocalSearchParams<{ songId?: string }>();
  const router = useRouter();
  const focused = useIsFocused();
  const id = songId === undefined ? NaN : Number(songId);
  return (
    <ReelsScreen
      songId={Number.isInteger(id) && id > 0 ? id : undefined}
      focused={focused}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/songs' as Href))}
    />
  );
}
