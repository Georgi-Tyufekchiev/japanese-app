import { ExternalLink } from 'lucide-react-native';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { Fonts, IconSize, PRESSED_OPACITY, Spacing, TextStyles, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { isAiTranslation, savedLineSource, savedLineUrl, type SavedLine } from '@/utils/savedLines';

/**
 * A line saved from a video in Onigi Reader (docs/pc-reader.md 5.2): the line in Mincho, the video's English under it,
 * where it is from (a link to the video at that second where one can say it) and its sound. `words` shows the words it
 * was saved for (Words → Saved lines); a tap is `onPress` (the line's page there), a long press `onLongPress` (delete
 * there). One hairline under it, no box.
 */
export function SavedLineRow({
  line,
  words = [],
  onPress,
  onLongPress,
}: {
  line: SavedLine;
  words?: { id: number; word: string; onOpen: () => void }[];
  onPress?: () => void;
  onLongPress?: () => void;
}) {
  const { colors } = useTheme();
  const url = savedLineUrl(line);
  const source = savedLineSource(line);
  return (
    <View style={[styles.row, { borderBottomColor: colors.border }]}>
      <View style={styles.line}>
        <Pressable
          onPress={onPress}
          onLongPress={onLongPress}
          style={({ pressed }) => [styles.main, { opacity: pressed && onPress ? PRESSED_OPACITY : 1 }]}
          accessibilityRole={onPress ? 'button' : undefined}
          accessibilityHint={[onPress ? 'Opens the line with its grammar' : '', onLongPress ? 'Long-press to delete' : ''].filter(Boolean).join('. ') || undefined}
        >
          <Text style={[styles.japanese, { color: colors.text }]}>{line.text}</Text>
          {line.translation ? (
            <Text
              style={[styles.english, { color: colors.textSecondary }]}
              accessibilityLabel={isAiTranslation(line.translationBy) ? `Translated by the AI on the PC, it may be wrong: ${line.translation}` : undefined}
            >
              {isAiTranslation(line.translationBy) ? <Text style={{ color: colors.amberText }}>✦ </Text> : null}
              {line.translation}
            </Text>
          ) : null}
        </Pressable>
        <AudioButton text={line.text} size={IconSize.md} label="Read the line aloud" box={44} />
      </View>
      <View style={styles.from}>
        {words.map(({ id, word, onOpen }) => (
          <Pressable key={id} onPress={onOpen} style={({ pressed }) => [styles.link, { opacity: pressed ? PRESSED_OPACITY : 1 }]} accessibilityRole="link" accessibilityLabel={`Open ${word}`}>
            <Text style={[styles.word, { color: colors.indigoText }]}>{word}</Text>
          </Pressable>
        ))}
        {url ? (
          <Pressable
            onPress={() => void Linking.openURL(url)}
            style={({ pressed }) => [styles.link, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
            accessibilityRole="link"
            accessibilityLabel={`Open the source: ${source}`}
          >
            <ExternalLink color={colors.indigoText} size={IconSize.sm} />
            <Text style={[styles.source, { color: colors.textSecondary }]}>{source}</Text>
          </Pressable>
        ) : (
          <Text style={[styles.source, styles.plain, { color: colors.textSecondary }]}>{source}</Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    paddingTop: Spacing.ms,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  main: {
    flex: 1,
    minHeight: 44,
    justifyContent: 'center',
    gap: Spacing.xs,
  },
  japanese: {
    ...TextStyles.jpRow,
  },
  english: {
    ...TextStyles.rowDetail,
    fontSize: Type.md,
  },
  from: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: Spacing.md,
  },
  link: {
    flexDirection: 'row',
    flexShrink: 1,
    alignItems: 'center',
    gap: Spacing.xs,
    minHeight: 44,
    minWidth: 44,
  },
  word: {
    fontFamily: Fonts.kanji,
    fontSize: Type.body,
  },
  source: {
    ...TextStyles.meta,
    flexShrink: 1,
  },
  plain: {
    paddingBottom: Spacing.ms,
  },
});
