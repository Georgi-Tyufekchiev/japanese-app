import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, SectionList, StyleSheet, Text, View } from 'react-native';

import { InfoButton } from '@/components/InfoButton';
import { SavedLineRow } from '@/components/SavedLineRow';
import { SectionTitle } from '@/components/SectionTitle';
import { EmptyView, ErrorView, LoadingView } from '@/components/StateView';
import { Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { deleteSavedLine, getSavedLines, getSavedLineWords } from '@/services/db';
import type { Word } from '@/types/kanji';
import type { SavedLine } from '@/utils/savedLines';

interface Loaded {
  lines: SavedLine[];
  words: Map<number, Word>;
}

/** Lines grouped by the video they come from, the group of the newest line first. */
function bySource(lines: readonly SavedLine[]): { title: string; data: SavedLine[] }[] {
  const groups = new Map<string, { title: string; data: SavedLine[] }>();
  for (const line of lines) {
    const id = `${line.sourceKind}:${line.sourceRef}`;
    const group = groups.get(id) ?? { title: line.sourceTitle || line.sourceRef, data: [] };
    group.data.push(line);
    groups.set(id, group);
  }
  return [...groups.values()];
}

/**
 * Saved lines (docs/pc-reader.md 5.2): lines saved in Onigi Reader on the PC, with a word or on their own, newest
 * first, grouped by video. A tap opens the line's page (its words and grammar); its word chip opens the word, its
 * source the video at that second; long-press to delete one.
 */
export default function SavedLinesScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    let active = true;
    Promise.all([getSavedLines(), getSavedLineWords()])
      .then(([lines, words]) => {
        if (!active) return;
        setLoaded({ lines, words });
        setFailed(false);
      })
      .catch((e: unknown) => {
        if (!active) return;
        setFailed(true);
        Alert.alert('Could not load saved lines', e instanceof Error ? e.message : String(e));
      });
    return () => {
      active = false;
    };
  }, []);
  useFocusEffect(load);

  const remove = (line: SavedLine) =>
    Alert.alert('Delete this saved line?', line.text, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          deleteSavedLine(line.key)
            .then(load)
            .catch((e: unknown) => Alert.alert('Could not delete', e instanceof Error ? e.message : String(e)));
        },
      },
    ]);

  if (!loaded) {
    return failed ? (
      <ErrorView
        text="Saved lines could not be loaded."
        onRetry={() => {
          setFailed(false);
          load();
        }}
      />
    ) : (
      <LoadingView />
    );
  }

  const count = loaded.lines.length;
  const about = (
    <InfoButton
      title="Saved lines"
      text={[
        'Save lines in Onigi Reader on your PC, then merge a backup or link the PC to bring them here.',
        'A saved word’s flashcard shows its line on the back. Long-press a line to delete it.',
      ]}
    />
  );

  if (count === 0) return <EmptyView text="No saved lines yet." art={about} />;

  return (
    <SectionList
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
      sections={bySource(loaded.lines)}
      keyExtractor={(line) => line.key}
      stickySectionHeadersEnabled={false}
      renderSectionHeader={({ section }) => <SectionTitle style={styles.sectionTitle}>{section.title}</SectionTitle>}
      renderItem={({ item }) => {
        const word = item.wordId === null ? undefined : loaded.words.get(item.wordId);
        return (
          <SavedLineRow
            line={item}
            word={word?.word ?? null}
            onOpenWord={word ? () => router.push({ pathname: '/words/[id]', params: { id: String(word.id) } }) : undefined}
            onPress={() => router.push({ pathname: '/words/saved-line/[key]', params: { key: item.key } })}
            onLongPress={() => remove(item)}
          />
        );
      }}
      ListHeaderComponent={
        <View style={styles.headerRow}>
          <Text style={[styles.count, { color: colors.textSecondary }]}>
            {count} {count === 1 ? 'line' : 'lines'}, newest first
          </Text>
          {about}
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.ms,
    paddingBottom: Spacing.xl,
  },
  sectionTitle: {
    marginTop: Spacing.lg,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  count: {
    ...TextStyles.meta,
  },
});
