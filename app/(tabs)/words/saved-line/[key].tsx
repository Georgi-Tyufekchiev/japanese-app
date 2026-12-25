import { useLocalSearchParams, useRouter } from 'expo-router';
import { ExternalLink, Play } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { BilingualRow } from '@/components/BilingualRow';
import { confirmDeleteSavedLine } from '@/components/confirmDeleteSavedLine';
import { ExplainSection } from '@/components/explain/ExplainSection';
import { GrammarSheet } from '@/components/GrammarSheet';
import { Section } from '@/components/Section';
import { SentenceCard } from '@/components/SentenceCard';
import { SentencePieces } from '@/components/SentencePieces';
import { ErrorView, LoadingView } from '@/components/StateView';
import { IconSize, PRESSED_OPACITY, ReadingColumn, Spacing, TextStyles, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { breakDownTexts, getSavedLines, getSavedLineWord, type SentenceBreakdown } from '@/services/db';
import { savedLineEnglish, type SavedEnglish } from '@/services/db/savedLineEnglish';
import { findReelsTarget, type ReelsTarget } from '@/services/db/savedLineReels';
import type { Word } from '@/types/kanji';
import { patternsInLine } from '@/utils/grammarPatterns';
import { patternHeading } from '@/utils/patternHeadings';
import { stripRuby } from '@/utils/ruby';
import { groupSavedLines, isAiTranslation, savedLineSource, savedLineUrl, type SavedLineGroup } from '@/utils/savedLines';
import type { Piece } from '@/utils/sentence';
import { sentenceCards } from '@/utils/sentenceCard';

interface Loaded {
  key: string;
  /** The entry this key belongs to (`groupSavedLines`); null when it is gone. */
  entry: SavedLineGroup | null;
  breakdown: SentenceBreakdown | null;
  words: Word[];
  /** The song's English for a line saved without its own (`savedLineEnglish`); shown only. */
  song: SavedEnglish | null;
}

/**
 * One saved line (from a video or song in Onigi Reader), laid out as the breakdown: the line with furigana and sound,
 * its English, its explanation, where it is from, its words (a tap opens the word), the grammar it uses (a tap opens
 * the refresher) and how it is built.
 */
export default function SavedLineScreen() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [pattern, setPattern] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    (async () => {
      const entry = groupSavedLines(await getSavedLines()).find((g) => g.records.some((r) => r.key === key)) ?? null;
      const [breakdown] = entry ? await breakDownTexts([entry.line.text]) : [null];
      const words = await Promise.all((entry?.wordIds ?? []).map(getSavedLineWord));
      const song = entry ? ((await savedLineEnglish([entry.line]).catch(() => null))?.get(entry.line.key) ?? null) : null;
      if (active) setLoaded({ key, entry, breakdown: breakdown ?? null, words: words.filter((w) => w !== null), song });
    })().catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [key, attempt]);

  // The line in Reels, when its song is still in the library. Looked up after the page shows.
  const [reels, setReels] = useState<{ key: string; target: ReelsTarget } | null>(null);
  useEffect(() => {
    let active = true;
    const entry = loaded?.entry;
    if (!entry) return;
    findReelsTarget(entry.line)
      .then((target) => {
        if (active) setReels(target ? { key: loaded.key, target } : null);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [loaded]);

  const pieces = useMemo(() => loaded?.breakdown?.pieces ?? [], [loaded]);
  const patterns = useMemo(() => patternsInLine(pieces), [pieces]);
  const cards = useMemo(() => (pieces.length > 0 ? sentenceCards(pieces) : []), [pieces]);

  if (failed) {
    return (
      <ErrorView
        text="This line could not be loaded."
        onRetry={() => {
          setFailed(false);
          setAttempt((n) => n + 1);
        }}
      />
    );
  }
  if (!loaded || loaded.key !== key) return <LoadingView />;
  const { entry, words: savedFor, song } = loaded;
  if (!entry) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text style={[styles.english, { color: colors.textSecondary }]}>This line is no longer saved.</Text>
      </View>
    );
  }

  const { line, records } = entry;
  const url = savedLineUrl(line);
  const english = line.translation || (song?.english ?? '');
  const ai = isAiTranslation(line.translationBy);
  const creditUrl = song?.url;
  const openWord = (id: number) => router.push({ pathname: '/words/[id]', params: { id: String(id) } });
  const openPiece = (piece: Piece) => piece.kind === 'word' && openWord(piece.match.word.id);
  const words = pieces.filter((p) => p.kind === 'word');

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
          <AudioButton text={line.text} size={IconSize.lg} label="Read the line aloud" box={44} />
        </View>
        {english ? (
          <Text
            style={[styles.english, { color: colors.textSecondary }]}
            accessibilityLabel={ai ? `Translated by the AI on the PC, it may be wrong: ${english}` : undefined}
          >
            {ai ? <Text style={{ color: colors.amberText }}>✦ </Text> : null}
            {english}
          </Text>
        ) : null}
        {song && creditUrl ? (
          <Pressable
            onPress={() => void Linking.openURL(creditUrl)}
            style={({ pressed }) => [styles.link, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
            accessibilityRole="link"
          >
            <Text style={[styles.credit, { color: colors.indigoText }]}>{song.credit}</Text>
          </Pressable>
        ) : song ? (
          <Text style={[styles.credit, { color: colors.textSecondary }]}>{song.credit}</Text>
        ) : null}
      </View>

      <ExplainSection
        line={{ text: line.text, english: english && !ai ? english : null }}
        title={line.sourceTitle || null}
      />

      <View>
        {url ? (
          <Pressable
            onPress={() => void Linking.openURL(url)}
            style={({ pressed }) => [styles.link, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
            accessibilityRole="link"
          >
            <ExternalLink color={colors.indigoText} size={IconSize.sm} />
            <Text style={[styles.sourceText, { color: colors.indigoText }]}>{savedLineSource(line)}</Text>
          </Pressable>
        ) : (
          <Text style={[styles.sourceText, { color: colors.textSecondary }]}>{savedLineSource(line)}</Text>
        )}
        {reels?.key === key ? (
          <Pressable
            onPress={() => router.push({ pathname: '/reels', params: { songId: String(reels.target.songId), line: String(reels.target.line) } })}
            style={({ pressed }) => [styles.link, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
            accessibilityRole="link"
          >
            <Play color={colors.indigoText} size={IconSize.sm} />
            <Text style={[styles.sourceText, { color: colors.indigoText }]}>Open in Reels</Text>
          </Pressable>
        ) : null}
        {savedFor.map((word) => (
          <Pressable
            key={word.id}
            onPress={() => openWord(word.id)}
            style={({ pressed }) => [styles.link, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
            accessibilityRole="link"
          >
            <Text style={[styles.sourceText, { color: colors.indigoText }]}>Saved for {word.word}</Text>
          </Pressable>
        ))}
      </View>

      {words.length > 0 ? (
        <Section title="Words">
          <View>
            {words.map((piece, index) =>
              piece.kind === 'word' ? (
                <BilingualRow
                  key={piece.start}
                  japanese={piece.furigana}
                  english={piece.match.word.meaning}
                  onPress={() => openPiece(piece)}
                  last={index === words.length - 1}
                />
              ) : null,
            )}
          </View>
        </Section>
      ) : null}

      <Section title="Grammar in this line">
        {patterns.length === 0 ? (
          <Text style={[styles.empty, { color: colors.textSecondary }]}>No grammar pattern from the list in this line.</Text>
        ) : (
          <View>
            {patterns.map((p, index) => (
              <BilingualRow
                key={p.id}
                {...patternHeading(p)}
                note={`N${p.level}${p.mnn !== null ? ` · MNN ${p.mnn}` : ''}`}
                onPress={() => setPattern(p.id)}
                accessibilityLabel={`${stripRuby(p.title)}, N${p.level}${p.mnn !== null ? `, Minna no Nihongo lesson ${p.mnn}` : ''}`}
                last={index === patterns.length - 1}
              />
            ))}
          </View>
        )}
      </Section>

      {cards.length > 0 ? (
        <Section title="How it is built">
          <SentenceCard cards={cards} onPressPiece={openPiece} />
        </Section>
      ) : null}
      <Pressable
        onPress={() => confirmDeleteSavedLine(records, savedFor.map((w) => w.word), () => router.back())}
        accessibilityRole="button"
        style={({ pressed }) => [styles.link, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
      >
        <Text style={[styles.delete, { color: colors.vermilionText }]}>Delete saved line</Text>
      </Pressable>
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
    ...ReadingColumn,
    padding: Spacing.md,
    gap: Spacing.lg,
    paddingBottom: Spacing.xl,
  },
  // The line and its English: closer together than the sections below.
  top: {
    gap: Spacing.sm,
  },
  lineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  lineText: {
    flex: 1,
  },
  japanese: {
    ...TextStyles.jpSentence,
  },
  english: {
    ...TextStyles.body,
  },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    maxWidth: '100%',
    gap: Spacing.xs,
    minHeight: 44,
  },
  sourceText: {
    ...TextStyles.rowDetail,
    flexShrink: 1,
  },
  credit: {
    ...TextStyles.meta,
  },
  empty: {
    ...TextStyles.rowDetail,
  },
  delete: {
    ...TextStyles.rowTitle,
  },
});
