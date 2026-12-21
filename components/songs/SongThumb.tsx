import { EighthNote } from 'lucide-react-native';
import { Image, StyleSheet, View } from 'react-native';

import { IconSize, imageOutline, Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

const thumbnailUrl = (videoId: string) => `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`;

/** A song's video thumbnail (16:9), or a quiet note for a song without a video. */
export function SongThumb({ videoId, width, height }: { videoId: string | null; width: number; height: number }) {
  const { colors, isDark } = useTheme();
  if (videoId) {
    return (
      <Image
        source={{ uri: thumbnailUrl(videoId) }}
        accessible={false}
        style={[{ width, height, borderRadius: Radius.sm, backgroundColor: colors.surface }, imageOutline(isDark)]}
      />
    );
  }
  return (
    <View style={[styles.blank, { width, height, backgroundColor: colors.surface, borderColor: colors.border }]}>
      <EighthNote color={colors.textSecondary} size={IconSize.md} />
    </View>
  );
}

const styles = StyleSheet.create({
  blank: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
