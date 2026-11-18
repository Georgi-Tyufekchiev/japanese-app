import * as Haptics from 'expo-haptics';
import { Check } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { SheetTitle } from '@/components/SheetTitle';
import { Fonts, IconSize, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import {
  createCustomList,
  getCustomLists,
  getListsForKanji,
  getListsForWord,
  setKanjiInList,
  setWordInList,
} from '@/services/db';
import type { CustomList } from '@/types/kanji';

interface ListState {
  lists: CustomList[];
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
    Promise.all([getCustomLists(), kind === 'kanji' ? getListsForKanji(id) : getListsForWord(id)])
      .then(([lists, memberships]) => {
        if (active) setState({ lists, memberOf: new Set(memberships.map((l) => l.id)) });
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
      <SheetTitle>{`Add ${subject.label} to a list`}</SheetTitle>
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

      {state && state.lists.length === 0 ? (
        <Text style={[styles.empty, { color: colors.textSecondary }]}>
          No lists yet. Type a name above and tap Create; {subject.label} is added to the new list.
        </Text>
      ) : null}

      {state?.lists.map((list) => {
        const checked = state.memberOf.has(list.id);
        return (
          <Pressable
            key={list.id}
            onPress={() => void toggle(list)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked }}
            style={({ pressed }) => [
              styles.row,
              { borderBottomColor: colors.border, backgroundColor: pressed ? colors.border : 'transparent' },
            ]}
          >
            <View style={styles.rowText}>
              <Text style={[styles.name, { color: colors.text }]}>{list.name}</Text>
              <Text style={[styles.count, { color: colors.textSecondary }]}>{listCount(list)}</Text>
            </View>
            {checked ? <Check color={colors.indigo} size={IconSize.md} /> : null}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** "12 kanji · 5 words" */
export function listCount(list: CustomList): string {
  const parts = [`${list.kanjiCount} kanji`];
  if (list.wordCount > 0) parts.push(`${list.wordCount} ${list.wordCount === 1 ? 'word' : 'words'}`);
  return parts.join(' · ');
}

const styles = StyleSheet.create({
  content: {
    padding: Spacing.md,
    paddingTop: Spacing.lg,
    gap: Spacing.sm,
  },
  newRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  newInput: {
    flex: 1,
    paddingVertical: Spacing.sm + 2,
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
    padding: Spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowText: {
    flex: 1,
  },
  name: {
    fontFamily: Fonts.ui,
    fontSize: Type.md,
  },
  count: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
  },
});
