import { useFocusEffect, useRouter } from 'expo-router';
import { BookMarked, ChevronRight, FileUp, GraduationCap, ScanText, Star } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { listCount } from '@/components/AddToListSheet';
import { InfoButton } from '@/components/InfoButton';
import { ListSearchResults } from '@/components/ListSearchResults';
import { OptionSheet } from '@/components/OptionSheet';
import { SearchField } from '@/components/SearchField';
import { Fonts, IconSize, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';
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
  type ListSearchResults as FoundInLists,
} from '@/services/db';
import { hasNativeInput } from '@/services/nativeInput';
import { COURSE_PRESETS } from '@/utils/coursePresets';
import type { CustomList, KanjiSummary, Word } from '@/types/kanji';

/**
 * All custom lists, with My words on top: create a list, open one to see, rename or delete it, or search for a
 * word or kanji to see which lists (and My words) hold it.
 */
export default function ListsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const [lists, setLists] = useState<CustomList[] | null>(null);
  const [myWordsCount, setMyWordsCount] = useState<number | null>(null);
  // The lesson the learner is at (Lessons tab), for the lesson page row.
  const [myLesson, setMyLesson] = useState<number | null>(null);
  // The search field above the lists: with text, the matches replace the lists.
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<FoundInLists | null>(null);
  const [newName, setNewName] = useState('');
  const [pickingCourse, setPickingCourse] = useState(false);
  // Per course, the lessons whose page has words (the preset's or the notes'), for "Add course lists".
  const [courseLessons, setCourseLessons] = useState<Record<string, number[]>>({});
  // Bumped after adding course lists so the focus effect's loader runs again.
  const [revision, setRevision] = useState(0);

  // Reload on focus: renames, deletions and kanji added elsewhere change names and counts.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      Promise.all([
        getCustomLists(),
        countMyWords(),
        getGrammarSettings(),
        Promise.all(COURSE_PRESETS.map((p) => getCourseLessons(p))),
      ])
        .then(([rows, mine, grammar, lessons]) => {
          if (!active) return;
          setLists(rows);
          setMyWordsCount(mine);
          setMyLesson(grammar.lesson);
          setCourseLessons(Object.fromEntries(COURSE_PRESETS.map((p, i) => [p.id, lessons[i]])));
        })
        .catch((e: unknown) => Alert.alert('Could not load lists', e instanceof Error ? e.message : String(e)));
      return () => {
        active = false;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps -- revision only triggers a reload
    }, [revision]),
  );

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
  }, [query, searching, lists]);

  // One option per "up to lesson N" of each course ("Minna no Nihongo I · lessons 1–8", lessons with words on their
  // page), then the core vocabulary in steps of 500.
  const courseOptions = [
    ...COURSE_PRESETS.flatMap((preset) =>
      [...(courseLessons[preset.id] ?? [])].reverse().map((lesson) => ({
        value: `${preset.id}:${lesson}`,
        label: `${preset.title} · lessons 1–${lesson}`,
      })),
    ),
    ...[500, 1000, 1500].map((size) => ({
      value: `core:${size}`,
      label: `Core vocabulary · the ${size.toLocaleString()} most common words`,
    })),
  ];

  const addCourse = async (value: string) => {
    setPickingCourse(false);
    const [id, lesson] = value.split(':');
    if (id === 'core') {
      try {
        const result = await addCoreLists(Number(lesson));
        setRevision((r) => r + 1);
        Alert.alert(
          'Core vocabulary added',
          `${result.words} words in ${result.lists} lists`,
        );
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
      Alert.alert(
        'Course lists added',
        `${result.words} words added to ${result.lists} lesson lists` +
          (result.removedOldLists > 0 ? `\n\nRemoved ${result.removedOldLists} old per-lesson lists.` : '') +
          (result.movedKanji > 0 ? ` Their ${result.movedKanji} kanji are now in “${preset.short} · kanji”.` : '') +
          (result.missing.length > 0 ? `\n\nNot in the dictionary: ${result.missing.join('、')}` : ''),
      );
    } catch (e) {
      Alert.alert('Could not add course lists', e instanceof Error ? e.message : String(e));
    }
  };

  const openList = (id: number) => router.push({ pathname: '/words/lists/[id]', params: { id: String(id) } });
  // My words is the Words tab's screen (the `mine` deck), not a list of its own.
  const openMyWords = () => router.navigate('/words/my-words');
  const openWord = (word: Word) => router.push({ pathname: '/words/[id]', params: { id: String(word.id) } });
  const openKanji = (kanji: KanjiSummary) =>
    router.push({ pathname: '/kanji/[literal]', params: { literal: kanji.literal } }, { withAnchor: true });

  const create = async () => {
    const name = newName.trim();
    if (!name) return;
    const existing = lists?.find((list) => list.name.toLowerCase() === name.toLowerCase());
    if (existing) {
      Alert.alert('List already exists', `You already have “${existing.name}”.`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Open it', onPress: () => openList(existing.id) },
      ]);
      return;
    }
    try {
      const id = await createCustomList(name);
      setNewName('');
      openList(id);
    } catch (e) {
      Alert.alert('Could not create list', e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.createLine}>
        <View style={[styles.newRow, { borderColor: colors.border, backgroundColor: colors.surface }]}>
          <TextInput
            value={newName}
            onChangeText={setNewName}
            placeholder="New list name"
            placeholderTextColor={colors.textSecondary}
            onSubmitEditing={() => void create()}
            returnKeyType="done"
            style={[styles.newInput, { color: colors.text }]}
            accessibilityLabel="New list name"
          />
          <Pressable
            onPress={() => void create()}
            disabled={!newName.trim()}
            hitSlop={8}
            accessibilityRole="button"
            style={({ pressed }) => ({ opacity: !newName.trim() ? 0.4 : pressed ? PRESSED_OPACITY : 1 })}
          >
            <Text style={[styles.createLabel, { color: colors.indigoText }]}>Create</Text>
          </Pressable>
        </View>
        <InfoButton
          title="Lists"
          text="Group kanji and words you study together, such as a textbook lesson. Add them from a kanji’s or word’s page with “Add to list”."
        />
      </View>

      <Pressable
        onPress={() => setPickingCourse(true)}
        accessibilityRole="button"
        style={({ pressed }) => [
          styles.courseButton,
          { borderColor: colors.indigo, backgroundColor: colors.indigoSoft, opacity: pressed ? PRESSED_OPACITY : 1 },
        ]}
      >
        <BookMarked color={colors.indigo} size={IconSize.md} />
        <View style={styles.courseText}>
          <Text style={[styles.courseLabel, { color: colors.indigoText }]}>Add course lists</Text>
          <Text style={[styles.courseDetail, { color: colors.textSecondary }]}>
            A list per lesson, with your notes’ words
          </Text>
        </View>
      </Pressable>

      <Pressable
        onPress={() => router.push({ pathname: '/lessons/[n]', params: { n: String(myLesson ?? 1) } }, { withAnchor: true })}
        accessibilityRole="button"
        style={({ pressed }) => [
          styles.courseButton,
          { borderColor: colors.sage, backgroundColor: colors.sageSoft, opacity: pressed ? PRESSED_OPACITY : 1 },
        ]}
      >
        <GraduationCap color={colors.sage} size={IconSize.md} />
        <View style={styles.courseText}>
          <Text style={[styles.courseLabel, { color: colors.sageText }]}>Lesson {myLesson ?? 1} page</Text>
          <Text style={[styles.courseDetail, { color: colors.textSecondary }]}>
            Words, kanji, grammar, lines
          </Text>
        </View>
      </Pressable>

      <Pressable
        onPress={() => router.push('/words/lists/import')}
        accessibilityRole="button"
        style={({ pressed }) => [
          styles.courseButton,
          { borderColor: colors.amber, backgroundColor: colors.amberSoft, opacity: pressed ? PRESSED_OPACITY : 1 },
        ]}
      >
        <FileUp color={colors.amber} size={IconSize.md} />
        <View style={styles.courseText}>
          <Text style={[styles.courseLabel, { color: colors.amberText }]}>Import words</Text>
          <Text style={[styles.courseDetail, { color: colors.textSecondary }]}>
            From Shirabe Jisho (TSV or CSV)
          </Text>
        </View>
      </Pressable>

      {/* Reading text from a picture needs the installed app (modules/kanji-input). */}
      {hasNativeInput ? (
        <Pressable
          onPress={() => router.push('/words/lists/photo-words')}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.courseButton,
            { borderColor: colors.indigo, backgroundColor: colors.indigoSoft, opacity: pressed ? PRESSED_OPACITY : 1 },
          ]}
        >
          <ScanText color={colors.indigo} size={IconSize.md} />
          <View style={styles.courseText}>
            <Text style={[styles.courseLabel, { color: colors.indigoText }]}>Words from a photo</Text>
            <Text style={[styles.courseDetail, { color: colors.textSecondary }]}>
              A word table from your lessons
            </Text>
          </View>
        </Pressable>
      ) : null}

      <SearchField
        value={query}
        onChangeText={setQuery}
        placeholder="Find a word in your lists: 食べる, taberu, eat"
        label="Search your lists"
      />

      {searching ? (
        found ? (
          <ListSearchResults
            results={found}
            onOpenWord={openWord}
            onOpenKanji={openKanji}
            onOpenList={openList}
            onOpenMyWords={openMyWords}
          />
        ) : (
          <ActivityIndicator color={colors.indigo} />
        )
      ) : null}

      {searching ? null : lists === null ? <ActivityIndicator color={colors.indigo} /> : null}
      {!searching && lists?.length === 0 ? (
        <Text style={[styles.empty, { color: colors.textSecondary }]}>No lists yet</Text>
      ) : null}

      {!searching && lists ? (
        <View style={[styles.group, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Pressable
            onPress={openMyWords}
            accessibilityRole="button"
            accessibilityLabel={`My words${myWordsCount === null ? '' : `, ${wordCount(myWordsCount)}`}`}
            style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.border }]}
          >
            <Star color={colors.amber} fill={colors.amber} size={IconSize.md} />
            <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
              My words
            </Text>
            {myWordsCount === null ? null : (
              <Text style={[styles.count, { color: colors.textSecondary }]}>{wordCount(myWordsCount)}</Text>
            )}
            <ChevronRight color={colors.textSecondary} size={IconSize.md} />
          </Pressable>
          {lists.map((list) => (
            <Pressable
              key={list.id}
              onPress={() => openList(list.id)}
              accessibilityRole="button"
              accessibilityLabel={`${list.name}, ${listCount(list)}`}
              style={({ pressed }) => [
                styles.row,
                { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
                pressed && { backgroundColor: colors.border },
              ]}
            >
              <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
                {list.name}
              </Text>
              <Text style={[styles.count, { color: colors.textSecondary }]}>{listCount(list)}</Text>
              <ChevronRight color={colors.textSecondary} size={IconSize.md} />
            </Pressable>
          ))}
        </View>
      ) : null}
      <OptionSheet<string>
        visible={pickingCourse}
        title="Add lists for"
        options={courseOptions}
        selected=""
        onSelect={(value) => void addCourse(value)}
        onClose={() => setPickingCourse(false)}
      />
    </ScrollView>
  );
}

function wordCount(count: number): string {
  return `${count} ${count === 1 ? 'word' : 'words'}`;
}

const styles = StyleSheet.create({
  courseButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm + 2,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 2,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  courseText: {
    flex: 1,
    gap: 2,
  },
  courseLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
  },
  courseDetail: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
  },
  content: {
    padding: Spacing.md,
    gap: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  createLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  newRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  newInput: {
    flex: 1,
    paddingVertical: Spacing.sm + 4,
    fontFamily: Fonts.ui,
    fontSize: Type.md,
  },
  createLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
  },
  empty: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    textAlign: 'center',
  },
  group: {
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 44,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.md,
  },
  name: {
    flex: 1,
    fontFamily: Fonts.ui,
    fontSize: Type.lg,
  },
  count: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontVariant: ['tabular-nums'],
  },
});
