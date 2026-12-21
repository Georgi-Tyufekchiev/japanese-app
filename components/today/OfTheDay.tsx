import { ChevronRight, Music } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { Section } from '@/components/Section';
import { SentencePieces } from '@/components/SentencePieces';
import { Fonts, IconSize, PRESSED_OPACITY, Spacing, Type, withAlpha } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { markedPieceIndexes, type DailyLyric, type DailySentence } from '@/utils/dailyLines';
import type { Piece } from '@/utils/sentence';

interface OfTheDayProps {
  sentence: DailySentence | null;
  lyric: DailyLyric | null;
  /** A word was tapped in the sentence: its page. */
  onOpenWord: (wordId: number) => void;
  /** The lyric row: Reels on the song at the line (`lyric.link`). */
  onOpenLyric: (link: string) => void;
}

/**
 * Today's quiet card under the kanji of the day (docs/widgets.md, Sentence of the day and Lyric of the day): the
 * sentence with furigana and its English, and the saved song line. A row with nothing to show is left out; no card
 * when both are.
 */
export function OfTheDay({ sentence, lyric, onOpenWord, onOpenLyric }: OfTheDayProps) {
  const { colors } = useTheme();
  if (!sentence && !lyric) return null;
  return (
    <Section title="Of the day">
      <View>
        {sentence ? <SentenceRow sentence={sentence} onOpenWord={onOpenWord} /> : null}
        {sentence && lyric ? <View style={[styles.separator, { backgroundColor: colors.border }]} /> : null}
        {lyric ? <LyricRow lyric={lyric} onOpen={onOpenLyric} /> : null}
      </View>
    </Section>
  );
}

function SentenceRow({ sentence, onOpenWord }: { sentence: DailySentence; onOpenWord: (wordId: number) => void }) {
  const { colors } = useTheme();
  const [tapped, setTapped] = useState<Piece | null>(null);
  const text = sentence.before + sentence.marked + sentence.after;
  const highlight = markedPieceIndexes(sentence.pieces, sentence, sentence.wordId);
  // A tapped word shows its meaning under the sentence; the same word again, or a mark, shows it no more.
  const onPressPiece = (piece: Piece) => setTapped((now) => (piece.kind !== 'word' || now === piece ? null : piece));
  const shown = tapped && tapped.kind === 'word' ? tapped.match.word : null;
  return (
    <View style={styles.row}>
      <View style={styles.body}>
        <SentencePieces pieces={sentence.pieces} fontSize={Type.lg} highlight={highlight} onPressPiece={onPressPiece} />
        <Text style={[styles.secondary, { color: colors.textSecondary }]}>{sentence.english}</Text>
        {shown ? (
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
        ) : null}
      </View>
      <AudioButton text={text} label="Hear the sentence" box={44} />
    </View>
  );
}

function LyricRow({ lyric, onOpen }: { lyric: DailyLyric; onOpen: (link: string) => void }) {
  const { colors } = useTheme();
  const reading = lyric.reading !== lyric.word ? `${lyric.word} ${lyric.reading}` : lyric.word;
  return (
    <Pressable
      onPress={() => onOpen(lyric.link)}
      accessibilityRole="button"
      accessibilityLabel={`${lyric.songTitle}: ${lyric.before}${lyric.marked}${lyric.after}`}
      accessibilityHint="Opens the song in Reels at this line"
      style={({ pressed }) => [styles.row, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
    >
      <View style={styles.body}>
        <View style={styles.song}>
          <Music color={colors.textSecondary} size={IconSize.sm} />
          <Text style={[styles.secondary, styles.songTitle, { color: colors.textSecondary }]} numberOfLines={1}>
            {lyric.songTitle}
          </Text>
        </View>
        <Text style={[styles.line, { color: colors.text }]}>
          {lyric.before}
          {lyric.marked ? <Text style={{ backgroundColor: withAlpha(colors.amber, 0.25) }}>{lyric.marked}</Text> : null}
          {lyric.after}
        </Text>
        <Text style={[styles.secondary, { color: colors.textSecondary }]} numberOfLines={2}>
          <Text style={styles.japanese}>{reading}</Text>
          {` · ${lyric.meaning}`}
        </Text>
        {lyric.translation ? (
          <Text style={[styles.secondary, { color: colors.textSecondary }]}>
            {lyric.translation}
            {lyric.translationBy ? <Text style={styles.credit}>{`  ${lyric.translationBy}`}</Text> : null}
          </Text>
        ) : null}
      </View>
      <ChevronRight color={colors.textSecondary} size={IconSize.sm} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  separator: { height: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, paddingVertical: Spacing.sm },
  body: { flex: 1, gap: Spacing.xs },
  song: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  songTitle: { flex: 1 },
  line: { fontFamily: Fonts.kanji, fontSize: Type.lg, lineHeight: Type.lg * 1.5 },
  japanese: { fontFamily: Fonts.kanji },
  secondary: { fontFamily: Fonts.latin, fontSize: Type.sm, lineHeight: 18 },
  credit: { fontFamily: Fonts.latin, fontSize: Type.xs, lineHeight: 16 },
  meaning: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, minHeight: 44 },
  meaningText: { flex: 1, fontFamily: Fonts.latin, fontSize: Type.md },
});
