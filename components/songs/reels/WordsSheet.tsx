import { Play, X } from 'lucide-react-native';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Fonts, IconSize, PRESSED_OPACITY, Spacing, Type } from '@/constants/theme';
import { glossLabel } from '@/utils/reelsView';
import { rowLabel, type WordRow } from '@/utils/reelsWords';

import { R, Scrim } from './palette';
import { Pips } from './Pips';
import { Sheet } from './Sheet';

interface WordsSheetProps {
  rows: readonly WordRow[];
  /** Words whose three pips just filled (they pulse). */
  pulse: ReadonlySet<number>;
  /** Jump to a card with the word's line and play it. */
  onPlay: (row: WordRow) => void;
  /** Take the word out of My words (the screen offers Undo). */
  onRemove: (row: WordRow) => void;
  onClose: () => void;
  bottomInset: number;
  reduceMotion: boolean;
}

/** One word with furigana over its letters. */
function WordText({ row }: { row: WordRow }) {
  const parts = row.furigana.length > 0 ? row.furigana : [{ text: row.surface, reading: null }];
  const anyReading = parts.some((p) => p.reading);
  return (
    <View style={styles.word}>
      {parts.map((part, n) => (
        <View key={n} style={styles.unit}>
          {anyReading ? (
            <Text style={styles.reading} maxFontSizeMultiplier={1.2}>
              {part.reading ?? ' '}
            </Text>
          ) : null}
          <Text style={styles.base} maxFontSizeMultiplier={1.2}>
            {part.text}
          </Text>
        </View>
      ))}
    </View>
  );
}

/**
 * My words that are in your songs: the word with furigana, its meaning, the song, its three pips; play jumps to a card
 * with its line, the cross takes it out of My words (with Undo).
 */
export function WordsSheet({ rows, pulse, onPlay, onRemove, onClose, bottomInset, reduceMotion }: WordsSheetProps) {
  return (
    <Sheet title={`My words (${rows.length})`} onClose={onClose} bottomInset={bottomInset} reduceMotion={reduceMotion}>
      {rows.length === 0 ? (
        <Text style={styles.empty}>Nothing saved yet. Tap a word in a line.</Text>
      ) : (
        <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
          {rows.map((row) => (
            <View key={row.wordId} style={styles.row}>
              <View style={styles.main} accessible accessibilityLabel={rowLabel(row)}>
                <WordText row={row} />
                {row.gloss ? (
                  <Text style={styles.gloss} maxFontSizeMultiplier={1.3} numberOfLines={2}>
                    {glossLabel(row.gloss)}
                  </Text>
                ) : null}
                <Text style={styles.song} numberOfLines={1} maxFontSizeMultiplier={1.3}>
                  {row.songTitle}
                </Text>
                <Pips count={row.pips} recognised={row.recognised} pulse={pulse.has(row.wordId)} reduceMotion={reduceMotion} />
              </View>
              <Pressable
                onPress={() => onPlay(row)}
                accessibilityRole="button"
                accessibilityLabel={`Play the line of ${row.surface}`}
                style={({ pressed }) => [styles.button, pressed && styles.pressed]}
              >
                <Play size={IconSize.lg} color={R.text} fill={R.text} />
              </Pressable>
              <Pressable
                onPress={() => onRemove(row)}
                accessibilityRole="button"
                accessibilityLabel={`Remove ${row.surface} from My words`}
                style={({ pressed }) => [styles.button, pressed && styles.pressed]}
              >
                <X size={IconSize.lg} color={R.text} strokeWidth={2} />
              </Pressable>
            </View>
          ))}
        </ScrollView>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  empty: {
    fontFamily: Fonts.ui,
    fontSize: Type.md,
    color: R.textSecondary,
    paddingVertical: Spacing.md,
  },
  list: {
    flexGrow: 0,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    // The two 44 pt buttons touch no hit slop, and sit 8 apart.
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Scrim.hairline,
  },
  main: {
    flex: 1,
  },
  word: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  unit: {
    alignItems: 'center',
  },
  reading: {
    fontFamily: Fonts.ui,
    fontSize: Type.xs,
    color: R.textSecondary,
  },
  base: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.xl,
    color: R.text,
  },
  gloss: {
    fontFamily: Fonts.ui,
    fontSize: Type.sm,
    color: R.amberText,
  },
  song: {
    marginTop: 2,
    fontFamily: Fonts.ui,
    fontSize: Type.xs,
    color: R.textSecondary,
  },
  button: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: PRESSED_OPACITY,
  },
});
