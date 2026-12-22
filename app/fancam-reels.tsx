import { useIsFocused, useRouter, type Href } from 'expo-router';

import { ReelsScreen } from '@/components/songs/reels/ReelsScreen';

/**
 * Fancam reels (docs/songs.md 11.9), an experiment beside the Reels: TWICE's songs that have no moving video, over silent
 * clips of the members. Full screen, over the tabs.
 */
export default function FancamReelsRoute() {
  const router = useRouter();
  const focused = useIsFocused();
  const back = () => (router.canGoBack() ? router.back() : router.replace('/songs' as Href));
  return (
    <ReelsScreen
      fancams
      focused={focused}
      onBack={back}
      // as in Reels: the page is in a tab, so this screen closes first
      onOpenPattern={(pattern) => {
        back();
        router.push({ pathname: '/lessons/grammar/[id]', params: { id: pattern } }, { withAnchor: true });
      }}
    />
  );
}
