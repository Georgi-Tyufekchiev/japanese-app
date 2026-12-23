import { Play } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { RubyText } from '@/components/RubyText';
import { Fonts, IconSize, PRESSED_OPACITY, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { patternName, type SongPatternLine } from '@/utils/songPatternLines';

/** A line of one of the learner's songs with the lesson's grammar marked in it; a tap plays it in Reels. */
export function SongLineRow({ line, onPress }: { line: SongPatternLine; onPress: () => void }) {
  const { colors } = useTheme();
  const source = [patternName(line.patternId), line.artist, line.title].filter(Boolean).join(' · ');
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[line.text, line.english ? `${line.machine ? 'Machine translation: ' : ''}${line.english}` : null, source].filter(Boolean).join('. ')}
      accessibilityHint="Plays the line in Reels"
      style={({ pressed }) => [styles.row, { borderBottomColor: colors.border, opacity: pressed ? PRESSED_OPACITY : 1 }]}
    >
      <View style={styles.body}>
        <RubyText segments={line.segments} fontSize={Type.lg} highlightRange={line.marks} highlightColor={colors.amberText} />
        {line.english ? (
          <Text style={[styles.small, { color: colors.textSecondary }]}>
            {line.machine ? <Text style={{ color: colors.amberText }}>✦ </Text> : null}
            {line.english}
          </Text>
        ) : null}
        <Text style={[styles.small, { color: colors.textSecondary }]} numberOfLines={1}>
          {source}
        </Text>
      </View>
      <View style={styles.play}>
        <Play color={colors.indigoText} size={IconSize.lg} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  body: {
    flex: 1,
    gap: Spacing.xs,
  },
  play: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  small: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
  },
});
