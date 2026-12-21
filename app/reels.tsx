import { useIsFocused, useLocalSearchParams, useRouter, type Href } from 'expo-router';

import { ReelsScreen } from '@/components/songs/reels/ReelsScreen';

/** Lyric reels (docs/songs.md 11): full screen, over the tabs. `songId` plays that song only (`at`, ms: it starts on the saved line at that time); without it all songs are mixed. */
export default function ReelsRoute() {
  const { songId, at } = useLocalSearchParams<{ songId?: string; at?: string }>();
  const router = useRouter();
  const focused = useIsFocused();
  const id = songId === undefined ? NaN : Number(songId);
  const atMs = at === undefined || at === '' ? NaN : Number(at);
  return (
    <ReelsScreen
      songId={Number.isInteger(id) && id > 0 ? id : undefined}
      at={Number.isFinite(atMs) && atMs >= 0 ? atMs : undefined}
      focused={focused}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/songs' as Href))}
    />
  );
}
