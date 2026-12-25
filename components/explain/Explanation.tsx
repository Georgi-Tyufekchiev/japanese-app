import { StyleSheet, Text, View } from 'react-native';

import { Spacing, TextStyles, type ThemeColors } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { LineExplanation } from '@/utils/explain';
import { MODELS } from '@/utils/explainModels';

/**
 * A line's AI explanation: each particle or ending with why it is there. Marked ✦ with the model that wrote it.
 * `colors` is for a surface that is always dark; the phone's theme when omitted.
 */
export function Explanation({ explanation, colors: own }: { explanation: LineExplanation; colors?: ThemeColors }) {
  const theme = useTheme();
  const colors = own ?? theme.colors;
  const model = MODELS.find((m) => m.id === explanation.model)?.name ?? explanation.model;
  return (
    <View style={styles.block}>
      <Text style={[styles.meta, { color: colors.textSecondary }]} accessibilityLabel={`Explained by AI, it may be wrong, ${model}, saved offline`}>
        <Text style={{ color: colors.amberText }}>✦ </Text>
        {model} · Saved offline
      </Text>
      {explanation.points.map((point, index) => (
        <View key={`${index}:${point.text}`} style={styles.point} accessible>
          <Text style={[styles.japanese, { color: colors.text }]} accessibilityLanguage="ja-JP">
            {point.text}
          </Text>
          <Text style={[styles.why, { color: colors.textSecondary }]}>{point.why}</Text>
        </View>
      ))}
      {explanation.points.length === 0 ? <Text style={[styles.why, { color: colors.textSecondary }]}>No explanation returned.</Text> : null}
      {explanation.unsure ? <Text style={[styles.meta, { color: colors.textSecondary }]}>Not certain</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    gap: Spacing.ms,
  },
  point: {
    gap: 2,
  },
  japanese: {
    ...TextStyles.jpRow,
  },
  why: {
    ...TextStyles.body,
  },
  meta: {
    ...TextStyles.meta,
  },
});
