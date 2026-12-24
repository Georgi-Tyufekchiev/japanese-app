import { ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { PatternLinks } from '@/components/breakdown/PatternLinks';
import { KnownToggle } from '@/components/KnownToggle';
import { PitchAccent } from '@/components/PitchAccent';
import { RubyText } from '@/components/RubyText';
import { withNa } from '@/components/RubyWord';
import { pieceFurigana } from '@/components/SentencePieces';
import { WordBadges } from '@/components/WordBadges';
import { WordHeadword } from '@/components/WordHeadword';
import { Fonts, IconSize, leitnerColor, PRESSED_OPACITY, Spacing, TextStyles, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { BreakdownKanji } from '@/services/db';
import { leitnerName, type WordKnowledge } from '@/types/kanji';
import { WORD_GROUP_LABELS, wordGroup } from '@/utils/conjugation';
import { displayForm, wordBadges } from '@/utils/grammarNotes';
import type { GrammarPattern } from '@/utils/grammarPatterns';
import { posLabels } from '@/utils/partOfSpeech';
import type { ReferenceLink } from '@/utils/referencePages';
import type { Piece, WordMatch } from '@/utils/sentence';

/** "noun", "u-verb", ... for the piece's dictionary word. */
function kindLabel(match: WordMatch): string {
  const group = wordGroup(match.word.conjugation);
  if (group) return WORD_GROUP_LABELS[group];
  return posLabels(match.word.senses[0]?.pos ?? []).slice(0, 2).join(' · ');
}

interface WordRowProps {
  piece: Extract<Piece, { kind: 'word' }>;
  match: WordMatch;
  /** The word's part in the sentence ("topic (as for …)"), from the sentence card. */
  role?: string;
  known: boolean;
  onKnownChange: (knowledge: WordKnowledge) => void;
  kanji: Record<string, BreakdownKanji>;
  furigana: boolean;
  onPick: (match: WordMatch) => void;
  onOpenWord: (id: number) => void;
  onOpenKanji: (literal: string) => void;
  patterns: GrammarPattern[];
  onOpenPattern: (pattern: GrammarPattern) => void;
  reference?: ReferenceLink;
}

/**
 * A word of the sentence: as written there, its dictionary form where that differs, the meaning, one line on what it
 * is and does, then how it was conjugated, its pitch, its kanji and where to read more. A tap on the top opens the
 * word; the known check is a target of its own.
 */
export function WordRow({
  piece,
  match,
  role,
  known,
  onKnownChange,
  kanji,
  furigana,
  onPick,
  onOpenWord,
  onOpenKanji,
  patterns,
  onOpenPattern,
  reference,
}: WordRowProps) {
  const { colors, isDark } = useTheme();
  const { word, steps } = match;
  const base = displayForm(word);
  const literals = [...new Set(Array.from(piece.text))].filter((ch) => kanji[ch]);
  const others = [piece.match, ...piece.alternatives].filter((m) => m.word.id !== word.id);

  return (
    <View style={[styles.row, { borderBottomColor: colors.border }]}>
      <View style={styles.top}>
        <Pressable
          onPress={() => onOpenWord(word.id)}
          accessibilityRole="button"
          accessibilityLabel={`${piece.text}: ${base}, ${word.reading}, ${word.meaning}. Open the word`}
          style={({ pressed }) => [styles.main, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
        >
          <View style={styles.japanese}>
            <RubyText segments={pieceFurigana(piece, match)} fontSize={Type.xl} hideReadings={!furigana} />
            {base !== piece.text ? (
              <View style={styles.base}>
                <Text style={[styles.arrow, { color: colors.textSecondary }]}>←</Text>
                <WordHeadword word={word} ruby fontSize={Type.lg} />
              </View>
            ) : null}
          </View>
          <Text style={[styles.meaning, { color: colors.textSecondary }]}>{word.meaning}</Text>
        </Pressable>
        <View style={styles.known}>
          <KnownToggle wordId={word.id} knowledge={known ? 'known' : 'learning'} onChange={onKnownChange} />
        </View>
        <ChevronRight color={colors.textSecondary} size={IconSize.sm} />
      </View>

      <Text style={[styles.meta, { color: colors.textSecondary }]}>{[kindLabel(match), role].filter(Boolean).join(' · ')}</Text>
      <WordBadges badges={wordBadges(word)} />
      {steps.length > 0 ? (
        <Text style={[styles.steps, { color: colors.text }]} accessibilityLabel={`Conjugation: ${base}, then ${steps.join(', then ')}`}>
          {base}
          {steps.map((step, index) => (
            <Text key={index}>
              <Text style={{ color: colors.textSecondary }}> → </Text>
              <Text style={{ color: colors.indigoText }}>{step}</Text>
            </Text>
          ))}
        </Text>
      ) : null}
      <PitchAccent reading={word.reading} accents={word.pitch} fontSize={Type.sm} showName={false} />

      {literals.length > 0 ? (
        <View style={styles.kanjiRow}>
          {literals.map((literal) => {
            const k = kanji[literal];
            return (
              <Pressable
                key={literal}
                onPress={() => onOpenKanji(literal)}
                accessibilityRole="button"
                accessibilityLabel={`${literal}, ${k.meaning}, ${k.box ? leitnerName(k.box) : 'not started'}`}
                style={({ pressed }) => [styles.kanji, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
              >
                <View style={[styles.dot, { backgroundColor: leitnerColor(k.box, isDark) }]} />
                <Text style={[styles.literal, { color: colors.text }]}>{literal}</Text>
                <Text style={[styles.meta, styles.shrink, { color: colors.textSecondary }]}>{k.meaning}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      <PatternLinks patterns={patterns} onOpenPattern={onOpenPattern} reference={reference} />

      {others.length > 0 ? (
        <View>
          <Text style={[styles.meta, { color: colors.textSecondary }]}>Could also be</Text>
          {others.slice(0, 4).map((other) => (
            <Pressable
              key={other.word.id}
              onPress={() => onPick(other)}
              accessibilityRole="button"
              accessibilityLabel={`Use ${other.word.word}, ${other.word.reading}, ${other.word.meaning}`}
              style={({ pressed }) => [styles.other, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
            >
              <Text style={[styles.otherWord, { color: colors.indigoText }]}>
                {withNa(displayForm(other.word), other.word.conjugation)}
                <Text style={[styles.meta, { color: colors.textSecondary }]}> {other.word.reading}</Text>
              </Text>
              <Text style={[styles.meta, { color: colors.textSecondary }]}>{other.word.meaning}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    gap: Spacing.xs,
    paddingVertical: Spacing.ms,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  main: {
    flex: 1,
    minHeight: 44,
    justifyContent: 'center',
    gap: 2,
  },
  japanese: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    columnGap: Spacing.md,
  },
  base: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.sm,
  },
  arrow: {
    ...TextStyles.rowTitle,
  },
  meaning: {
    ...TextStyles.rowDetail,
    fontSize: Type.md,
  },
  known: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meta: {
    ...TextStyles.meta,
  },
  steps: {
    ...TextStyles.rowDetail,
    fontFamily: Fonts.ui,
  },
  kanjiRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: Spacing.lg,
  },
  kanji: {
    flexDirection: 'row',
    flexShrink: 1,
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 44,
    minWidth: 44,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  literal: {
    fontFamily: Fonts.kanji,
    fontSize: Type.xl,
  },
  shrink: {
    flexShrink: 1,
  },
  other: {
    minHeight: 44,
    justifyContent: 'center',
  },
  otherWord: {
    fontFamily: Fonts.kanji,
    fontSize: Type.body,
  },
});
