import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ExternalLink, Play } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { TranslationReviewPanel } from '@/components/songs/TranslationReviewPanel';
import { useSongReviewEntries } from '@/components/songs/useSongReviewEntries';
import { questionedEnglish, teacherContext, useReviewVersion } from '@/services/songReviews';
import { AudioButton } from '@/components/AudioButton';
import { confirmDeleteSavedLine } from '@/components/confirmDeleteSavedLine';
import { LineExplain } from '@/components/explain/LineExplain';
import { FilledButton } from '@/components/FilledButton';
import { GrammarSheet } from '@/components/GrammarSheet';
import { SentencePieces } from '@/components/SentencePieces';
import { ErrorView, LoadingView } from '@/components/StateView';
import { IconSize, PRESSED_OPACITY, ReadingColumn, Spacing, TextStyles, Type } from '@/constants/theme';
import { useStackRoutes } from '@/hooks/useStackRoutes';
import { useTheme } from '@/hooks/useTheme';
import { breakDownTexts, getSavedLines, getSavedLineWord, type SentenceBreakdown } from '@/services/db';
import { savedLineEnglish, savedOccurrences, type SavedOccurrence, type SavedEnglish } from '@/services/db/savedLineEnglish';
import { findReelsTarget, type ReelsTarget } from '@/services/db/savedLineReels';
import { toSongPieces } from '@/services/db/songImport';
import type { Word } from '@/types/kanji';
import { lineBreakdown } from '@/utils/lineBreakdown';
import { groupSavedLines, isAiTranslation, savedLineSource, savedLineUrl, type SavedLineGroup } from '@/utils/savedLines';
import type { Piece } from '@/utils/sentence';

interface Loaded {
  key: string;
  /** The entry this key belongs to (`groupSavedLines`); null when it is gone. */
  entry: SavedLineGroup | null;
  breakdown: SentenceBreakdown | null;
  words: Word[];
  /** The song's English for a line saved without its own (`savedLineEnglish`); shown only. */
  song: SavedEnglish | null;
  destinations: SavedOccurrence[];
}

/**
 * One saved line (from a video or song): the line with furigana and sound, its English, what can be done with it, its
 * breakdown (the same as in Reels), then where it is from.
 */
export default function SavedLineScreen() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const router = useRouter();
  const routes = useStackRoutes();
  const { colors } = useTheme();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [pattern, setPattern] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const reviewVersion = useReviewVersion();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    (async () => {
      const entry = groupSavedLines(await getSavedLines()).find((g) => g.records.some((r) => r.key === key)) ?? null;
      const [breakdown] = entry ? await breakDownTexts([entry.line.text]) : [null];
      const words = await Promise.all((entry?.wordIds ?? []).map(getSavedLineWord));
      const song = entry ? ((await savedLineEnglish([entry.line]).catch(() => null))?.get(entry.line.key) ?? null) : null;
      const destinations = entry && !song?.occurrence ? await savedOccurrences(entry.line).catch(() => []) : [];
      if (active) setLoaded({ key, entry, destinations, breakdown: breakdown ?? null, words: words.filter((w) => w !== null), song });
    })().catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [key, attempt, reviewVersion]);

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
  // Only a person's English may choose what a particle means, or go to the AI: never a machine's.
  const occurrence = loaded?.song?.occurrence;
  const reviewAt = useSongReviewEntries(occurrence?.songId);
  const reviewEntry = occurrence && loaded?.entry ? reviewAt(occurrence.i, loaded.entry.line.text) : undefined;
  const baseline = loaded?.song?.choice ? loaded.song.humanEnglish : loaded?.song?.english;
  const humanEnglish = loaded?.entry && !isAiTranslation(loaded.entry.line.translationBy) ? loaded.entry.line.translation || baseline || null : null;
  const blocks = useMemo(() => lineBreakdown(toSongPieces(pieces), humanEnglish), [pieces, humanEnglish]);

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
  const openWord = (id: number) => router.push(routes.word(id));
  const openPiece = (piece: Piece) => piece.kind === 'word' && openWord(piece.match.word.id);
  const copy = (text: string) =>
    void Clipboard.setStringAsync(text)
      .then(() => Haptics.selectionAsync())
      .catch(() => undefined);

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
      </View>

      {loaded.destinations.length ? (
        <View style={{ gap: Spacing.sm }}>
          <Text style={[TextStyles.rowDetail, { color: colors.textSecondary }]}>
            {loaded.destinations.length > 1 ? 'Choose a lyric to edit in Reels' : 'Edit this lyric in Reels'}
          </Text>
          {loaded.destinations.map((to) => (
            <FilledButton key={to.key} size="small" variant="outline"
              label={`${to.title} · ${Math.floor(to.startMs / 60000)}:${String(Math.floor(to.startMs / 1000) % 60).padStart(2, '0')} · Line ${to.i + 1}`}
              onPress={() => router.push({ pathname: '/reels', params: { songId: String(to.songId), line: String(to.i) } })} />
          ))}
        </View>
      ) : null}
      {reviewEntry ? <TranslationReviewPanel key={reviewEntry.key} entry={reviewEntry} /> : null}
      <LineExplain
        key={key}
        displayedEnglish={english}
        questioned={questionedEnglish(reviewEntry)}
        // The learner's wording replaced this English: it is not sent, also before the review data is read.
        line={{ text: line.text, english: song?.choice ? null : humanEnglish, ...teacherContext(reviewEntry) }}
        title={line.sourceTitle || null}
        blocks={blocks}
        lead={
          reels?.key === key && !loaded.destinations.length ? (
            <FilledButton
              label="Open in Reels"
              icon={Play}
              variant="outline"
              size="small"
              onPress={() => router.push({ pathname: '/reels', params: { songId: String(reels.target.songId), line: String(reels.target.line) } })}
            />
          ) : null
        }
        onGrammar={setPattern}
        onCopy={copy}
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
  delete: {
    ...TextStyles.rowTitle,
  },
});
