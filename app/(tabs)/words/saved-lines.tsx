import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, SectionList, StyleSheet, Text, View } from 'react-native';

import { confirmDeleteSavedLine } from '@/components/confirmDeleteSavedLine';
import { InfoButton } from '@/components/InfoButton';
import { LineRow } from '@/components/savedLines/LineRow';
import { SourceHeader } from '@/components/savedLines/SourceHeader';
import { SearchField } from '@/components/SearchField';
import { SegmentedControl } from '@/components/SegmentedControl';
import { EmptyView, ErrorView, LoadingView } from '@/components/StateView';
import { ReadingColumn, Spacing, TextStyles } from '@/constants/theme';
import { useStackRoutes } from '@/hooks/useStackRoutes';
import { useTheme } from '@/hooks/useTheme';
import { getSavedLines, getSavedLineWords } from '@/services/db';
import { savedLineEnglish, type SavedEnglish } from '@/services/db/savedLineEnglish';
import { useExplain } from '@/services/explain';
import { explainedAmong } from '@/services/keptAnswers';
import type { Word } from '@/types/kanji';
import { explainKey } from '@/utils/explain';
import {
  groupSavedLines,
  lineCount,
  savedLineSectionFact,
  savedLineSections,
  searchSavedLines,
  type SavedLine,
  type SavedLineGroup,
} from '@/utils/savedLines';

interface Loaded {
  lines: SavedLine[];
  words: Map<number, Word>;
}

const isFromSong = (line: SavedLine): boolean => line.sourceKind === 'youtube' || line.sourceKind === 'song';

/** Fewer lines than this fit on a screen or two, so there is nothing to search. */
const SEARCH_FROM = 9;

/**
 * Saved lines (docs/pc-reader.md 5.2): lines saved in Onigi Reader on the PC or in Reels, the same line once
 * (`groupSavedLines`), in a folding section per video or song, the source of the newest line first. A row shows the
 * line and its English only; a tap opens the line's page, long-press deletes it.
 */
export default function SavedLinesScreen() {
  const router = useRouter();
  const routes = useStackRoutes();
  const { colors } = useTheme();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [explained, setExplained] = useState<ReadonlySet<string>>(new Set());
  const [english, setEnglish] = useState<ReadonlyMap<string, SavedEnglish | null>>(new Map());
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'explained'>('all');
  // Only the sections the learner has folded or unfolded; the rest keep their first state.
  const [folds, setFolds] = useState<ReadonlyMap<string, boolean>>(new Map());
  // A song being prepared adds explanations while the list is open.
  const version = useExplain((s) => s.version);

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

  useFocusEffect(
    useCallback(() => {
      let active = true;
      // Only the ✦ marks and their filter depend on this, so the list shows without it.
      explainedAmong(loaded?.lines ?? [])
        .then((keys) => active && setExplained(keys))
        .catch(() => undefined);
      return () => {
        active = false;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps -- `version` asks for the keys again
    }, [version, loaded]),
  );

  // With the song's English filled in where a line has none, as far as it has been looked up: shown and searched only.
  const entries = groupSavedLines(loaded?.lines ?? []).map((entry) => {
    const found = entry.line.translation ? undefined : english.get(entry.line.key);
    return found ? { ...entry, line: { ...entry.line, translation: found.english } } : entry;
  });

  const wordsOf = (entry: SavedLineGroup) => entry.wordIds.flatMap((id) => loaded?.words.get(id) ?? []);
  const isExplained = (entry: SavedLineGroup) => explained.has(explainKey(entry.line.text, entry.line.sourceTitle || null));

  const searchable = entries.length >= SEARCH_FROM;
  const anyExplained = entries.some(isExplained);
  const searching = searchable && query.trim() !== '';
  const onlyExplained = anyExplained && filter === 'explained';
  const filtering = searching || onlyExplained;

  const found = searchSavedLines(onlyExplained ? entries.filter(isExplained) : entries, searching ? query : '', (entry) =>
    wordsOf(entry).flatMap((w) => [w.word, w.reading]),
  );
  // Counted over all sections, so filtering doesn't change which start open.
  const all = savedLineSections(entries);
  const openFirst = (id: string) => all.length <= 2 || id === all[0]?.id;
  const sections = savedLineSections(found).map((section) => {
    // While filtering, what was found is shown: a folded section would hide it.
    const open = filtering || (folds.get(section.id) ?? openFirst(section.id));
    return { ...section, open, fact: savedLineSectionFact(section), data: open ? section.data : [] };
  });

  // While the English of a folded section is still being looked up, "no match" would be a guess.
  const looking = searching && entries.some(({ line }) => !line.translation && isFromSong(line) && !english.has(line.key));

  // Only for the lines of open sections, so a big library doesn't slow the screen; for every line once something is
  // searched for. A new load (each focus) asks again.
  const asked = useRef<{ of: Loaded | null; keys: Set<string> }>({ of: null, keys: new Set() });
  useEffect(() => {
    if (!loaded) return;
    if (asked.current.of !== loaded) asked.current = { of: loaded, keys: new Set() };
    const { keys } = asked.current;
    const wanted = (searching ? entries : sections.flatMap((s) => s.data)).map((entry) => entry.line).filter((line) => !keys.has(line.key));
    if (wanted.length === 0) return;
    for (const line of wanted) keys.add(line.key);
    // A line that was filled in before is looked up by its stored text, which has no English of its own.
    const stored = new Map(groupSavedLines(loaded.lines).map((entry) => [entry.line.key, entry.line]));
    savedLineEnglish(wanted.flatMap((line) => stored.get(line.key) ?? []))
      // Not found and could not be read are the same to the list.
      .catch(() => new Map<string, SavedEnglish>())
      .then((found) =>
        setEnglish((known) => {
          const next = new Map(known);
          for (const { key } of wanted) {
            next.set(key, found.get(key) ?? null);
          }
          return next;
        }),
      )
      .catch(() => undefined);
  });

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

  const about = (
    <InfoButton
      title="Saved lines"
      text={[
        'Lines you explain or save a word from in songs, examples from Words from a photo, and lines from Onigi Reader on your PC.',
        'Long-press a line to delete it. ✦ marks a line with an explanation.',
      ]}
    />
  );

  if (entries.length === 0) return <EmptyView text="No saved lines yet." art={about} />;

  return (
    <SectionList
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
      sections={sections}
      keyExtractor={(entry) => entry.line.key}
      stickySectionHeadersEnabled={false}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      renderSectionHeader={({ section }) => (
        <SourceHeader
          title={section.title}
          fact={section.fact}
          open={section.open}
          onToggle={filtering ? undefined : () => setFolds(new Map(folds).set(section.id, !section.open))}
        />
      )}
      renderItem={({ item: entry }) => {
        const words = wordsOf(entry).map((word) => word.word);
        return (
          <LineRow
            line={entry.line}
            words={words}
            explained={isExplained(entry)}
            onPress={() => router.push(routes.savedLine(entry.line.key))}
            onLongPress={() => confirmDeleteSavedLine(entry.records, words, load)}
          />
        );
      }}
      ListHeaderComponent={
        <View style={styles.top}>
          {searchable ? <SearchField value={query} onChangeText={setQuery} placeholder="Search lines" label="Search saved lines" /> : null}
          {anyExplained ? (
            <SegmentedControl
              segments={[
                { key: 'all', label: 'All' },
                { key: 'explained', label: 'Explained' },
              ]}
              selected={filter}
              onSelect={setFilter}
              accessibilityLabel="Which lines"
            />
          ) : null}
          <View style={styles.countRow}>
            <Text style={[styles.count, { color: colors.textSecondary }]}>{lineCount(entries.length)}</Text>
            {about}
          </View>
        </View>
      }
      ListFooterComponent={
        sections.length === 0 ? <Text style={[styles.none, { color: colors.textSecondary }]}>{looking ? 'Searching…' : 'No lines match.'}</Text> : undefined
      }
    />
  );
}

const styles = StyleSheet.create({
  content: {
    ...ReadingColumn,
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.ms,
    paddingBottom: Spacing.xl,
  },
  top: {
    gap: Spacing.ms,
  },
  countRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  count: {
    ...TextStyles.meta,
    fontVariant: ['tabular-nums'],
  },
  none: {
    ...TextStyles.body,
    paddingTop: Spacing.lg,
    textAlign: 'center',
  },
});
