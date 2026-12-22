import { ChevronRight, Music, Play } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { Section } from '@/components/Section';
import { SentencePieces } from '@/components/SentencePieces';
import { Fonts, IconSize, PRESSED_OPACITY, Spacing, Type } from '@/constants/theme';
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
 * Today's quiet rows under the kanji of the day (docs/widgets.md, Sentence of the day and Lyric of the day): the
 * sentence and the saved song line, set the same way: furigana, the English, the word it is there for. One with nothing
 * to show is left out.
 */
export function OfTheDay({ sentence, lyric, onOpenWord, onOpenLyric }: OfTheDayProps) {
  const { colors } = useTheme();
  if (!sentence && !lyric) return null;
  return (
    <View style={styles.sections}>
      {sentence ? (
        <Section title="Sentence of the day">
          <Line
            line={sentence}
            onOpenWord={onOpenWord}
            action={<AudioButton text={sentence.before + sentence.marked + sentence.after} label="Hear the sentence" box={44} />}
          >
            <Text style={[styles.english, { color: colors.textSecondary }]}>{sentence.english}</Text>
          </Line>
        </Section>
      ) : null}
      {lyric ? (
        <Section title="Lyric of the day">
          <Line
            line={lyric}
            onOpenWord={onOpenWord}
            action={
              <Pressable
                onPress={() => onOpenLyric(lyric.link)}
                accessibilityRole="button"
                accessibilityLabel={`Play ${lyric.songTitle}`}
                accessibilityHint="Opens the song in Reels at this line"
                style={({ pressed }) => [styles.play, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
              >
                <Play color={colors.indigoText} size={IconSize.lg} />
              </Pressable>
            }
          >
            {lyric.translation ? <Text style={[styles.english, { color: colors.textSecondary }]}>{lyric.translation}</Text> : null}
            <View style={styles.song}>
              <Music color={colors.textSecondary} size={IconSize.sm} />
              <Text style={[styles.credit, styles.songTitle, { color: colors.textSecondary }]} numberOfLines={1}>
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
  /** At the right of the line: hear it, or play it. */
  action: ReactNode;
  children: ReactNode;
}

/** A line with furigana, what is under it, and a word of it with its meaning: the marked one until another is tapped. */
function Line({ line, onOpenWord, action, children }: LineProps) {
  const { colors } = useTheme();
  const [tapped, setTapped] = useState<Piece | null>(null);
  const highlight = markedPieceIndexes(line.pieces, line, line.wordId);
  const onPressPiece = (piece: Piece) => setTapped((now) => (piece.kind !== 'word' || now === piece ? null : piece));
  const shown = tapped?.kind === 'word' ? tapped.match.word : { id: line.wordId, word: line.word, reading: line.reading, meaning: line.meaning };
  return (
    <View style={styles.row}>
      <View style={styles.body}>
        <SentencePieces pieces={line.pieces} fontSize={Type.xl} highlight={highlight} onPressPiece={onPressPiece} plain />
        {children}
        <Pressable
          onPress={() => onOpenWord(shown.id)}
          accessibilityRole="button"
          accessibilityLabel={`${shown.word}, ${shown.reading}: ${shown.meaning}`}
          accessibilityHint="Opens the word page"
          style={({ pressed }) => [styles.meaning, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
        >
          <Text style={[styles.meaningText, { color: colors.text }]} numberOfLines={2}>
            <Text style={styles.japanese}>{shown.word}</Text>
            {shown.reading !== shown.word ? ` ${shown.reading}` : ''}
            {` · ${shown.meaning}`}
          </Text>
          <ChevronRight color={colors.textSecondary} size={IconSize.sm} />
        </Pressable>
      </View>
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  sections: { gap: Spacing.xl },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.sm },
  body: { flex: 1, gap: Spacing.xs },
  play: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  song: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  songTitle: { flex: 1 },
  japanese: { fontFamily: Fonts.kanji },
  english: { fontFamily: Fonts.latin, fontSize: Type.md, lineHeight: 21 },
  credit: { fontFamily: Fonts.latin, fontSize: Type.sm, lineHeight: 18 },
  meaning: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, minHeight: 44 },
  meaningText: { flexShrink: 1, fontFamily: Fonts.latin, fontSize: Type.md },
});
