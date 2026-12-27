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
import type { ExplainLine, LineExplanation } from '@/utils/explain';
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
  /** English a review doubts: an answer made with it says so. */
  questioned?: string | null;
  /** The phrase `line` is part of, with the English shown for it: asked about when the line has no answer of its own. */
  within?: ExplainLine & { shown?: string | null };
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
export function LineExplain({ line, displayedEnglish, questioned, within, title, blocks, colors: own, lead, onGrammar, onCopy, onNoKey, onExplained }: LineExplainProps) {
  const theme = useTheme();
  const colors = own ?? theme.colors;
  const sent = { ...line, blocks };
  const { explanation, canAsk, others, about, working, problem, explain, more, followUps, asked, followProblem, follow, tab, setTab } = useLineExplain(sent, title, { within, onNoKey, onExplained });
  const wide = within && about.text === within.text ? within : null;
  // The blocks of the lyric the lesson is about; the phrase's are built anew on every render, so held by its text.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const lessonBlocks = useMemo(() => wide?.blocks ?? blocks, [wide?.text, blocks]);
  const particles = useMemo(() => [...new Set(lessonBlocks.flatMap((b) => b.tags.map((t) => t.text)).filter(isParticle))], [lessonBlocks]);
  const help = useMemo(() => explanation ? lessonHelp(explanation, lessonBlocks, followUps) : {}, [explanation, lessonBlocks, followUps]);
  const text = useExplainText(about.text, title, lessonBlocks, explanation, followUps);
  const note = !explanation?.wordingHash ? null
    : displayedEnglish && !wide && sha256(displayedEnglish) !== explanation.wordingHash ? 'Explained with earlier wording'
      : questioned && sha256(questioned) === explanation.wordingHash ? 'Made with wording since questioned' : null;
  const lesson = !!explanation || others.length > 0;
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
      {lesson ? <SegmentedControl segments={TABS} selected={tab} onSelect={setTab} accessibilityLabel="About this line" colors={colors} style={styles.under} /> : null}
      <View style={styles.under}>
        {wide && tab === 'explanation' ? (
          <View style={styles.about}>
            <Text style={[TextStyles.jpRow, { color: colors.text }]} accessibilityLanguage="ja-JP">{wide.text}</Text>
            {wide.shown ? <Text style={[TextStyles.rowDetail, { color: colors.textSecondary }]}>{wide.shown}</Text> : null}
          </View>
        ) : null}
        {note && tab === 'explanation' ? (
          <Text style={[TextStyles.rowDetail, { color: colors.textSecondary, marginBottom: Spacing.sm }]}>{note}</Text>
        ) : null}
        {explanation && tab === 'explanation' ? (
          <Explanation help={help} explanation={explanation} followUps={followUps} particles={particles} asking={asked} busy={working} problem={followProblem} onAsk={follow} text={text} onCopy={onCopy} colors={colors} />
        ) : others.length && tab === 'explanation' ? (
          others.map((answer) => <Kept key={answer.key} answer={answer} title={title} blocks={blocks} colors={colors} onCopy={onCopy} />)
        ) : (
          rows
        )}
      </View>
    </View>
  );
}

interface KeptProps {
  answer: LineExplanation;
  title: string | null;
  blocks: readonly LineBlock[];
  colors: ThemeColors;
  onCopy: (text: string) => void;
}

/** An answer kept for another grouping of these lines, under its own lyric, with what was asked about it. */
function Kept({ answer, title, blocks, colors, onCopy }: KeptProps) {
  const own = { text: answer.text, english: null };
  const { explanation, working, followUps, asked, followProblem, follow } = useLineExplain(own, title, {});
  const help = useMemo(() => explanation ? lessonHelp(explanation, blocks, followUps) : {}, [explanation, blocks, followUps]);
  const particles = useMemo(() => [...new Set(blocks.filter((b) => answer.text.includes(b.text)).flatMap((b) => b.tags.map((t) => t.text)).filter(isParticle))], [blocks, answer.text]);
  const text = useExplainText(answer.text, title, blocks, explanation, followUps);
  return (
    <View style={styles.about}>
      <Text style={[TextStyles.jpRow, { color: colors.text }]} accessibilityLanguage="ja-JP">{answer.text}</Text>
      {explanation ? (
        <Explanation help={help} explanation={explanation} followUps={followUps} particles={particles} asking={asked} busy={working} problem={followProblem} onAsk={follow} text={text} onCopy={onCopy} colors={colors} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  about: {
    gap: Spacing.xs,
    marginBottom: Spacing.sm,
  },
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
