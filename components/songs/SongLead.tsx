import { StyleSheet, Text, View } from 'react-native';

import { AlbumCover } from '@/components/songs/AlbumCover';
import { Fonts, MaxScale, Type, type ThemeColors } from '@/constants/theme';

/** The covers and the numbers of a song list stand in one column this wide. */
export const LEAD_WIDTH = 48;

/** What a song's row starts with: its number on the album, under the album's cover; the video's picture for a song of no known album. */
export function SongLead({ n, videoId, colors }: { n: number | null; videoId: string | null; colors: ThemeColors }) {
  if (n === null) return <AlbumCover videoId={videoId} side={LEAD_WIDTH} colors={colors} />;
  return (
    <View style={styles.box} accessible={false}>
      <Text style={[styles.number, { color: colors.textSecondary }]} maxFontSizeMultiplier={MaxScale.label}>
        {n}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    width: LEAD_WIDTH,
    alignItems: 'center',
  },
  number: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontVariant: ['tabular-nums'],
  },
});
