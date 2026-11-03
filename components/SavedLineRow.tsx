import { ExternalLink } from 'lucide-react-native';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { Fonts, Radius, Spacing } from '@/constants/theme';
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
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => [styles.row, { borderBottomColor: colors.border, opacity: pressed && onPress ? 0.6 : 1 }]}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityHint={[onPress ? 'Opens the line with its grammar' : '', onLongPress ? 'Long-press to delete' : ''].filter(Boolean).join('. ') || undefined}
    >
      <View style={styles.text}>
        {word ? (
          <Pressable
            onPress={onOpenWord}
            style={[styles.word, { borderColor: colors.amber }]}
            accessibilityRole="link"
            accessibilityLabel={`Open ${word}`}
          >
            <Text style={[styles.wordText, { color: colors.amber }]}>{word}</Text>
          </Pressable>
        ) : null}
        <Text style={[styles.japanese, { color: colors.text }]}>{line.text}</Text>
        {line.translation ? (
          <Text
            style={[styles.english, { color: colors.textSecondary }]}
            accessibilityLabel={isAiTranslation(line.translationBy) ? `Translated by the AI on the PC, it may be wrong: ${line.translation}` : undefined}
          >
            {isAiTranslation(line.translationBy) ? <Text style={{ color: colors.amber }}>✦ </Text> : null}
            {line.translation}
          </Text>
        ) : null}
        {url ? (
          <Pressable
            onPress={() => void Linking.openURL(url)}
            style={styles.source}
            accessibilityRole="link"
            accessibilityLabel={`Open the video at ${savedLineSource(line)}`}
          >
            <ExternalLink color={colors.indigo} size={13} />
            <Text style={[styles.sourceText, { color: colors.indigo }]}>{savedLineSource(line)}</Text>
          </Pressable>
        ) : (
          <Text style={[styles.sourceText, { color: colors.textSecondary }]}>{savedLineSource(line)}</Text>
        )}
      </View>
      <AudioButton text={line.text} size={18} label="Read the line aloud" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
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
    fontSize: 13,
  },
  japanese: {
    fontFamily: Fonts.ui,
    fontSize: 17,
    lineHeight: 26,
  },
  english: {
    fontFamily: Fonts.latin,
    fontSize: 14,
  },
  source: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  sourceText: {
    fontFamily: Fonts.latin,
    fontSize: 12,
  },
});
