import * as Haptics from 'expo-haptics';
import { Check, ListPlus, Star, Trash2, X } from 'lucide-react-native';
import { useCallback, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { useBottomInset } from '@/components/ActionBar';
import { OptionSheet } from '@/components/OptionSheet';
import { IconSize, MaxScale, PRESSED_OPACITY, Spacing, TextStyles } from '@/constants/theme';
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
import { showToast } from '@/store/toastStore';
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
  const { open: bottom } = useBottomInset();
  const [lists, setLists] = useState<CustomList[] | null>(null);
  const newListPending = useRef(false);
  const count = ids.length;
  const noun = count === 1 ? 'word' : 'words';

  const run = (work: () => Promise<string>) => {
    work()
      .then((done) => {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        showToast(done);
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

  // Controls are indigo; only Known has a colour of its own (mint: known).
  const actions = [
    { key: 'known', label: 'Known', icon: Check, color: colors.sageText, onPress: () => known(true) },
    { key: 'unknown', label: 'Not known', icon: X, color: colors.indigoText, onPress: () => known(false) },
    context.kind === 'mine'
      ? { key: 'remove', label: 'Remove', icon: Trash2, color: colors.indigoText, onPress: remove }
      : { key: 'mine', label: 'My words', icon: Star, color: colors.indigoText, onPress: toMyWords },
    context.kind === 'list'
      ? { key: 'remove', label: 'Remove', icon: Trash2, color: colors.indigoText, onPress: remove }
      : {
          key: 'list',
          label: 'Add to list',
          icon: ListPlus,
          color: colors.indigoText,
          onPress: () => {
            getCustomLists()
              .then(setLists)
              .catch(() => undefined);
          },
        },
  ];

  return (
    <View style={[styles.bar, { backgroundColor: colors.surface, borderTopColor: colors.border, paddingBottom: Spacing.sm + bottom }]}>
      <View style={styles.head}>
        <Text style={[styles.count, { color: colors.text }]}>
          {count === 0 ? 'Select words' : `${count} selected`}
        </Text>
        <Pressable
          onPress={onClear}
          accessibilityRole="button"
          style={({ pressed }) => [styles.cancelTarget, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
        >
          <Text style={[styles.cancel, { color: colors.indigoText }]}>Cancel</Text>
        </Pressable>
      </View>
      <View style={styles.actions}>
        {actions.map(({ key, label, icon: Icon, color, onPress }) => (
          <Pressable
            key={key}
            onPress={onPress}
            disabled={count === 0}
            accessibilityRole="button"
            accessibilityLabel={`${label}: ${count} ${noun}`}
            accessibilityState={{ disabled: count === 0 }}
            style={({ pressed }) => [styles.action, { opacity: count === 0 ? 0.4 : pressed ? PRESSED_OPACITY : 1 }]}
          >
            <Icon color={color} size={IconSize.md} />
            <Text style={[styles.actionLabel, { color: colors.text }]} maxFontSizeMultiplier={MaxScale.label}>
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
    paddingHorizontal: Spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  count: {
    ...TextStyles.sectionTitle,
    fontVariant: ['tabular-nums'],
  },
  cancelTarget: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  cancel: {
    ...TextStyles.rowTitle,
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  action: {
    flex: 1,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
  },
  actionLabel: {
    ...TextStyles.meta,
    textAlign: 'center',
  },
});
