import { X } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Section } from '@/components/Section';
import { IconSize, PRESSED_OPACITY, Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { HistoryEntry } from '@/services/db';

/** The sentences broken down before: a tap runs one again, the cross forgets it. */
export function RecentSentences({
  entries,
  onOpen,
  onRemove,
}: {
  entries: readonly HistoryEntry[];
  onOpen: (entry: HistoryEntry) => void;
  onRemove: (entry: HistoryEntry) => void;
}) {
  const { colors } = useTheme();
  if (entries.length === 0) return null;
  return (
    <Section title="Recent sentences">
      <View>
        {entries.map((entry) => (
          <View key={entry.id} style={[styles.row, { borderBottomColor: colors.border }]}>
            <Pressable
              onPress={() => onOpen(entry)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.main, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
            >
              <Text style={[styles.sentence, { color: colors.text }]}>{entry.text}</Text>
            </Pressable>
            <Pressable
              onPress={() => onRemove(entry)}
              accessibilityRole="button"
              accessibilityLabel={`Remove ${entry.text} from recent sentences`}
              style={({ pressed }) => [styles.remove, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
            >
              <X color={colors.textSecondary} size={IconSize.sm} />
            </Pressable>
          </View>
        ))}
      </View>
    </Section>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  main: {
    flex: 1,
    minHeight: 52,
    justifyContent: 'center',
    paddingVertical: Spacing.ms,
  },
  sentence: {
    ...TextStyles.jpRow,
  },
  remove: {
    width: 44,
    height: 44,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
});
