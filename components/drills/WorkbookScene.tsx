import { Cat, Laptop, UserRound } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';

import { Fonts, IconSize, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { Exercise } from '@/utils/grammarWorkbook';

const names = ['サントス', 'テレーザ', 'マリア'];
const descriptions = {
  family: 'From left to right, Santos, Teresa, Maria.',
  classroom: 'Two students and three computers.',
  shelf: 'A cat sits on top of a shelf.',
};

/** A picture clue, drawn with icons straight on the page, a hairline under it. */
export function WorkbookScene({ scene }: { scene: NonNullable<Exercise['scene']> }) {
  const { colors } = useTheme();
  return (
    <View accessible accessibilityLabel={descriptions[scene]} accessibilityRole="image"
      style={[styles.panel, { borderBottomColor: colors.border }]}>
      {scene === 'shelf' ? (
        <View style={styles.shelf}>
          <Cat color={colors.indigoText} size={Type.display} />
          <View style={[styles.board, { borderColor: colors.textSecondary }]} />
        </View>
      ) : (
        <View style={styles.row}>
          {names.map((name, i) => (
            <View key={name} style={styles.cell}>
              {scene === 'family' || i < 2 ? <UserRound color={colors.indigoText} size={IconSize.lg} /> : null}
              {scene === 'family' ? <Text style={[styles.label, { color: colors.text }]}>{name}</Text>
                : <Laptop color={colors.textSecondary} size={IconSize.lg} />}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { paddingBottom: Spacing.md, borderBottomWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', alignItems: 'flex-end' },
  cell: { flex: 1, alignItems: 'center', gap: Spacing.xs },
  label: { fontFamily: Fonts.ui, fontSize: Type.sm },
  shelf: { alignItems: 'center' },
  board: { width: '48%', height: 21, borderWidth: 2, borderTopWidth: 4, borderRadius: 2 },
});
