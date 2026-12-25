import { Ellipsis } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { PhraseRows } from '@/components/explain/PhraseRows';
import { useLineExplain } from '@/components/explain/useLineExplain';
import { FilledButton } from '@/components/FilledButton';
import { InfoButton } from '@/components/InfoButton';
import { IconSize, PRESSED_OPACITY, Spacing, TextStyles, type ThemeColors } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { ExplainLine } from '@/utils/explain';
import { MODELS } from '@/utils/explainModels';
import type { LineBlock } from '@/utils/lineBreakdown';

interface LineExplainProps {
  /** `english` only from a human translation. */
  line: ExplainLine;
  /** "Artist · Song". */
  title: string | null;
  blocks: readonly LineBlock[];
  /** For a surface that is always dark; the phone's theme when omitted. */
  colors?: ThemeColors;
  /** First in the row of actions (Like, Open in Reels). */
  lead?: ReactNode;
  onGrammar: (id: string) => void;
  onCopy: (text: string) => void;
  onNoKey?: () => void;
  onExplained?: () => void;
}

/**
 * A line's actions and its breakdown (the Reels sheet, the gap game's pause, a saved line's page). One line per mount:
 * give it another `key` for another line.
 */
export function LineExplain({ line, title, blocks, colors: own, lead, onGrammar, onCopy, onNoKey, onExplained }: LineExplainProps) {
  const theme = useTheme();
  const colors = own ?? theme.colors;
  const { explanation, canAsk, working, arrived, problem, explain, more } = useLineExplain(line, title, { onNoKey, onExplained });
  const model = explanation ? (MODELS.find((m) => m.id === explanation.model)?.name ?? explanation.model) : null;

  return (
    <View>
      <View style={styles.actions}>
        {lead}
        {canAsk || working ? (
          <FilledButton
            label={working ? 'Explaining…' : '✦ Explain'}
            accessibilityLabel={working ? 'Explaining' : 'Explain'}
            variant="outline"
            size="small"
            disabled={working}
            onPress={explain}
          />
        ) : null}
        <Pressable onPress={more} accessibilityRole="button" accessibilityLabel="More for this line" style={({ pressed }) => [styles.more, { opacity: pressed ? PRESSED_OPACITY : 1 }]}>
          <Ellipsis size={IconSize.md} color={colors.textSecondary} />
        </Pressable>
      </View>
      {problem ? (
        <Text style={[styles.problem, { color: colors.text }]} accessibilityLiveRegion="polite">
          {problem}
        </Text>
      ) : null}
      <View style={styles.rows}>
        <PhraseRows line={line.text} blocks={blocks} explanation={explanation} arrived={arrived} colors={colors} onGrammar={onGrammar} onCopy={onCopy} />
      </View>
      {explanation ? (
        <View style={styles.note}>
          {explanation.points.length === 0 ? <Text style={[styles.meta, { color: colors.textSecondary }]}>No explanation returned.</Text> : null}
          <View style={styles.mark}>
            <Text style={[styles.meta, { color: colors.textSecondary }]} accessibilityLabel={`Explained by AI, it may be wrong, ${model}${explanation.unsure ? ', not certain' : ''}`}>
              <Text style={{ color: colors.amberText }}>✦ </Text>
              {model}
              {explanation.unsure ? ' · not certain' : ''}
            </Text>
            <InfoButton
              title="Explanation"
              text={['✦ Why on a phrase says why it is there.', 'Asked only when you tap, then kept on this phone. Each request counts toward your limit.', 'The AI may be wrong. The line and the ones around it are sent to the service you chose.']}
            />
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  more: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  problem: {
    ...TextStyles.rowDetail,
    marginTop: Spacing.sm,
  },
  rows: {
    marginTop: Spacing.sm,
  },
  note: {
    marginTop: Spacing.sm,
    gap: Spacing.xs,
  },
  mark: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 44,
  },
  meta: {
    ...TextStyles.meta,
  },
});
