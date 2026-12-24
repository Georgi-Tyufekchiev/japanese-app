import { Check, Plus } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Alert, ScrollView } from 'react-native';

import { ListRow } from '@/components/ListRow';

import { IconSize } from '@/constants/theme';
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

/** Where the word panel's Save and Save all put a word (docs/songs.md 11.5). */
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
    <ListRow
      key={key}
      title={label}
      onPress={() => onPick(to, name)}
      selected={selected === to}
      chevron={false}
      trailing={selected === to ? <Check size={IconSize.md} color={R.indigoText} strokeWidth={2} /> : undefined}
    />
  );

  return (
    <Sheet title="Save to" onClose={onClose} bottomInset={bottomInset} reduceMotion={reduceMotion}>
      <ScrollView>
        {row('song', 'My words + the song’s list', 'song', null)}
        {row('mine', 'My words only', 'mine', 'My words')}
        {lists.filter((l) => l.id !== songListId).map((l) => row(`list-${l.id}`, l.name, l.id, l.name))}
        <ListRow title="New list" onPress={newList} chevron={false} trailing={<Plus size={IconSize.md} color={R.textSecondary} />} last />
      </ScrollView>
    </Sheet>
  );
}
