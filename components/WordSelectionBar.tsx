import * as Haptics from 'expo-haptics';
import { Check, ListPlus, Star, Trash2, X } from 'lucide-react-native';
import { useCallback, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { OptionSheet } from '@/components/OptionSheet';
import { Fonts, IconSize, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import {
  addMyWords,
  addWordsToList,
  createCustomList,
  getCustomLists,
  removeMyWord,
  setWordInList,
  setWordsKnown,
} from '@/services/db';
import type { CustomList, Word } from '@/types/kanji';

/** Select mode for word lists: the selected word ids, or null when not selecting. */
export function useWordSelection() {
  const [selection, setSelection] = useState<Set<number> | null>(null);
  const toggle = useCallback((word: Word) => {
    void Haptics.selectionAsync();
    setSelection((current) => {
      const next = new Set(current ?? []);
      if (next.has(word.id)) next.delete(word.id);
      else next.add(word.id);
      return next;
    });
  }, []);
  const start = useCallback((word: Word) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setSelection(new Set([word.id]));
  }, []);
  const clear = useCallback(() => setSelection(null), []);
  const begin = useCallback(() => setSelection(new Set()), []);
  return { selection, toggle, start, clear, begin };
}

/** Where the selection is made: the actions offered differ a little. */
export type WordSelectionContext = { kind: 'words' } | { kind: 'mine' } | { kind: 'list'; listId: number; name: string };

interface WordSelectionBarProps {
  ids: number[];
  context: WordSelectionContext;
  /** After an action: reload the screen's words. */
  onChanged: () => void;
  /** Leaves Select mode. */
  onClear: () => void;
}

const NEW_LIST = -1;

/**
 * The bar at the bottom of a word list in Select mode: mark the selected words known or not known, add them
 * to My words or a list, or take them out of this list / My words. Saves tapping each word one by one.
 */
export function WordSelectionBar({ ids, context, onChanged, onClear }: WordSelectionBarProps) {
  const { colors } = useTheme();
  const [lists, setLists] = useState<CustomList[] | null>(null);
  const newListPending = useRef(false);
  const count = ids.length;
  const noun = count === 1 ? 'word' : 'words';

  const run = (work: () => Promise<string>) => {
    work()
      .then((done) => {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        Alert.alert(done);
        onChanged();
        onClear();
      })
      .catch((e: unknown) => Alert.alert('Could not change the words', e instanceof Error ? e.message : String(e)));
  };

  const known = (on: boolean) =>
    run(async () => {
      await setWordsKnown(ids, on);
      return on ? `${count} ${noun} marked known` : `${count} ${noun} marked not known yet`;
    });

  const toMyWords = () =>
    run(async () => {
      const added = await addMyWords(ids);
      return `${added} added to My words${count - added > 0 ? ` (${count - added} already there)` : ''}`;
    });

  const remove = () => {
    const fromMine = context.kind === 'mine';
    Alert.alert(
      fromMine ? `Take ${count} ${noun} out of My words?` : `Remove ${count} ${noun} from this list?`,
      fromMine ? 'Their flashcards and the progress on them are forgotten.' : 'The words themselves stay in the dictionary.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () =>
            run(async () => {
              for (const id of ids) {
                if (context.kind === 'mine') await removeMyWord(id);
                else if (context.kind === 'list') await setWordInList(context.listId, id, false);
              }
              return `${count} ${noun} removed`;
            }),
        },
      ],
    );
  };

  const addTo = (list: { id: number; name: string }) =>
    run(async () => {
      const added = await addWordsToList(list.id, ids);
      return `${added} added to “${list.name}”${count - added > 0 ? ` (${count - added} already there)` : ''}`;
    });

  const chooseList = (value: number) => {
    setLists(null);
    if (value === NEW_LIST) {
      // Asked from the sheet's onDismiss: a prompt opened while the sheet is still closing gets no keyboard.
      newListPending.current = true;
      return;
    }
    const list = lists?.find((l) => l.id === value);
    if (list) addTo(list);
  };

  const promptNewList = () => {
    if (!newListPending.current) return;
    newListPending.current = false;
    Alert.prompt('New list', `The ${count} selected ${noun} will be added to it.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Create',
        onPress: (name?: string) => {
          const trimmed = (name ?? '').trim();
          if (!trimmed) return;
          createCustomList(trimmed)
            .then((id) => addTo({ id, name: trimmed }))
            .catch((e: unknown) => Alert.alert('Could not create list', e instanceof Error ? e.message : String(e)));
        },
      },
    ]);
  };

  const actions = [
    { key: 'known', label: 'Known', icon: Check, accent: colors.sage, text: colors.sageText, onPress: () => known(true) },
    { key: 'unknown', label: 'Not known', icon: X, accent: colors.textSecondary, text: colors.textSecondary, onPress: () => known(false) },
    context.kind === 'mine'
      ? { key: 'remove', label: 'Remove', icon: Trash2, accent: colors.textSecondary, text: colors.textSecondary, onPress: remove }
      : { key: 'mine', label: 'My words', icon: Star, accent: colors.amber, text: colors.amberText, onPress: toMyWords },
    context.kind === 'list'
      ? { key: 'remove', label: 'Remove', icon: Trash2, accent: colors.textSecondary, text: colors.textSecondary, onPress: remove }
      : {
          key: 'list',
          label: 'Add to list',
          icon: ListPlus,
          accent: colors.indigo,
          text: colors.indigoText,
          onPress: () => {
            getCustomLists()
              .then(setLists)
              .catch(() => undefined);
          },
        },
  ];

  return (
    <View style={[styles.bar, { backgroundColor: colors.surface, borderTopColor: colors.border }]}>
      <View style={styles.head}>
        <Text style={[styles.count, { color: colors.text }]}>
          {count === 0 ? 'Tap words to select them' : `${count} selected`}
        </Text>
        <Pressable onPress={onClear} hitSlop={10} accessibilityRole="button">
          <Text style={[styles.cancel, { color: colors.indigoText }]}>Cancel</Text>
        </Pressable>
      </View>
      <View style={styles.actions}>
        {actions.map(({ key, label, icon: Icon, accent, text, onPress }) => (
          <Pressable
            key={key}
            onPress={onPress}
            disabled={count === 0}
            accessibilityRole="button"
            accessibilityLabel={`${label}: ${count} ${noun}`}
            style={({ pressed }) => [
              styles.action,
              { borderColor: accent, opacity: count === 0 ? 0.4 : pressed ? PRESSED_OPACITY : 1 },
            ]}
          >
            <Icon color={accent} size={IconSize.sm} />
            <Text style={[styles.actionLabel, { color: text }]} numberOfLines={1}>
              {label}
            </Text>
          </Pressable>
        ))}
      </View>
      <OptionSheet<number>
        visible={lists !== null}
        title={`Add ${count} ${noun} to`}
        options={[
          ...(lists ?? []).filter((l) => context.kind !== 'list' || l.id !== context.listId).map((l) => ({ value: l.id, label: l.name })),
          { value: NEW_LIST, label: '＋ New list…' },
        ]}
        selected={NaN}
        onSelect={chooseList}
        onClose={() => setLists(null)}
        onDismiss={promptNewList}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  count: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
  },
  cancel: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  action: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  actionLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    fontWeight: '600',
  },
});
