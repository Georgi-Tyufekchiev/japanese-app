import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Fonts, Spacing, Type } from '@/constants/theme';
import type { LearnEntry } from '@/utils/reelsFeed';
import { glossLabel } from '@/utils/reelsView';

import { R, Scrim } from './palette';
import { Pips } from './Pips';
import { Sheet } from './Sheet';

interface WordsSheetProps {
  entries: readonly LearnEntry[];
  /** The song of each entry, by its slug. */
  songTitles: Readonly<Record<string, string>>;
  /** Pips met so far, by word id. */
  meets: ReadonlyMap<number, number>;
  onClose: () => void;
  bottomInset: number;
  reduceMotion: boolean;
}

/** The saved words of the songs, as a plain list (R6 gives it the real Words sheet: play the line, take a word back). */
export function WordsSheet({ entries, songTitles, meets, onClose, bottomInset, reduceMotion }: WordsSheetProps) {
  return (
    <Sheet title={`My words (${entries.length})`} onClose={onClose} bottomInset={bottomInset} reduceMotion={reduceMotion}>
      {entries.length === 0 ? (
        <Text style={styles.empty}>Nothing saved yet. Tap a word in a line.</Text>
      ) : (
        <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
          {entries.map((entry) => {
            const piece = entry.piece;
            const reading = piece.reading && piece.reading !== piece.surface ? piece.reading : null;
            return (
              <View key={entry.wordId} style={styles.row} accessible accessibilityLabel={`${piece.surface}${reading ? `, ${reading}` : ''}, ${glossLabel(piece.gloss)}`}>
                <View style={styles.top}>
                  <Text style={styles.word}>{piece.surface}</Text>
                  {reading ? <Text style={styles.reading}>{reading}</Text> : null}
                </View>
                {piece.gloss ? <Text style={styles.gloss}>{piece.gloss}</Text> : null}
                <Text style={styles.line} numberOfLines={1}>
                  {entry.line.text}
                </Text>
                <View style={styles.meta}>
                  <Text style={styles.song} numberOfLines={1}>
                    {songTitles[entry.slug] ?? ''}
                  </Text>
                  <Pips count={meets.get(entry.wordId) ?? 0} />
                </View>
              </View>
            );
          })}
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
    paddingVertical: Spacing.sm + 2,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Scrim.hairline,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: Spacing.sm,
  },
  word: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.xl,
    color: R.text,
  },
  reading: {
    fontFamily: Fonts.ui,
    fontSize: Type.sm,
    color: R.textSecondary,
  },
  gloss: {
    fontFamily: Fonts.ui,
    fontSize: Type.sm,
    color: R.amberText,
  },
  line: {
    marginTop: 2,
    fontFamily: Fonts.ui,
    fontSize: Type.xs,
    color: R.textSecondary,
  },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  song: {
    flex: 1,
    marginTop: 8,
    fontFamily: Fonts.ui,
    fontSize: Type.xs,
    color: R.textSecondary,
  },
});
