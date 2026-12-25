import { useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { AskRow } from '@/components/explain/AskRow';
import { Explanation } from '@/components/explain/Explanation';
import { FilledButton } from '@/components/FilledButton';
import { InfoButton } from '@/components/InfoButton';
import { SectionTitle } from '@/components/SectionTitle';
import { Spacing, TextStyles, type ThemeColors } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { getExplanation } from '@/services/db/explanations';
import { explainLine, loadExplain, problemText, useExplain } from '@/services/explain';
import { canExplain, explainKey, type ExplainLine, type LineExplanation, type ProviderId } from '@/utils/explain';
import { modelFor, type AiProblem } from '@/utils/explainModels';

const SERVICE_NAMES: Record<ProviderId, string> = { claude: 'Claude', openai: 'ChatGPT' };

/**
 * The "Explanation" of one line: the kept one, or the button that asks for it (only ever on a tap), then Ask. A kept
 * explanation needs no key and no network. `colors` is for a surface that is always dark.
 */
export function ExplainSection({ line, title, colors: own, onNoKey }: { line: ExplainLine; title: string | null; colors?: ThemeColors; onNoKey?: () => void }) {
  const theme = useTheme();
  const colors = own ?? theme.colors;
  const router = useRouter();
  const version = useExplain((s) => s.version);
  const first = useExplain((s) => modelFor(s.settings.models, 'line', s.keys));
  const second = useExplain((s) => modelFor(s.settings.models, 'again', s.keys));
  const key = explainKey(line.text, title);
  const busy = useExplain((s) => s.busy.has(key));

  // Each kept with the line it belongs to, so another line never shows it.
  const [kept, setKept] = useState<{ key: string; explanation: LineExplanation | null } | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  const [problem, setProblem] = useState<{ key: string; problem: AiProblem; provider: ProviderId } | null>(null);

  const read = useCallback(
    () =>
      getExplanation(line.text, title)
        .catch(() => null)
        .then((explanation) => setKept({ key, explanation: explanation ?? null })),
    [line.text, title, key],
  );

  useEffect(() => {
    void read();
  }, [read, version]);
  useEffect(() => {
    loadExplain().catch(() => undefined);
  }, []);

  const ask = async (again: boolean) => {
    setProblem(null);
    setAsking(key);
    const result = await explainLine(line, title, { again }).catch((): AiProblem => 'bad');
    if (result === 'no-key') {
      // What the section lies in (a sheet) closes first.
      onNoKey?.();
      router.push('/ai-help' as Href);
    } else if (result) setProblem({ key, problem: result, provider: (again ? second : first)?.provider ?? 'openai' });
    await read();
    setAsking(null);
  };

  const askAgain = () =>
    Alert.alert('Ask again?', `It ${second ? `goes to ${second.name}` : 'sends the line again'} and counts toward your limit.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Ask again', onPress: () => void ask(true) },
    ]);

  const loaded = kept?.key === key;
  const explanation = loaded ? kept.explanation : null;
  const working = busy || asking === key;
  const model = explanation ? second : first;
  const service = model ? SERVICE_NAMES[model.provider] : null;
  const verb = explanation ? 'Ask again' : 'Explain';

  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <SectionTitle style={{ color: colors.text }}>Explanation</SectionTitle>
        <InfoButton
          title="Explanation"
          text={[
            'Asked only when you tap. It is kept on this phone, so it is there offline and costs nothing again. Each request counts toward your limit.',
            'The AI may be wrong. The line and the ones around it are sent to the service you chose.',
          ]}
        />
      </View>
      {explanation ? <Explanation explanation={explanation} colors={colors} /> : null}
      {loaded && canExplain(line.text) ? (
        <FilledButton
          label={working ? 'Explaining…' : `${explanation ? '' : '✦ '}${verb}${service ? ` · ${service}` : ''}`}
          accessibilityLabel={working ? 'Explaining' : `${verb}${service ? ` with ${service}` : ''}`}
          variant={explanation ? 'plain' : 'outline'}
          disabled={working}
          onPress={explanation ? askAgain : () => void ask(false)}
          style={styles.button}
        />
      ) : null}
      {problem?.key === key ? (
        <Text style={[styles.problem, { color: colors.text }]} accessibilityLiveRegion="polite">
          {problemText(problem.problem, problem.provider)}
        </Text>
      ) : null}
      <AskRow line={line} title={title} colors={colors} />
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: Spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  button: {
    alignSelf: 'flex-start',
  },
  problem: {
    ...TextStyles.rowDetail,
  },
});
