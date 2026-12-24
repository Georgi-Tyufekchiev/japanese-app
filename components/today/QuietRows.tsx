import type { LucideIcon } from 'lucide-react-native';
import { Children, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { ListRow } from '@/components/ListRow';
import { useTheme } from '@/hooks/useTheme';

/**
 * The quiet rows at the foot of Today (Tricky kanji, the backup reminder): no
 * boxes, one hairline between neighbours. Each child is a row; a row that has nothing to say is left out by the caller.
 */
export function QuietRows({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  const rows = Children.toArray(children);
  return (
    <View>
      {rows.map((row, i) => (
        <View key={i}>
          {i > 0 ? <View style={[styles.separator, { backgroundColor: colors.border }]} /> : null}
          {row}
        </View>
      ))}
    </View>
  );
}

interface QuietRowProps {
  icon: LucideIcon;
  title: string;
  /** One line under the title. */
  detail: string;
  accessibilityLabel: string;
  onPress: () => void;
}

/** One quiet row: a `ListRow`; the wrapper draws the hairlines between them. */
export function QuietRow(props: QuietRowProps) {
  return <ListRow {...props} last />;
}

const styles = StyleSheet.create({
  separator: {
    height: StyleSheet.hairlineWidth,
  },
});
