import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { PRINTS } from '@/assets/prints';
import { RubyText } from '@/components/RubyText';
import { imageOutline, PRESSED_OPACITY, Spacing, TextStyles, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { Road } from '@/utils/roads';
import type { Station } from '@/utils/tokaido';

interface PostcardTileProps {
  road: Road;
  station: Station;
  width: number;
  /** Not reached yet: an outline with the station's name, never its print. */
  locked?: boolean;
  onPress?: () => void;
}

/** A postcard in a grid: the print with the station's name (with its reading) and number under it. */
export function PostcardTile({ road, station, width, locked = false, onPress }: PostcardTileProps) {
  const { colors, isDark } = useTheme();
  const print = { width, height: width / 1.5 };
  const caption = (
    <Text style={[styles.meta, { color: colors.textSecondary }]}>
      {station.index} · {station.romaji}
    </Text>
  );
  const name = [{ text: station.name, reading: station.reading }];

  if (locked) {
    return (
      <View style={{ width }} accessible accessibilityLabel={`${station.name}, ${station.romaji}: not yet`}>
        <View style={[styles.print, styles.locked, print, { borderColor: colors.border }]}>
          <RubyText segments={name} fontSize={Type.body} color={colors.textSecondary} />
        </View>
        {caption}
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [{ width, opacity: pressed ? PRESSED_OPACITY : 1 }]}
      accessibilityRole="button"
      accessibilityLabel={`Postcard from ${station.name}, ${station.romaji}`}
    >
      <Image source={PRINTS[road.id][station.index]} style={[styles.print, imageOutline(isDark), print]} />
      <RubyText segments={name} fontSize={Type.body} style={styles.name} />
      {caption}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  print: {
    borderRadius: 2,
  },
  locked: {
    borderWidth: 1,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: {
    marginTop: Spacing.xs,
  },
  meta: {
    ...TextStyles.meta,
  },
});
