import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, SectionList, StyleSheet, Text, View } from 'react-native';

import { InfoButton } from '@/components/InfoButton';
import { SavedLineRow } from '@/components/SavedLineRow';
import { Section } from '@/components/Section';
import { Fonts, SECTION_TITLE_STYLE, Spacing, Type } from '@/constants/theme';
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

  const load = useCallback(() => {
    let active = true;
    Promise.all([getSavedLines(), getSavedLineWords()])
      .then(([lines, words]) => {
        if (active) setLoaded({ lines, words });
      })
      .catch((e: unknown) => Alert.alert('Could not load saved lines', e instanceof Error ? e.message : String(e)));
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
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.indigo} />
      </View>
    );
  }

  return (
    <SectionList
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
      sections={bySource(loaded.lines)}
      keyExtractor={(line) => line.key}
      stickySectionHeadersEnabled={false}
      renderSectionHeader={({ section }) => (
        <Text style={[SECTION_TITLE_STYLE, styles.sectionTitle, { color: colors.textSecondary }]}>{section.title}</Text>
      )}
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
        <Section>
          <View style={styles.headerRow}>
            <Text style={[styles.body, { color: colors.text }]}>
              {loaded.lines.length === 0
                ? 'No saved lines yet'
                : `${loaded.lines.length} ${loaded.lines.length === 1 ? 'line' : 'lines'}, newest first`}
            </Text>
            <InfoButton
              title="Saved lines"
              text={[
                'Save lines in Onigi Reader on your PC, then merge a backup or link the PC to bring them here.',
                'A saved word’s flashcard shows its line on the back. Long-press a line to delete it.',
              ]}
            />
          </View>
        </Section>
      }
    />
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    padding: Spacing.md,
    gap: Spacing.xs,
    paddingBottom: Spacing.xl,
  },
  sectionTitle: {
    marginTop: Spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  body: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    lineHeight: 21,
  },
});
