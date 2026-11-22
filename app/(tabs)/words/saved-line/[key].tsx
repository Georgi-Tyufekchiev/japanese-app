import { useLocalSearchParams, useRouter } from 'expo-router';
import { ExternalLink } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { SayItButton } from '@/components/SayIt';
import { GrammarSheet } from '@/components/GrammarSheet';
import { Section } from '@/components/Section';
import { SentenceCard } from '@/components/SentenceCard';
import { SentencePieces } from '@/components/SentencePieces';
import { Fonts, IconSize, jlptTextColor, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { breakDownTexts, getSavedLine, getSavedLineWords, type SentenceBreakdown } from '@/services/db';
import type { Word } from '@/types/kanji';
import { findPattern, GRAMMAR_PATTERNS } from '@/utils/grammarPatterns';
import { isAiTranslation, savedLineSource, savedLineUrl, type SavedLine } from '@/utils/savedLines';
import { lineFurigana, type Piece } from '@/utils/sentence';
import { sentenceCards } from '@/utils/sentenceCard';

interface Loaded {
  key: string;
  line: SavedLine | null;
  breakdown: SentenceBreakdown | null;
  word: Word | null;
}

/**
 * One saved line (from a video or song in Onigi Reader): the line with furigana and its English, where it is from,
 * its words (a tap opens the word), the grammar it uses (a tap opens the refresher) and how it is built.
 */
export default function SavedLineScreen() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [pattern, setPattern] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const line = await getSavedLine(key);
      const [breakdown] = line ? await breakDownTexts([line.text]) : [null];
      const word = line?.wordId != null ? ((await getSavedLineWords()).get(line.wordId) ?? null) : null;
      if (active) setLoaded({ key, line, breakdown: breakdown ?? null, word });
    })().catch(() => active && setLoaded({ key, line: null, breakdown: null, word: null }));
    return () => {
      active = false;
    };
  }, [key]);

  const pieces = useMemo(() => loaded?.breakdown?.pieces ?? [], [loaded]);
  const patterns = useMemo(() => GRAMMAR_PATTERNS.filter((p) => findPattern(p, pieces).length > 0), [pieces]);
  const cards = useMemo(() => (pieces.length > 0 ? sentenceCards(pieces) : []), [pieces]);

  if (!loaded || loaded.key !== key) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.indigo} />
      </View>
    );
  }
  const { line, word } = loaded;
  if (!line) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text style={[styles.english, { color: colors.textSecondary }]}>This line is no longer saved.</Text>
      </View>
    );
  }

  const url = savedLineUrl(line);
  const openWord = (id: number) => router.push({ pathname: '/words/[id]', params: { id: String(id) } });
  const openPiece = (piece: Piece) => piece.kind === 'word' && openWord(piece.match.word.id);

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <View style={styles.top}>
        <View style={styles.lineRow}>
          <View style={styles.lineText}>
            {pieces.length > 0 ? (
              <SentencePieces pieces={pieces} fontSize={Type.xl} onPressPiece={openPiece} />
            ) : (
              <Text style={[styles.japanese, { color: colors.text }]}>{line.text}</Text>
            )}
          </View>
          <View style={styles.voice}>
            <AudioButton text={line.text} size={IconSize.md} label="Read the line aloud" box={44} />
            <SayItButton
              spoken={line.text}
              segments={pieces.length > 0 ? lineFurigana(line.text, pieces) : [{ text: line.text }]}
              line
              label="Say the line"
              box={44}
            />
          </View>
        </View>
        {line.translation ? (
          <Text
            style={[styles.english, { color: colors.textSecondary }]}
            accessibilityLabel={isAiTranslation(line.translationBy) ? `Translated by the AI on the PC, it may be wrong: ${line.translation}` : undefined}
          >
            {isAiTranslation(line.translationBy) ? <Text style={{ color: colors.amberText }}>✦ </Text> : null}
            {line.translation}
          </Text>
        ) : null}
        <View style={styles.meta}>
          {url ? (
            <Pressable onPress={() => void Linking.openURL(url)} style={styles.source} accessibilityRole="link">
              <ExternalLink color={colors.indigoText} size={IconSize.sm} />
              <Text style={[styles.sourceText, { color: colors.indigoText }]}>{savedLineSource(line)}</Text>
            </Pressable>
          ) : (
            <Text style={[styles.sourceText, { color: colors.textSecondary }]}>{savedLineSource(line)}</Text>
          )}
          {word ? (
            <Pressable onPress={() => openWord(word.id)} style={[styles.chip, { borderColor: colors.amber }]} accessibilityRole="link">
              <Text style={[styles.chipText, { color: colors.amberText }]}>Saved for {word.word}</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      <Section title="Grammar in this line">
        {patterns.length === 0 ? (
          <Text style={[styles.empty, { color: colors.textSecondary }]}>No grammar pattern from the list in this line.</Text>
        ) : (
          <View style={styles.chips}>
            {patterns.map((p) => (
              <Pressable
                key={p.id}
                onPress={() => setPattern(p.id)}
                accessibilityRole="button"
                accessibilityLabel={`${p.title}, N${p.level}${p.mnn !== null ? `, Minna no Nihongo lesson ${p.mnn}` : ''}`}
                style={({ pressed }) => [styles.pattern, { borderColor: colors.border, backgroundColor: pressed ? colors.border : colors.surface }]}
              >
                <Text style={[styles.patternTitle, { color: colors.text }]}>{p.title.split(' — ')[0]}</Text>
                <Text style={[styles.patternTag, { color: jlptTextColor(p.level, isDark) }]}>
                  N{p.level}
                  {p.mnn !== null ? <Text style={{ color: colors.textSecondary }}> · MNN {p.mnn}</Text> : null}
                </Text>
              </Pressable>
            ))}
          </View>
        )}
      </Section>

      {cards.length > 0 ? <SentenceCard cards={cards} onPressPiece={openPiece} /> : null}
      <GrammarSheet patternId={pattern} onClose={() => setPattern(null)} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.md,
  },
  content: {
    padding: Spacing.md,
    gap: Spacing.xl,
    paddingBottom: Spacing.xl,
  },
  // The line, its English and where it is from: closer together than the sections below.
  top: {
    gap: Spacing.md,
  },
  lineRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.sm,
  },
  voice: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  lineText: {
    flex: 1,
  },
  japanese: {
    fontFamily: Fonts.ui,
    fontSize: Type.xl,
    lineHeight: 32,
  },
  english: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    lineHeight: 21,
  },
  meta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  source: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  sourceText: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
  },
  chip: {
    borderWidth: 1,
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing.xs + 2,
    paddingVertical: 1,
  },
  chipText: {
    fontFamily: Fonts.ui,
    fontSize: Type.sm,
  },
  empty: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  pattern: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: Spacing.xs + 2,
    gap: 2,
  },
  patternTitle: {
    fontFamily: Fonts.ui,
    fontSize: Type.md,
  },
  patternTag: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    fontWeight: '600',
  },
});
