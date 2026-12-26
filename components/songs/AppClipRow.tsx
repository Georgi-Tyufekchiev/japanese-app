import { Linking, Switch } from 'react-native';

import { ListRow } from '@/components/ListRow';
import { AlbumCover } from '@/components/songs/AlbumCover';
import { SWITCH_ON } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { clipOwner, type FootageClip } from '@/utils/footage';

const COVER = 44;

export const openInYouTube = (videoId: string): void => void Linking.openURL(`https://www.youtube.com/watch?v=${videoId}`).catch(() => undefined);

interface AppClipRowProps {
  clip: FootageClip;
  title: string;
  on: boolean;
  onToggle: (on: boolean) => void;
}

/** One of the app's own clips: its picture, its YouTube id, and whether Reels may play it. A tap opens it in YouTube. */
export function AppClipRow({ clip, title, on, onToggle }: AppClipRowProps) {
  const { colors } = useTheme();
  const name = `${clipOwner(clip.who)}, ${title}`;
  return (
    <ListRow
      title={title}
      detail={clip.id}
      leading={<AlbumCover videoId={clip.id} side={COVER} colors={colors} />}
      onPress={() => openInYouTube(clip.id)}
      chevron={false}
      accessibilityLabel={name}
      accessibilityHint="Opens in YouTube"
      accessory={<Switch value={on} onValueChange={onToggle} accessibilityLabel={`Play ${name}`} trackColor={{ true: SWITCH_ON }} />}
    />
  );
}
