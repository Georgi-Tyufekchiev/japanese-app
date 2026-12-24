import { EighthNote } from 'lucide-react-native';
import { Image, StyleSheet, View } from 'react-native';

import { IconSize, imageOutline, Radius, type ThemeColors } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

/** An album's cover as a square: the middle of a 16:9 video thumbnail (an audio upload's is the cover between two bars). */
export function AlbumCover({ videoId, side, colors }: { videoId: string | null; side: number; colors: ThemeColors }) {
  const { isDark } = useTheme();
  const width = (side * 16) / 9;
  return (
    <View style={[styles.box, { width: side, height: side, backgroundColor: colors.surface }, imageOutline(isDark)]}>
      {videoId ? (
        <Image source={{ uri: `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg` }} accessible={false} style={{ width, height: side }} />
      ) : (
        <EighthNote color={colors.textSecondary} size={side > 64 ? IconSize.lg : IconSize.md} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderRadius: Radius.sm,
  },
});
