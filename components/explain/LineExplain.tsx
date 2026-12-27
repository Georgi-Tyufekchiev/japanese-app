import { Ellipsis } from 'lucide-react-native';
import { useMemo, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { lessonHelp } from '@/utils/explanationLesson';
import { Explanation } from '@/components/explain/Explanation';
import { PhraseRows } from '@/components/explain/PhraseRows';
import { useExplainText } from '@/components/explain/useExplainText';
import { useLineExplain } from '@/components/explain/useLineExplain';
import { FilledButton } from '@/components/FilledButton';
import { SegmentedControl } from '@/components/SegmentedControl';
import { IconSize, PRESSED_OPACITY, Spacing, TextStyles, type ThemeColors } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { isParticle } from '@/utils/breakdownTags';
import { sha256 } from '@/utils/sha256';
import type { ExplainLine } from '@/utils/explain';
import type { LineBlock } from '@/utils/lineBreakdown';

const TABS = [
  { key: 'explanation', label: '✦ Explanation', accessibilityLabel: 'Explanation by AI' },
  { key: 'breakdown', label: 'Breakdown' },
] as const;

interface LineExplainProps {
  /** `english` only from a human translation. */
  line: ExplainLine;
  /** Compared locally only, never included in the prompt. */
  displayedEnglish?: string | null;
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
 * A line's actions, then its explanation or its breakdown (the Reels sheet, the gap game's pause, a saved line's page).
 * One line per mount: give it another `key` for another line.
 */
export function LineExplain({ line, displayedEnglish, title, blocks, colors: own, lead, onGrammar, onCopy, onNoKey, onExplained }: LineExplainProps) {
  const theme = useTheme();
  const colors = own ?? theme.colors;
  const sent = { ...line, blocks };
  const { explanation, canAsk, working, problem, explain, more, followUps, asked, followProblem, follow, tab, setTab } = useLineExplain(sent, title, { onNoKey, onExplained });
  const particles = useMemo(() => [...new Set(blocks.flatMap((b) => b.tags.map((t) => t.text)).filter(isParticle))], [blocks]);
  const help = useMemo(() => explanation ? lessonHelp(explanation, blocks, followUps) : {}, [explanation, blocks, followUps]);
  const text = useExplainText(line.text, title, blocks, explanation, followUps);
  const rows = <PhraseRows blocks={blocks} colors={colors} onGrammar={onGrammar} onCopy={onCopy} />;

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
      {explanation ? <SegmentedControl segments={TABS} selected={tab} onSelect={setTab} accessibilityLabel="About this line" colors={colors} style={styles.under} /> : null}
      <View style={styles.under}>
        {explanation?.wordingHash && displayedEnglish && tab === 'explanation' && sha256(displayedEnglish) !== explanation.wordingHash ? (
          <Text style={[TextStyles.rowDetail, { color: colors.textSecondary, marginBottom: Spacing.sm }]}>Explained with earlier wording</Text>
        ) : null}
        {explanation && tab === 'explanation' ? (
          <Explanation help={help} explanation={explanation} followUps={followUps} particles={particles} asking={asked} busy={working} problem={followProblem} onAsk={follow} text={text} onCopy={onCopy} colors={colors} />
        ) : (
          rows
        )}
      </View>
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
  under: {
    marginTop: Spacing.sm,
  },
});
