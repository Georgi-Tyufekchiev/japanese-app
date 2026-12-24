import { Plus } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { ListRow } from '@/components/ListRow';
import { Section } from '@/components/Section';
import type { CustomList } from '@/types/kanji';

/** The lists this kanji is in, each opening its list, and the way into more. */
export function KanjiLists({ lists, onOpen, onAdd }: { lists: CustomList[]; onOpen: (list: CustomList) => void; onAdd: () => void }) {
  return (
    <Section title="Lists">
      {lists.length > 0 ? (
        <View>
          {lists.map((list) => (
            <ListRow key={list.id} title={list.name} accessibilityLabel={`Open list ${list.name}`} onPress={() => onOpen(list)} />
          ))}
        </View>
      ) : null}
      <FilledButton label="Add to list" icon={Plus} variant="plain" onPress={onAdd} style={styles.add} />
    </Section>
  );
}

const styles = StyleSheet.create({
  add: {
    alignSelf: 'flex-start',
    paddingHorizontal: 0,
  },
});
