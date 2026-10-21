import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { ClipboardPaste, Ellipsis, Pencil } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { KANJI_GRID_COLUMNS, KanjiGridCard } from '@/components/KanjiGridCard';
import { Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { deleteCustomList, getCustomList, getKanjiInList, renameCustomList, setKanjiInList } from '@/services/db';
import type { CustomList, KanjiSummary } from '@/types/kanji';
import { encodeWritingSource } from '@/types/review';

interface ListData {
  id: number;
  list: CustomList | null;
  kanji: KanjiSummary[];
}

/** One custom list: its kanji as a grid; rename or delete it from the header menu. */
export default function ListDetailScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const listId = Number(params.id);
  const router = useRouter();
  const { colors } = useTheme();
  const [data, setData] = useState<ListData | null>(null);
  // Bumped after renames and removals so the focus effect reloads.
  const [revision, setRevision] = useState(0);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      Promise.all([getCustomList(listId), getKanjiInList(listId)])
        .then(([list, kanji]) => {
          if (active) setData({ id: listId, list, kanji });
        })
        .catch((e: unknown) => Alert.alert('Could not load list', e instanceof Error ? e.message : String(e)));
      return () => {
        active = false;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps -- revision only triggers a reload
    }, [listId, revision]),
  );

  const current = data?.id === listId ? data : null;
  const list = current?.list ?? null;

  const openKanji = useCallback(
    (kanji: KanjiSummary) => router.push({ pathname: '/kanji/[literal]', params: { literal: kanji.literal } }),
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

  const renderItem = useCallback(
    ({ item }: { item: KanjiSummary }) => (
      <KanjiGridCard kanji={item} onPress={openKanji} onLongPress={confirmRemove} />
    ),
    [openKanji, confirmRemove],
  );

  if (!current || !list) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        {current && !list ? (
          <Text style={{ color: colors.textSecondary, fontFamily: Fonts.latin }}>This list no longer exists.</Text>
        ) : (
          <ActivityIndicator color={colors.indigo} />
        )}
      </View>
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
      'The kanji stay in the dictionary and keep their progress; only the list is removed.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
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

  const openMenu = () => {
    Alert.alert(list.name, undefined, [
      { text: 'Rename', onPress: rename },
      { text: 'Delete list', style: 'destructive', onPress: confirmDelete },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Stack.Screen
        options={{
          title: list.name,
          headerRight: () => (
            <Pressable onPress={openMenu} hitSlop={10} accessibilityRole="button" accessibilityLabel="List options">
              <Ellipsis color={colors.indigo} size={22} />
            </Pressable>
          ),
        }}
      />
      <FlatList
        data={current.kanji}
        keyExtractor={(item) => String(item.id)}
        numColumns={KANJI_GRID_COLUMNS}
        renderItem={renderItem}
        contentContainerStyle={styles.grid}
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.actions}>
              {current.kanji.length > 0 ? (
                <Pressable
                  onPress={() =>
                    router.push({
                      pathname: '/session',
                      params: { source: encodeWritingSource({ kind: 'list', listId }) },
                    })
                  }
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.action,
                    { backgroundColor: colors.indigo, opacity: pressed ? 0.8 : 1 },
                  ]}
                >
                  <Pencil color="#FFFFFF" size={16} />
                  <Text style={styles.actionLabel}>Review this list</Text>
                </Pressable>
              ) : null}
              <Pressable
                onPress={() =>
                  router.push({ pathname: '/kanji/lists/paste', params: { listId: String(listId), name: list.name } })
                }
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.action,
                  styles.secondaryAction,
                  { borderColor: colors.indigo, opacity: pressed ? 0.6 : 1 },
                ]}
              >
                <ClipboardPaste color={colors.indigo} size={16} />
                <Text style={[styles.actionLabel, { color: colors.indigo }]}>Paste kanji</Text>
              </Pressable>
            </View>
            {current.kanji.length > 0 ? (
              <Text style={[styles.hint, { color: colors.textSecondary }]}>
                {current.kanji.length} kanji · Reviews include what&apos;s due here plus your daily new kanji. Long-press
                a kanji to remove it.
              </Text>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          <Text style={[styles.empty, { color: colors.textSecondary }]}>
            No kanji yet. Paste some text with kanji, use Select in the Kanji tab, or open a kanji and tap “Add to
            list”.
          </Text>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grid: {
    padding: Spacing.md - Spacing.xs,
    paddingBottom: Spacing.xl,
  },
  header: {
    gap: Spacing.sm,
    paddingHorizontal: Spacing.xs,
    paddingBottom: Spacing.sm,
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  action: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    paddingVertical: 12,
    borderRadius: 12,
  },
  secondaryAction: {
    borderWidth: 1,
  },
  actionLabel: {
    color: '#FFFFFF',
    fontFamily: Fonts.latin,
    fontSize: 16,
    fontWeight: '600',
  },
  hint: {
    fontFamily: Fonts.latin,
    fontSize: 13,
  },
  empty: {
    fontFamily: Fonts.latin,
    fontSize: 14,
    textAlign: 'center',
    padding: Spacing.lg,
  },
});
