import { useFocusEffect, useRouter } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { listCount } from '@/components/AddToListSheet';
import { Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { createCustomList, getCustomLists } from '@/services/db';
import type { CustomList } from '@/types/kanji';

/** All custom lists: create one, or open a list to see, rename or delete it. */
export default function ListsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const [lists, setLists] = useState<CustomList[] | null>(null);
  const [newName, setNewName] = useState('');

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
    }, []),
  );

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
        Group kanji you want to study together, such as a textbook chapter. Add kanji from a kanji&apos;s page
        with “Add to list”.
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
    </ScrollView>
  );
}

const styles = StyleSheet.create({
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
