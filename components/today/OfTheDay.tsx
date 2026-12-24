import { ChevronRight, Music, Play } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { Section } from '@/components/Section';
import { SentencePieces } from '@/components/SentencePieces';
import { Fonts, IconSize, PRESSED_OPACITY, Spacing, TextStyles, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { markedPieceIndexes, type DailyLyric, type DailySentence } from '@/utils/dailyLines';
import type { Piece } from '@/utils/sentence';

interface OfTheDayProps {
  sentence: DailySentence | null;
  lyric: DailyLyric | null;
  /** A word was tapped in the sentence: its page. */
  onOpenWord: (wordId: number) => void;
  /** The lyric's play button: Reels on the song at the line (`lyric.link`). */
  onOpenLyric: (link: string) => void;
}

/**
 * The sentence of the day and the saved song line (docs/widgets.md), set the same way: hear or play it at the title's
 * end, then the Japanese across the page with furigana, the English under it, and the word it is there for. One with
 * nothing to show is left out.
 */
export function OfTheDay({ sentence, lyric, onOpenWord, onOpenLyric }: OfTheDayProps) {
  const { colors } = useTheme();
  if (!sentence && !lyric) return null;
  return (
    <View style={styles.sections}>
      {sentence ? (
        <Section
          title="Sentence of the day"
          action={
            <View style={styles.action}>
              <AudioButton text={sentence.before + sentence.marked + sentence.after} label="Hear the sentence" box={44} />
            </View>
          }
        >
          <Line line={sentence} onOpenWord={onOpenWord}>
            <Text style={[styles.english, { color: colors.textSecondary }]}>{sentence.english}</Text>
          </Line>
        </Section>
      ) : null}
      {lyric ? (
        <Section
          title="Lyric of the day"
          action={
            <Pressable
              onPress={() => onOpenLyric(lyric.link)}
              accessibilityRole="button"
              accessibilityLabel={`Play ${lyric.songTitle}`}
              accessibilityHint="Opens the song in Reels at this line"
              style={({ pressed }) => [styles.play, styles.action, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
            >
              <Play color={colors.indigo} size={IconSize.lg} />
            </Pressable>
          }
        >
          <Line line={lyric} onOpenWord={onOpenWord}>
            {lyric.translation ? <Text style={[styles.english, { color: colors.textSecondary }]}>{lyric.translation}</Text> : null}
            <View style={styles.song}>
              <Music color={colors.textSecondary} size={IconSize.sm} />
              <Text style={[styles.credit, { color: colors.textSecondary }]}>
                {[lyric.artist, lyric.songTitle].filter(Boolean).join(' · ')}
                {lyric.translation && lyric.translationBy ? ` · ${lyric.translationBy}` : ''}
              </Text>
            </View>
          </Line>
        </Section>
      ) : null}
    </View>
  );
}

interface LineProps {
  line: DailySentence | DailyLyric;
  onOpenWord: (wordId: number) => void;
  children: ReactNode;
}

/** A line with furigana, what is under it, and a word of it with its meaning: the marked one until another is tapped. */
function Line({ line, onOpenWord, children }: LineProps) {
  const { colors } = useTheme();
  const [tapped, setTapped] = useState<Piece | null>(null);
  const highlight = markedPieceIndexes(line.pieces, line, line.wordId);
  const onPressPiece = (piece: Piece) => setTapped((now) => (piece.kind !== 'word' || now === piece ? null : piece));
  const shown = tapped?.kind === 'word' ? tapped.match.word : { id: line.wordId, word: line.word, reading: line.reading, meaning: line.meaning };
  return (
    <View style={styles.body}>
      <SentencePieces pieces={line.pieces} fontSize={Type.xl} highlight={highlight} onPressPiece={onPressPiece} plain />
      {children}
      <Pressable
        onPress={() => onOpenWord(shown.id)}
        accessibilityRole="button"
        accessibilityLabel={`${shown.word}, ${shown.reading}: ${shown.meaning}`}
        accessibilityHint="Opens the word page"
        style={({ pressed }) => [styles.meaning, { borderBottomColor: colors.border, opacity: pressed ? PRESSED_OPACITY : 1 }]}
      >
        <Text style={[styles.meaningText, { color: colors.text }]}>
          <Text style={styles.japanese}>{shown.word}</Text>
          {shown.reading !== shown.word ? ` ${shown.reading}` : ''}
          {` · ${shown.meaning}`}
        </Text>
        <ChevronRight color={colors.textSecondary} size={IconSize.sm} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  sections: { gap: Spacing.lg },
  // The 44 pt targets overlap the title row's margins; the icon sits on the page's right edge.
  action: { marginVertical: -11, marginRight: -10 },
  body: { gap: Spacing.xs },
  play: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  song: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  japanese: { fontFamily: Fonts.kanji, fontSize: Type.body },
  english: { ...TextStyles.rowDetail, fontSize: Type.md, lineHeight: 21 },
  credit: { ...TextStyles.meta, flex: 1 },
  meaning: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.ms,
    minHeight: 52,
    paddingVertical: Spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  meaningText: { flex: 1, ...TextStyles.rowDetail, fontSize: Type.md },
});
