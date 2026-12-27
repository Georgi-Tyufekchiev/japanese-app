import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { BookMarked, FileUp, GraduationCap, ListPlus, Plus, Star } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react';
import { Alert, FlatList, StyleSheet, Text, View } from 'react-native';

import { listCount } from '@/components/AddToListSheet';
import { InfoButton } from '@/components/InfoButton';
import { ListName } from '@/components/ListName';
import { ListRow } from '@/components/ListRow';
import { ListSearchResults } from '@/components/ListSearchResults';
import { HeaderAction } from '@/components/navigation/HeaderAction';
import { OptionSheet, type Option } from '@/components/OptionSheet';
import { SearchField } from '@/components/SearchField';
import { SectionTitle } from '@/components/SectionTitle';
import { ErrorView, LoadingView } from '@/components/StateView';
import { ReadingColumn, Spacing, TextStyles } from '@/constants/theme';
import { useStackRoutes } from '@/hooks/useStackRoutes';
import { useTheme } from '@/hooks/useTheme';
import {
  addCoreLists,
  addCourseLists,
  countMyWords,
  createCustomList,
  findInLists,
  getCourseLessons,
  getCustomLists,
  getGrammarSettings,
  getListKnownCounts,
  type ListSearchResults as FoundInLists,
} from '@/services/db';
import { showToast } from '@/store/toastStore';
import { hasNativeInput } from '@/services/nativeInput';
import { COURSE_PRESETS } from '@/utils/coursePresets';
import { isCourseList } from '@/utils/listSections';
import type { CustomList, KanjiSummary, Word } from '@/types/kanji';

interface Loaded {
  lists: CustomList[];
  known: Map<number, number>;
  myWords: number;
  /** The lesson the learner is at (Lessons tab), for the lesson page row. */
  myLesson: number | null;
  /** The names of the lists lesson pages are linked to. */
  linked: string[];
  /** Per course, the lessons whose page has words (the preset's or the notes'), for "Add course lists". */
  courseLessons: Record<string, number[]>;
}

type AddAction = 'new' | 'import' | 'photo';

const ADD_OPTIONS: Option<AddAction | ''>[] = [
  { value: 'new', label: 'New list' },
  { value: 'import', label: 'Import words', detail: 'Shirabe Jisho, TSV or CSV' },
  // Reading text from a picture needs the installed app (modules/kanji-input).
  ...(hasNativeInput ? [{ value: 'photo' as const, label: 'Words from a photo', detail: 'A word table from your lessons' }] : []),
];

/**
 * All custom lists: the learner's own (with My words first), then the course's. The header's + creates a list or brings
 * words in; a search finds a word or kanji and says which lists (and My words) hold it.
 */
export default function ListsScreen() {
  const router = useRouter();
  // A lesson page's "Add course lists": the sheet opens at that lesson, once.
  const { addLesson } = useLocalSearchParams<{ addLesson?: string }>();
  const [asked, setAsked] = useState<string | null>(null);
  const routes = useStackRoutes();
  const { colors } = useTheme();
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The search field above the lists: with text, the matches replace the lists.
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<FoundInLists | null>(null);
  const [adding, setAdding] = useState(false);
  const [pickingCourse, setPickingCourse] = useState(false);
  // What a sheet's choice does once the sheet has closed (a prompt opened before then gets no keyboard on iOS).
  const pending = useRef<AddAction | null>(null);
  // Bumped after adding course lists or a retry so the focus effect's loader runs again.
  const [revision, setRevision] = useState(0);

  // Reload on focus: renames, deletions and kanji added elsewhere change names and counts.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      Promise.all([
        getCustomLists(),
        getListKnownCounts(),
        countMyWords(),
        getGrammarSettings(),
        Promise.all(COURSE_PRESETS.map((p) => getCourseLessons(p))),
      ])
        .then(([lists, known, myWords, grammar, lessons]) => {
          if (!active) return;
          setError(null);
          setData({
            lists,
            known,
            myWords,
            myLesson: grammar.lesson,
            linked: Object.values(grammar.lessonLists ?? {}),
            courseLessons: Object.fromEntries(COURSE_PRESETS.map((p, i) => [p.id, lessons[i]])),
          });
        })
        .catch((e: unknown) => {
          if (active) setError(e instanceof Error ? e.message : String(e));
        });
      return () => {
        active = false;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps -- revision only triggers a reload
    }, [revision]),
  );

  const lessonAsked = addLesson ? `${COURSE_PRESETS[0].id}:${addLesson}` : null;
  if (lessonAsked && data && asked !== lessonAsked) {
    setAsked(lessonAsked);
    setPickingCourse(true);
  }

  // Search the lists' words and kanji. Runs again when the lists reload (on focus, after a change elsewhere).
  const searching = query.trim().length > 0;
  useEffect(() => {
    if (!searching) return;
    let active = true;
    findInLists(query)
      .then((results) => {
        if (active) setFound(results);
      })
      .catch((e: unknown) => Alert.alert('Could not search the lists', e instanceof Error ? e.message : String(e)));
    return () => {
      active = false;
    };
  }, [query, searching, data]);

  // One option per "up to lesson N" of each course ("Minna no Nihongo I · lessons 1–8", lessons with words on their
  // page), then the core vocabulary in steps of 500.
  const courseOptions = [
    ...COURSE_PRESETS.flatMap((preset) =>
      [...(data?.courseLessons[preset.id] ?? [])].reverse().map((lesson) => ({
        value: `${preset.id}:${lesson}`,
        label: `${preset.title} · lessons 1–${lesson}`,
      })),
    ),
    ...[500, 1000, 1500].map((size) => ({
      value: `core:${size}`,
      label: `Core vocabulary · the ${size.toLocaleString()} most common words`,
    })),
  ];
  // The lesson asked for comes first, ticked: the sheet is long.
  if (lessonAsked) courseOptions.sort((a, b) => Number(b.value === lessonAsked) - Number(a.value === lessonAsked));

  const addCourse = async (value: string) => {
    setPickingCourse(false);
    const [id, lesson] = value.split(':');
    if (id === 'core') {
      try {
        const result = await addCoreLists(Number(lesson));
        setRevision((r) => r + 1);
        showToast(`Core vocabulary added · ${result.words} words in ${result.lists} ${result.lists === 1 ? 'list' : 'lists'}`);
      } catch (e) {
        Alert.alert('Could not add core lists', e instanceof Error ? e.message : String(e));
      }
      return;
    }
    const preset = COURSE_PRESETS.find((p) => p.id === id);
    if (!preset) return;
    try {
      const result = await addCourseLists(preset, Number(lesson));
      setRevision((r) => r + 1);
      const done = `${result.words} words added to ${result.lists} lesson ${result.lists === 1 ? 'list' : 'lists'}`;
      const rest =
        (result.removedOldLists > 0 ? `\n\nRemoved ${result.removedOldLists} old per-lesson lists.` : '') +
        (result.movedKanji > 0 ? ` Their ${result.movedKanji} kanji are now in “${preset.short} · kanji”.` : '') +
        (result.missing.length > 0 ? `\n\nNot in the dictionary: ${result.missing.join('、')}` : '');
      // More than one line stays on screen until read.
      if (rest) Alert.alert('Course lists added', done + rest);
      else showToast(`Course lists added · ${done}`);
    } catch (e) {
      Alert.alert('Could not add course lists', e instanceof Error ? e.message : String(e));
    }
  };

  const openList = (id: number) => router.push(routes.list(id));
  // My words is the Words tab's screen (the `mine` deck), not a list of its own.
  const openMyWords = () => router.push(routes.myWords());
  const openWord = (word: Word) => router.push(routes.word(word.id));
  const openKanji = (kanji: KanjiSummary) =>
    router.push(routes.kanji.page(kanji.literal));

  const create = async (typed: string) => {
    const name = typed.trim();
    if (!name) return;
    const existing = data?.lists.find((list) => list.name.toLowerCase() === name.toLowerCase());
    if (existing) {
      Alert.alert('List already exists', `You already have “${existing.name}”.`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Open it', onPress: () => openList(existing.id) },
      ]);
      return;
    }
    try {
      openList(await createCustomList(name));
    } catch (e) {
      Alert.alert('Could not create list', e instanceof Error ? e.message : String(e));
    }
  };

  const newList = () =>
    Alert.prompt('New list', undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Create', onPress: (name?: string) => void create(name ?? '') },
    ]);

  const run = (action: AddAction) => {
    if (action === 'new') newList();
    else if (action === 'import') router.push(routes.importWords());
    else router.push(routes.photoWords());
  };

  const header = (
    <Stack.Screen
      options={{ headerRight: () => <HeaderAction icon={Plus} onPress={() => setAdding(true)} accessibilityLabel="Add a list or words" /> }}
    />
  );

  if (!data) {
    return (
      <>
        {header}
        {error ? (
          <ErrorView text={`Couldn’t load your lists: ${error}`} onRetry={() => setRevision((r) => r + 1)} />
        ) : (
          <LoadingView />
        )}
      </>
    );
  }

  const course = data.lists.filter((l) => isCourseList(l.name, data.linked));
  const own = data.lists.filter((l) => !isCourseList(l.name, data.linked));
  const listRow = (list: CustomList) => {
    const count = listCount(list, data.known.get(list.id));
    return (
      <ListRow
        key={`list:${list.id}`}
        title={list.name}
        titleNode={<ListName name={list.name} />}
        detail={count}
        onPress={() => openList(list.id)}
        accessibilityLabel={`${list.name}, ${count}`}
      />
    );
  };

  const rows: ReactElement[] = [
    <View key="search" style={styles.search}>
      <SearchField value={query} onChangeText={setQuery} placeholder="Japanese, reading or meaning" label="Search your lists" />
    </View>,
  ];
  if (searching) {
    rows.push(
      found ? (
        <ListSearchResults
          key="found"
          results={found}
          onOpenWord={openWord}
          onOpenKanji={openKanji}
          onOpenList={openList}
          onOpenMyWords={openMyWords}
        />
      ) : (
        <LoadingView key="finding" />
      ),
    );
  } else {
    rows.push(
      <View key="ownTitle" style={styles.heading}>
        <SectionTitle>Your lists</SectionTitle>
        <InfoButton
          title="Lists"
          text="Group kanji and words you study together, such as a textbook lesson. Add them from a kanji’s or word’s page with “Add to list”."
        />
      </View>,
      <ListRow key="mine" title="My words" icon={Star} value={data.myWords} onPress={openMyWords} />,
      ...own.map(listRow),
    );
    if (own.length === 0) {
      rows.push(
        <ListRow key="new" title="New list" icon={ListPlus} onPress={newList} chevron={false} />,
        <ListRow key="import" title="Import words" icon={FileUp} onPress={() => router.push(routes.importWords())} />,
      );
    }
    rows.push(
      <View key="courseTitle" style={[styles.heading, styles.section]}>
        <SectionTitle>Course</SectionTitle>
      </View>,
      <ListRow
        key="lesson"
        title={`Lesson ${data.myLesson ?? 1} page`}
        detail="Words, kanji, grammar, lines"
        icon={GraduationCap}
        onPress={() =>
          router.push(routes.lesson(data.myLesson ?? 1))
        }
      />,
      ...course.map(listRow),
      <ListRow
        key="addCourse"
        title="Add course lists"
        detail="A list per lesson, with your notes’ words"
        icon={BookMarked}
        onPress={() => setPickingCourse(true)}
        chevron={false}
      />,
    );
  }

  return (
    <>
      {header}
      <FlatList
        style={{ backgroundColor: colors.background }}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        data={rows}
        keyExtractor={(row) => String(row.key)}
        renderItem={({ item }) => item}
        ListFooterComponent={
          error ? <Text style={[styles.error, { color: colors.textSecondary }]}>Couldn’t refresh: {error}</Text> : undefined
        }
      />
      <OptionSheet<AddAction | ''>
        visible={adding}
        title="Add"
        options={ADD_OPTIONS}
        selected=""
        onSelect={(value) => {
          pending.current = value || null;
        }}
        onClose={() => setAdding(false)}
        onDismiss={() => {
          const action = pending.current;
          pending.current = null;
          if (action) run(action);
        }}
      />
      <OptionSheet<string>
        visible={pickingCourse}
        title="Add lists for"
        options={courseOptions}
        selected={lessonAsked ?? ''}
        onSelect={(value) => void addCourse(value)}
        onClose={() => setPickingCourse(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  content: {
    ...ReadingColumn,
    padding: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  search: {
    paddingBottom: Spacing.md,
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 32,
  },
  section: {
    marginTop: Spacing.lg,
  },
  error: {
    ...TextStyles.rowDetail,
    paddingTop: Spacing.md,
  },
});
