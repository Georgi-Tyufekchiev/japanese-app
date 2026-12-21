import { Check, Plus } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text } from 'react-native';

import { Fonts, IconSize, PRESSED_OPACITY, Spacing, Type } from '@/constants/theme';
import { createCustomList, getCustomLists } from '@/services/db/queries';
import type { SaveDestination } from '@/services/db/songs';
import type { CustomList } from '@/types/kanji';

import { R } from './palette';
import { Sheet } from './Sheet';

interface SaveToSheetProps {
  selected: SaveDestination;
  /** The song's own list, shown as "the song's list" and not a second time among the others. */
  songListId: number | null;
  onPick: (to: SaveDestination, name: string | null) => void;
  onClose: () => void;
  bottomInset: number;
  reduceMotion: boolean;
}

/** Where the bubble's Save and Save all put a word (docs/songs.md 11.5). */
export function SaveToSheet({ selected, songListId, onPick, onClose, bottomInset, reduceMotion }: SaveToSheetProps) {
  const [lists, setLists] = useState<CustomList[]>([]);
  useEffect(() => {
    let active = true;
    getCustomLists().then(
      (all) => {
        if (active) setLists(all);
      },
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, []);

  const newList = () =>
    Alert.prompt('New list', undefined, (text) => {
      const name = text.trim();
      if (!name) return;
      createCustomList(name).then(
        (id) => onPick(id, name),
        (e: unknown) => Alert.alert('Could not create list', e instanceof Error ? e.message : String(e)),
      );
    });

  const row = (key: string, label: string, to: SaveDestination, name: string | null) => (
    <Pressable key={key} onPress={() => onPick(to, name)} accessibilityRole="button" accessibilityState={{ selected: selected === to }} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <Text style={styles.name} numberOfLines={1}>
        {label}
      </Text>
      {selected === to ? <Check size={IconSize.md} color={R.indigoText} strokeWidth={2} /> : null}
    </Pressable>
  );

  return (
    <Sheet title="Save to" onClose={onClose} bottomInset={bottomInset} reduceMotion={reduceMotion}>
      <ScrollView>
        {row('song', 'My words + the song’s list', 'song', null)}
        {row('mine', 'My words only', 'mine', 'My words')}
        {lists.filter((l) => l.id !== songListId).map((l) => row(`list-${l.id}`, l.name, l.id, l.name))}
        <Pressable onPress={newList} accessibilityRole="button" style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
          <Text style={styles.name}>New list</Text>
          <Plus size={IconSize.md} color={R.textSecondary} strokeWidth={2} />
        </Pressable>
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
    minHeight: 48,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: R.border,
  },
  name: {
    flex: 1,
    fontFamily: Fonts.ui,
    fontSize: Type.md,
    color: R.text,
  },
  pressed: {
    opacity: PRESSED_OPACITY,
  },
});
