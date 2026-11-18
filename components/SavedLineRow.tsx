import { ExternalLink } from 'lucide-react-native';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { Fonts, IconSize, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { isAiTranslation, savedLineSource, savedLineUrl, type SavedLine } from '@/utils/savedLines';

/**
 * A line saved from a video in Onigi Reader (docs/pc-reader.md 5.2): the line, the video's English for it, where it is
 * from (a link to the video at that second where one can say it), and its sound. `word` shows the word it was saved
 * for (Words → Saved lines); a tap is `onPress` (the line's page there), a long press `onLongPress` (delete there).
 */
export function SavedLineRow({
  line,
  word,
  onOpenWord,
  onPress,
  onLongPress,
}: {
  line: SavedLine;
  word?: string | null;
  onOpenWord?: () => void;
  onPress?: () => void;
  onLongPress?: () => void;
}) {
  const { colors } = useTheme();
  const url = savedLineUrl(line);
  return (
    <View style={[styles.row, { borderBottomColor: colors.border }]}>
      <View style={styles.text}>
        {word ? (
          <Pressable
            onPress={onOpenWord}
            style={[styles.word, { borderColor: colors.amber }]}
            accessibilityRole="link"
            accessibilityLabel={`Open ${word}`}
          >
            <Text style={[styles.wordText, { color: colors.amberText }]}>{word}</Text>
          </Pressable>
        ) : null}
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
        {url ? (
          <Pressable
            onPress={() => void Linking.openURL(url)}
            style={styles.source}
            accessibilityRole="link"
            accessibilityLabel={`Open the video at ${savedLineSource(line)}`}
          >
            <ExternalLink color={colors.indigoText} size={IconSize.sm} />
            <Text style={[styles.sourceText, { color: colors.indigoText }]}>{savedLineSource(line)}</Text>
          </Pressable>
        ) : (
          <Text style={[styles.sourceText, { color: colors.textSecondary }]}>{savedLineSource(line)}</Text>
        )}
      </View>
      <AudioButton text={line.text} size={IconSize.md} label="Read the line aloud" />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  main: {
    alignSelf: 'stretch',
    gap: 3,
  },
  text: {
    flex: 1,
    gap: 3,
    alignItems: 'flex-start',
  },
  word: {
    borderWidth: 1,
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing.xs + 2,
    paddingVertical: 1,
  },
  wordText: {
    fontFamily: Fonts.ui,
    fontSize: Type.sm,
  },
  japanese: {
    fontFamily: Fonts.ui,
    fontSize: Type.lg,
    lineHeight: 26,
  },
  english: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
  },
  source: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  sourceText: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
  },
});
