import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { ClipboardPaste, Ellipsis, ListChecks, ScanText } from 'lucide-react-native';
import { useCallback, useMemo, useRef, useState, type ReactElement } from 'react';
import { Alert, FlatList, StyleSheet, Text, View } from 'react-native';

import { ActionBar } from '@/components/ActionBar';
import { listCount } from '@/components/AddToListSheet';
import { FilledButton } from '@/components/FilledButton';
import { InfoButton } from '@/components/InfoButton';
import { KanjiGridCard, useKanjiGridColumns } from '@/components/KanjiGridCard';
import { HeaderAction } from '@/components/navigation/HeaderAction';
import { OptionSheet, type Option } from '@/components/OptionSheet';
import { PracticeCountSheet } from '@/components/PracticeCountSheet';
import { SearchField } from '@/components/SearchField';
import { SectionTitle } from '@/components/SectionTitle';
import { SegmentedControl } from '@/components/SegmentedControl';
import { EmptyView, ErrorView, LoadingView } from '@/components/StateView';
import { WordListRow } from '@/components/WordListRow';
import { useWordSelection, WordSelectionBar } from '@/components/WordSelectionBar';
import { encodeSiblings } from '@/components/WordSwiper';
import { Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import {
  addListToMyWords,
  deleteCustomList,
  getCustomList,
  getKanjiInList,
  getWordsInList,
  getWritingQueue,
  getWritingSettings,
  renameCustomList,
  setKanjiInList,
} from '@/services/db';
import { showToast } from '@/store/toastStore';
import { hasNativeInput } from '@/services/nativeInput';
import type { CustomList, KanjiSummary, Word } from '@/types/kanji';
import { encodeWritingSource } from '@/types/review';
import { formsCode } from '@/utils/conjugation';
import { kanjiMatchesFilter, wordMatchesFilter } from '@/utils/listFilter';
import { hasJapanese } from '@/utils/photoWords';
import type { ReviewMode } from '@/utils/wordReview';

interface ListData {
  id: number;
  list: CustomList | null;
  kanji: KanjiSummary[];
  words: Word[];
  /** Kanji in the list to review today: due plus new within the daily limit. */
  left: number;
}

type Part = 'kanji' | 'words';
/** A way to practise the list: writing its kanji, or one of the word drills. */
type Practice = 'writing' | ReviewMode;
type MenuAction = 'rename' | 'mine' | 'delete';

/**
 * One custom list: its name and counts, its kanji and its words as two tabs, the practice that fits the tab as the one
 * button (the others under Options), and rename, add to My words and delete in the header's "⋯" menu.
 */
export default function ListDetailScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const listId = Number(params.id);
  const router = useRouter();
  const { colors } = useTheme();
  const columns = useKanjiGridColumns();
  const [data, setData] = useState<ListData | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Bumped after renames and removals so the focus effect reloads.
  const [revision, setRevision] = useState(0);
  // The search field: narrows the kanji and the words to what matches (client-side, over what is loaded).
  const [filter, setFilter] = useState('');
  // The tab the learner picked; until then the kanji, or the words of a list without any.
  const [picked, setPicked] = useState<Part | null>(null);
  // Which practice is asking "how many?" before it starts.
  const [countFor, setCountFor] = useState<Practice | null>(null);
  const [menu, setMenu] = useState<'menu' | 'options' | null>(null);
  // What a sheet's choice does once the sheet has closed (a prompt or a next sheet can't open before then on iOS).
  const pending = useRef<(() => void) | null>(null);
  const source = useMemo(() => ({ kind: 'list', listId }) as const, [listId]);
  // Select mode for the list's words: mark known, add to My words or another list, remove (WordSelectionBar).
  const { selection, toggle, start, clear, begin } = useWordSelection();

  useFocusEffect(
    useCallback(() => {
      let active = true;
      Promise.all([
        getCustomList(listId),
        getKanjiInList(listId),
        getWordsInList(listId),
        getWritingSettings().then((settings) => getWritingQueue(source, settings.dailyNewLimit)),
      ])
        .then(([list, kanji, words, queue]) => {
          if (!active) return;
          setError(null);
          setData({ id: listId, list, kanji, words, left: queue.due.length + queue.fresh.length });
        })
        .catch((e: unknown) => {
          if (active) setError(e instanceof Error ? e.message : String(e));
        });
      return () => {
        active = false;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps -- revision only triggers a reload
    }, [listId, source, revision]),
  );

  const current = data?.id === listId ? data : null;
  const list = current?.list ?? null;
  const filtering = filter.trim().length > 0;
  const shownKanji = useMemo(
    () => current?.kanji.filter((k) => kanjiMatchesFilter(k, filter)) ?? [],
    [current?.kanji, filter],
  );
  const shownWords = useMemo(
    () => current?.words.filter((w) => wordMatchesFilter(w, filter)) ?? [],
    [current?.words, filter],
  );

  const openKanji = useCallback(
    (kanji: KanjiSummary) => router.push({ pathname: '/words/kanji/[literal]', params: { literal: kanji.literal } }),
    [router],
  );

  const confirmRemove = useCallback(
    (kanji: KanjiSummary) => {
      Alert.alert(`Remove ${kanji.literal} from this list?`, undefined, [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            setKanjiInList(listId, kanji.id, false)
              .then(() => setRevision((r) => r + 1))
              .catch((e: unknown) => Alert.alert('Could not remove', e instanceof Error ? e.message : String(e)));
          },
        },
      ]);
    },
    [listId],
  );

  // The words shown go along, so the word page can swipe to the next / previous one (WordSwiper).
  const openWord = useCallback(
    (word: Word) =>
      router.push({
        pathname: '/words/[id]',
        params: { id: String(word.id), siblings: encodeSiblings(shownWords.map((w) => w.id)) },
      }),
    [router, shownWords],
  );

  if (!current || !list) {
    return (
      <>
        <Stack.Screen options={{ title: '' }} />
        {current ? (
          <EmptyView text="This list no longer exists." action={{ label: 'Back', onPress: () => router.back() }} />
        ) : error ? (
          <ErrorView text={`Couldn’t load the list: ${error}`} onRetry={() => setRevision((r) => r + 1)} />
        ) : (
          <LoadingView />
        )}
      </>
    );
  }

  const rename = () => {
    Alert.prompt(
      'Rename list',
      undefined,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Save',
          onPress: (name?: string) => {
            renameCustomList(listId, name ?? '')
              .then(() => setRevision((r) => r + 1))
              .catch((e: unknown) => Alert.alert('Could not rename', e instanceof Error ? e.message : String(e)));
          },
        },
      ],
      'plain-text',
      list.name,
    );
  };

  const confirmDelete = () => {
    Alert.alert(
      `Delete “${list.name}”?`,
      'Kanji and words keep their progress.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete list',
          style: 'destructive',
          onPress: () => {
            deleteCustomList(listId)
              .then(() => router.back())
              .catch((e: unknown) => Alert.alert('Could not delete', e instanceof Error ? e.message : String(e)));
          },
        },
      ],
    );
  };

  /** Every word of the list becomes a flashcard in My words (their own deck, with its own daily limit). */
  const addAllToMyWords = (count: number) => {
    addListToMyWords(listId)
      .then((added) =>
        showToast(
          added > 0
            ? `${added} words added to My words${count - added > 0 ? ` · ${count - added} were already there` : ''}`
            : 'Already in My words',
        ),
      )
      .catch((e: unknown) => Alert.alert('Could not add words', e instanceof Error ? e.message : String(e)));
  };

  const { kanji, words, left } = current;
  const empty = kanji.length + words.length === 0;
  const part: Part = picked ?? (kanji.length === 0 && words.length > 0 ? 'words' : 'kanji');
  const known = words.filter((w) => w.knowledge === 'known').length;
  const paste = () => router.push({ pathname: '/words/lists/paste', params: { listId: String(listId), name: list.name } });
  const photo = () => router.push({ pathname: '/words/lists/photo-words', params: { listId: String(listId) } });

  // The practice of the tab showing is the one button; the list's other ways are under Options.
  const writing = {
    value: 'writing' as const,
    label: left > 0 ? `Review · ${left}` : 'Practise writing',
  };
  const ways: Option<Practice>[] = [
    ...(kanji.length > 0 ? [writing] : []),
    ...(words.length > 0
      ? [
          { value: 'meaning' as const, label: 'Practise meanings' },
          { value: 'produce' as const, label: 'English to Japanese' },
          ...(words.some((w) => formsCode(w) !== null) ? [{ value: 'forms' as const, label: 'Practise forms' }] : []),
        ]
      : []),
  ];
  const main = ways.find((w) => w.value === (part === 'kanji' ? 'writing' : 'meaning'));
  const others = ways.filter((w) => w !== main);
  const practise = (way: Practice) => {
    // Graded while something is due or new; otherwise practice, as long as the learner picks.
    if (way === 'writing' && left > 0) router.push({ pathname: '/session', params: { source: encodeWritingSource(source) } });
    else setCountFor(way);
  };

  const menuOptions: Option<MenuAction | ''>[] = [
    { value: 'rename', label: 'Rename list' },
    ...(words.length > 0 ? [{ value: 'mine' as const, label: 'Add all words to My words' }] : []),
    { value: 'delete', label: 'Delete list', destructive: true },
  ];
  const menuAction = (action: MenuAction) => {
    if (action === 'rename') rename();
    else if (action === 'delete') confirmDelete();
    else addAllToMyWords(words.length);
  };

  const afterClose = () => {
    const act = pending.current;
    pending.current = null;
    act?.();
  };

  const kanjiRows = (): ReactElement[] =>
    Array.from({ length: Math.ceil(shownKanji.length / columns) }, (_, i) => shownKanji.slice(i * columns, (i + 1) * columns)).map(
      (row) => (
        <View key={`kanji:${row[0].id}`} style={styles.gridRow}>
          {row.map((item) => (
            <KanjiGridCard key={item.id} kanji={item} onPress={openKanji} onLongPress={confirmRemove} columns={columns} />
          ))}
        </View>
      ),
    );
  const wordRows = (): ReactElement[] =>
    shownWords.map((word) => (
      <WordListRow
        key={word.id}
        word={word}
        flat
        onPress={selection ? toggle : openWord}
        onLongPress={selection ? undefined : start}
        selected={selection ? selection.has(word.id) : undefined}
      />
    ));

  const rows: ReactElement[] = [];
  if (filtering) {
    if (shownKanji.length + shownWords.length === 0) {
      rows.push(
        <Text key="none" style={[styles.none, { color: colors.textSecondary }]}>
          No match in this list
        </Text>,
      );
    }
    if (shownKanji.length > 0) {
      rows.push(
        <View key="kanjiTitle" style={styles.matches}>
          <SectionTitle>{`Kanji · ${shownKanji.length} of ${kanji.length}`}</SectionTitle>
        </View>,
        ...kanjiRows(),
      );
    }
    if (shownWords.length > 0) {
      rows.push(
        <View key="wordsTitle" style={styles.matches}>
          <SectionTitle>{`Words · ${shownWords.length} of ${words.length}`}</SectionTitle>
        </View>,
        ...wordRows(),
      );
    }
  } else if (!empty && part === 'kanji') {
    rows.push(
      <View key="kanjiTools" style={styles.tools}>
        {kanji.length > 0 ? (
          <InfoButton
            title="This list’s kanji"
            text="Reviews include what’s due here plus your daily new kanji. Long-press a kanji to remove it."
          />
        ) : null}
        <View style={styles.toolActions}>
          <HeaderAction icon={ClipboardPaste} label="Paste kanji" onPress={paste} accessibilityLabel="Paste kanji" />
        </View>
      </View>,
      ...kanjiRows(),
    );
    if (kanji.length === 0) {
      rows.push(
        <Text key="none" style={[styles.none, { color: colors.textSecondary }]}>
          No kanji yet
        </Text>,
      );
    }
  } else if (!empty) {
    rows.push(
      <View key="wordTools" style={styles.tools}>
        {words.length > 0 ? (
          <InfoButton
            title="This list’s words"
            text={[
              'Meanings: what a word means and how it is read. Forms: one basic form of each verb and adjective.',
              'Long-press a word to select several.',
            ]}
          />
        ) : null}
        <View style={styles.toolActions}>
          {hasNativeInput ? (
            <HeaderAction icon={ScanText} label="From a photo" onPress={photo} accessibilityLabel="Words from a photo" />
          ) : null}
          {words.length > 0 && !selection ? (
            <HeaderAction icon={ListChecks} label="Select" onPress={begin} accessibilityLabel="Select words" />
          ) : null}
        </View>
      </View>,
      ...wordRows(),
    );
    if (words.length === 0) {
      rows.push(
        <Text key="none" style={[styles.none, { color: colors.textSecondary }]}>
          No words yet
        </Text>,
      );
    }
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Stack.Screen
        options={{
          title: '',
          headerRight: () => <HeaderAction icon={Ellipsis} onPress={() => setMenu('menu')} accessibilityLabel="List options" />,
        }}
      />
      <FlatList
        data={rows}
        keyboardShouldPersistTaps="handled"
        keyExtractor={(row) => String(row.key)}
        renderItem={({ item }) => item}
        contentContainerStyle={[styles.content, selection && styles.selecting]}
        ListHeaderComponent={
          <View style={styles.header}>
            <View>
              <Text accessibilityRole="header" style={[hasJapanese(list.name) ? styles.japaneseName : styles.name, { color: colors.text }]}>
                {list.name}
              </Text>
              <Text style={[styles.counts, { color: colors.textSecondary }]}>
                {listCount({ ...list, kanjiCount: kanji.length, wordCount: words.length }, known)}
              </Text>
            </View>
            {empty ? (
              <View style={styles.emptyActions}>
                <FilledButton label="Paste kanji" icon={ClipboardPaste} onPress={paste} />
                {hasNativeInput ? (
                  <FilledButton label="Words from a photo" icon={ScanText} variant="outline" onPress={photo} />
                ) : null}
              </View>
            ) : (
              <>
                <SearchField value={filter} onChangeText={setFilter} placeholder="Japanese, reading or meaning" label="Search this list" />
                {filtering ? null : (
                  <SegmentedControl<Part>
                    segments={[
                      { key: 'kanji', label: `Kanji · ${kanji.length}` },
                      { key: 'words', label: `Words · ${words.length}` },
                    ]}
                    selected={part}
                    onSelect={(next) => {
                      clear();
                      setPicked(next);
                    }}
                    accessibilityLabel="List parts"
                  />
                )}
              </>
            )}
          </View>
        }
      />
      {selection ? (
        <WordSelectionBar
          ids={[...selection]}
          context={{ kind: 'list', listId, name: list.name }}
          onChanged={() => setRevision((r) => r + 1)}
          onClear={clear}
        />
      ) : main ? (
        <ActionBar
          safeArea={false}
          secondary={others.length > 0 ? <FilledButton label="Options" variant="outline" onPress={() => setMenu('options')} /> : null}
        >
          <FilledButton label={main.label} onPress={() => practise(main.value)} />
        </ActionBar>
      ) : others.length > 0 ? (
        // A tab with nothing to practise: the other one's ways are still a tap away.
        <ActionBar safeArea={false}>
          <FilledButton label="Options" variant="outline" onPress={() => setMenu('options')} />
        </ActionBar>
      ) : null}
      <OptionSheet<MenuAction | ''>
        visible={menu === 'menu'}
        title={list.name}
        options={menuOptions}
        selected=""
        onSelect={(value) => {
          if (value) pending.current = () => menuAction(value);
        }}
        onClose={() => setMenu(null)}
        onDismiss={afterClose}
      />
      <OptionSheet<Practice | ''>
        visible={menu === 'options'}
        title="Practise"
        options={others}
        selected=""
        onSelect={(value) => {
          if (value) pending.current = () => practise(value);
        }}
        onClose={() => setMenu(null)}
        onDismiss={afterClose}
      />
      <PracticeCountSheet
        visible={countFor !== null}
        noun={countFor === 'writing' ? 'kanji' : 'words'}
        onStart={(count) =>
          countFor === 'writing'
            ? router.push({ pathname: '/session', params: { source: encodeWritingSource(source), mode: 'practice', count } })
            : router.push({ pathname: '/drills/words', params: { listId: String(listId), mode: countFor ?? 'meaning', count } })
        }
        onClose={() => setCountFor(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.lg,
  },
  selecting: {
    paddingBottom: 160,
  },
  header: {
    gap: Spacing.ms,
  },
  name: {
    ...TextStyles.title,
  },
  japaneseName: {
    ...TextStyles.jpLead,
  },
  counts: {
    ...TextStyles.rowDetail,
  },
  emptyActions: {
    gap: Spacing.ms,
    paddingTop: Spacing.md,
  },
  tools: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.xs,
  },
  toolActions: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    columnGap: Spacing.md,
  },
  // The tiles carry their own gap; pulled out so their edges meet the page's margin.
  gridRow: {
    flexDirection: 'row',
    marginHorizontal: -Spacing.xs,
  },
  matches: {
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.xs,
  },
  none: {
    ...TextStyles.body,
    textAlign: 'center',
    paddingVertical: Spacing.lg,
  },
});
