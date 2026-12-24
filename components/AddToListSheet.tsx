import * as Haptics from 'expo-haptics';
import { Circle, CircleCheck } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { ListName } from '@/components/ListName';
import { ListRow } from '@/components/ListRow';
import { SheetTitle } from '@/components/SheetTitle';
import { TextField } from '@/components/TextField';
import { IconSize, ReadingColumn, Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import {
  createCustomList,
  getCustomLists,
  getListKnownCounts,
  getListsForKanji,
  getListsForWord,
  setKanjiInList,
  setWordInList,
} from '@/services/db';
import type { CustomList } from '@/types/kanji';

interface ListState {
  lists: CustomList[];
  known: Map<number, number>;
  memberOf: Set<number>;
}

export interface ListSubject {
  kind: 'kanji' | 'word';
  id: number;
  /** How it is shown: the kanji, or the word as written. */
  label: string;
}

/**
 * Add a kanji or a word to custom lists (or remove it): tap a list to toggle membership, or create a new
 * one. Lists hold both, like a course lesson.
 */
export function AddToListSheet({ subject }: { subject: ListSubject }) {
  const { kind, id } = subject;
  const { colors } = useTheme();
  const [state, setState] = useState<ListState | null>(null);
  const [newName, setNewName] = useState('');
  // Bumped after every change so the effect reloads lists and counts.
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    Promise.all([getCustomLists(), kind === 'kanji' ? getListsForKanji(id) : getListsForWord(id), getListKnownCounts()])
      .then(([lists, memberships, known]) => {
        if (active) setState({ lists, known, memberOf: new Set(memberships.map((l) => l.id)) });
      })
      .catch((e: unknown) => Alert.alert('Could not load lists', e instanceof Error ? e.message : String(e)));
    return () => {
      active = false;
    };
  }, [kind, id, revision]);

  const setMember = (listId: number, member: boolean) =>
    kind === 'kanji' ? setKanjiInList(listId, id, member) : setWordInList(listId, id, member);

  const toggle = async (list: CustomList) => {
    if (!state) return;
    const member = !state.memberOf.has(list.id);
    void Haptics.selectionAsync();
    try {
      await setMember(list.id, member);
      setRevision((r) => r + 1);
    } catch (e) {
      Alert.alert('Could not update list', e instanceof Error ? e.message : String(e));
    }
  };

  const create = async () => {
    const name = newName.trim();
    if (!name) return;
    try {
      const listId = await createCustomList(name);
      await setMember(listId, true);
      setNewName('');
      setRevision((r) => r + 1);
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
      <SheetTitle close="Done">{`Add ${subject.label} to a list`}</SheetTitle>
      <View style={styles.newRow}>
        <TextField
          value={newName}
          onChangeText={setNewName}
          placeholder="New list name"
          onSubmitEditing={() => void create()}
          returnKeyType="done"
          label="New list name"
          style={styles.newInput}
        />
        <FilledButton label="Create" variant="outline" disabled={!newName.trim()} onPress={() => void create()} />
      </View>

      <View>
        {state && state.lists.length === 0 ? (
          <Text style={[styles.empty, { color: colors.textSecondary }]}>No lists yet</Text>
        ) : null}
        {state?.lists.map((list, i) => {
          const checked = state.memberOf.has(list.id);
          const count = listCount(list, state.known.get(list.id));
          return (
            <ListRow
              key={list.id}
              title={list.name}
              titleNode={<ListName name={list.name} />}
              detail={count}
              trailing={
                checked ? (
                  <CircleCheck color={colors.indigo} fill={colors.indigoSoft} size={IconSize.lg} />
                ) : (
                  <Circle color={colors.textSecondary} size={IconSize.lg} />
                )
              }
              onPress={() => void toggle(list)}
              chevron={false}
              accessibilityRole="checkbox"
              checked={checked}
              last={i === state.lists.length - 1}
            />
          );
        })}
      </View>
    </ScrollView>
  );
}

/** "12 kanji · 5 words · 3 known" */
export function listCount(list: CustomList, known = 0): string {
  const parts = [
    ...(list.kanjiCount > 0 ? [`${list.kanjiCount} kanji`] : []),
    ...(list.wordCount > 0 ? [`${list.wordCount} ${list.wordCount === 1 ? 'word' : 'words'}`] : []),
    ...(known > 0 ? [`${known} known`] : []),
  ];
  return parts.join(' · ') || 'Empty';
}

const styles = StyleSheet.create({
  content: {
    ...ReadingColumn,
    padding: Spacing.md,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.xl,
    gap: Spacing.md,
  },
  newRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  // May shrink below its own width, so Create stays on a narrow screen.
  newInput: {
    flex: 1,
    minWidth: 0,
    minHeight: 52,
  },
  empty: {
    ...TextStyles.body,
    textAlign: 'center',
  },
});
