import { useFocusEffect, useRouter } from 'expo-router';
import { BookMarked, ChevronRight } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { listCount } from '@/components/AddToListSheet';
import { OptionSheet } from '@/components/OptionSheet';
import { Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import {
  addCoreLists,
  addCourseLists,
  createCustomList,
  deleteOldLessonLists,
  getCustomLists,
  getOldLessonLists,
} from '@/services/db';
import { COURSE_PRESETS, type CoursePreset } from '@/utils/coursePresets';
import type { CustomList } from '@/types/kanji';

/** All custom lists: create one, or open a list to see, rename or delete it. */
export default function ListsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const [lists, setLists] = useState<CustomList[] | null>(null);
  const [newName, setNewName] = useState('');
  const [pickingCourse, setPickingCourse] = useState(false);
  // Bumped after adding course lists so the focus effect's loader runs again.
  const [revision, setRevision] = useState(0);

  // Reload on focus: renames, deletions and kanji added elsewhere change names and counts.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      getCustomLists()
        .then((rows) => {
          if (active) setLists(rows);
        })
        .catch((e: unknown) => Alert.alert('Could not load lists', e instanceof Error ? e.message : String(e)));
      return () => {
        active = false;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps -- revision only triggers a reload
    }, [revision]),
  );

  // One option per "up to lesson N" of each course ("Minna no Nihongo I · lessons 1–8"), then the core
  // vocabulary in steps of 500.
  const courseOptions = [
    ...COURSE_PRESETS.flatMap((preset) =>
      [...preset.lessons].reverse().map((lesson) => ({
        value: `${preset.id}:${lesson.lesson}`,
        label: `${preset.title} · lessons 1–${lesson.lesson}`,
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
          `${result.words} words in ${result.lists} lists (Core 1–500 …), most common first. Filter the Words tab by a list to study it.`,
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
      const message =
        `${result.words} words added to the verbs, adjectives and expressions lists.` +
        (result.missing.length > 0 ? `\n\nNot in the dictionary: ${result.missing.join('、')}` : '');
      Alert.alert('Course lists added', message, [{ text: 'OK', onPress: () => void offerCleanup(preset) }]);
    } catch (e) {
      Alert.alert('Could not add course lists', e instanceof Error ? e.message : String(e));
    }
  };

  /** Earlier versions made one list per lesson; offer to remove them now that there are three. */
  const offerCleanup = async (preset: CoursePreset) => {
    const old = await getOldLessonLists(preset);
    if (old.length === 0) return;
    const withKanji = old.filter((l) => l.kanjiCount > 0);
    Alert.alert(
      `Remove the ${old.length} lesson lists?`,
      `The earlier per-lesson lists (“${old[0].name}” …) are no longer needed: their words are in the new lists.` +
        (withKanji.length > 0
          ? `\n\n${withKanji.map((l) => `“${l.name}”`).join(', ')} also ${withKanji.length === 1 ? 'has' : 'have'} kanji you added; those would be removed from the list too.`
          : '') +
        '\n\nThe words and kanji keep all their progress.',
      [
        { text: 'Keep them', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            deleteOldLessonLists(preset)
              .then(() => setRevision((r) => r + 1))
              .catch((e: unknown) => Alert.alert('Could not remove lists', e instanceof Error ? e.message : String(e)));
          },
        },
      ],
    );
  };

  const openList = (id: number) => router.push({ pathname: '/kanji/lists/[id]', params: { id: String(id) } });

  const create = async () => {
    const name = newName.trim();
    if (!name) return;
    const existing = lists?.find((list) => list.name.toLowerCase() === name.toLowerCase());
    if (existing) {
      Alert.alert('List already exists', `You already have a list named "${existing.name}".`, [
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
      <Text style={[styles.intro, { color: colors.textSecondary }]}>
        Group kanji and words you study together, such as a textbook lesson. Add them from a kanji&apos;s or
        word&apos;s page with “Add to list”.
      </Text>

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
          style={({ pressed }) => ({ opacity: !newName.trim() ? 0.4 : pressed ? 0.6 : 1 })}
        >
          <Text style={[styles.createLabel, { color: colors.indigo }]}>Create</Text>
        </Pressable>
      </View>

      <Pressable
        onPress={() => setPickingCourse(true)}
        accessibilityRole="button"
        style={({ pressed }) => [
          styles.courseButton,
          { borderColor: colors.indigo, backgroundColor: colors.indigoSoft, opacity: pressed ? 0.7 : 1 },
        ]}
      >
        <BookMarked color={colors.indigo} size={18} />
        <View style={styles.courseText}>
          <Text style={[styles.courseLabel, { color: colors.indigo }]}>Add course lists</Text>
          <Text style={[styles.courseDetail, { color: colors.textSecondary }]}>
            A textbook&apos;s verbs, adjectives and expressions, up to your lesson
          </Text>
        </View>
      </Pressable>

      {lists === null ? <ActivityIndicator color={colors.indigo} /> : null}
      {lists?.length === 0 ? (
        <Text style={[styles.empty, { color: colors.textSecondary }]}>You have no lists yet.</Text>
      ) : null}

      {lists && lists.length > 0 ? (
        <View style={[styles.group, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          {lists.map((list, index) => (
            <Pressable
              key={list.id}
              onPress={() => openList(list.id)}
              accessibilityRole="button"
              accessibilityLabel={`${list.name}, ${listCount(list)}`}
              style={({ pressed }) => [
                styles.row,
                index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
                pressed && { backgroundColor: colors.border },
              ]}
            >
              <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
                {list.name}
              </Text>
              <Text style={[styles.count, { color: colors.textSecondary }]}>{listCount(list)}</Text>
              <ChevronRight color={colors.textSecondary} size={18} />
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

const styles = StyleSheet.create({
  courseButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm + 2,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 2,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  courseText: {
    flex: 1,
    gap: 2,
  },
  courseLabel: {
    fontFamily: Fonts.latin,
    fontSize: 16,
    fontWeight: '600',
  },
  courseDetail: {
    fontFamily: Fonts.latin,
    fontSize: 12,
  },
  content: {
    padding: Spacing.md,
    gap: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  intro: {
    fontFamily: Fonts.latin,
    fontSize: 14,
    lineHeight: 20,
  },
  newRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  newInput: {
    flex: 1,
    paddingVertical: Spacing.sm + 4,
    fontFamily: Fonts.ui,
    fontSize: 16,
  },
  createLabel: {
    fontFamily: Fonts.latin,
    fontSize: 16,
    fontWeight: '600',
  },
  empty: {
    fontFamily: Fonts.latin,
    fontSize: 14,
    textAlign: 'center',
  },
  group: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.md,
  },
  name: {
    flex: 1,
    fontFamily: Fonts.ui,
    fontSize: 17,
  },
  count: {
    fontFamily: Fonts.latin,
    fontSize: 15,
    fontVariant: ['tabular-nums'],
  },
});
