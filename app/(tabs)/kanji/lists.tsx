import * as Haptics from 'expo-haptics';
import { useLocalSearchParams } from 'expo-router';
import { Check, Plus } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { SheetTitle } from '@/components/SheetTitle';
import { Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { createCustomList, getCustomLists, getListsForKanji, setKanjiInList } from '@/services/db';
import type { CustomList } from '@/types/kanji';

interface ListState {
  lists: CustomList[];
  memberOf: Set<number>;
}

/**
 * Tags for a kanji. Tags are custom lists: toggling a tag adds or removes the kanji from that list,
 * so the same lists drive list study in Stage 4.
 */
export default function TagSheetScreen() {
  const params = useLocalSearchParams<{ kanjiId: string; literal: string }>();
  const kanjiId = Number(params.kanjiId);
  const { colors } = useTheme();
  const [state, setState] = useState<ListState | null>(null);
  const [newName, setNewName] = useState('');
  // Bumped after every change so the effect reloads lists and counts.
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    Promise.all([getCustomLists(), getListsForKanji(kanjiId)])
      .then(([lists, memberships]) => {
        if (active) setState({ lists, memberOf: new Set(memberships.map((l) => l.id)) });
      })
      .catch((e: unknown) => Alert.alert('Could not load tags', e instanceof Error ? e.message : String(e)));
    return () => {
      active = false;
    };
  }, [kanjiId, revision]);

  const toggle = async (list: CustomList) => {
    if (!state) return;
    const member = !state.memberOf.has(list.id);
    void Haptics.selectionAsync();
    try {
      await setKanjiInList(list.id, kanjiId, member);
      setRevision((r) => r + 1);
    } catch (e) {
      Alert.alert('Could not update tag', e instanceof Error ? e.message : String(e));
    }
  };

  const create = async () => {
    const name = newName.trim();
    if (!name) return;
    try {
      const listId = await createCustomList(name);
      await setKanjiInList(listId, kanjiId, true);
      setNewName('');
      setRevision((r) => r + 1);
    } catch (e) {
      Alert.alert('Could not create tag', e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <SheetTitle>{`Tags · ${params.literal}`}</SheetTitle>
      <View style={[styles.newRow, { borderColor: colors.border, backgroundColor: colors.surface }]}>
        <TextInput
          value={newName}
          onChangeText={setNewName}
          placeholder="New tag"
          placeholderTextColor={colors.textSecondary}
          onSubmitEditing={() => void create()}
          returnKeyType="done"
          style={[styles.newInput, { color: colors.text }]}
          accessibilityLabel="New tag name"
        />
        <Pressable
          onPress={() => void create()}
          disabled={!newName.trim()}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Create tag"
        >
          <Plus color={newName.trim() ? colors.indigo : colors.textSecondary} size={22} />
        </Pressable>
      </View>

      {state && state.lists.length === 0 ? (
        <Text style={[styles.empty, { color: colors.textSecondary }]}>
          No tags yet. Tags are your custom lists — create one above.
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
              <Text style={[styles.count, { color: colors.textSecondary }]}>{list.kanjiCount} kanji</Text>
            </View>
            {checked ? <Check color={colors.indigo} size={20} /> : null}
          </Pressable>
        );
      })}
    </ScrollView>
  );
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
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  newInput: {
    flex: 1,
    paddingVertical: Spacing.sm + 2,
    fontFamily: Fonts.ui,
    fontSize: 16,
  },
  empty: {
    fontFamily: Fonts.latin,
    fontSize: 14,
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
    fontSize: 17,
  },
  count: {
    fontFamily: Fonts.latin,
    fontSize: 12,
  },
});
