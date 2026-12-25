import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { PRESSED_OPACITY, Spacing, TextStyles, type ThemeColors } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { withContext } from '@/services/explain';
import { askQuestion, askUrl, type ExplainLine, type ProviderId } from '@/utils/explain';

const SERVICES: readonly { provider: ProviderId; name: string }[] = [
  { provider: 'openai', name: 'ChatGPT' },
  { provider: 'claude', name: 'Claude' },
  { provider: 'gemini', name: 'Gemini' },
];

/** The question about a line, taken to ChatGPT, Claude or Gemini. It is copied first: Gemini's page can't be filled in. */
export function AskRow({ line, title, colors: own }: { line: ExplainLine; title: string | null; colors?: ThemeColors }) {
  const theme = useTheme();
  const colors = own ?? theme.colors;
  // The line it was copied for, so the note doesn't stay under the next one.
  const [copiedFor, setCopiedFor] = useState<string | null>(null);

  const ask = async (provider: ProviderId) => {
    const question = askQuestion(await withContext(line, title), title);
    const copied = await Clipboard.setStringAsync(question).then(
      () => true,
      () => false,
    );
    setCopiedFor(copied && provider === 'gemini' ? line.text : null);
    await Linking.openURL(askUrl(provider, question)).catch(() => undefined);
  };

  return (
    <View>
      <Text style={[styles.label, { color: colors.textSecondary }]}>Ask in another app</Text>
      <View style={styles.row}>
        {SERVICES.map(({ provider, name }) => (
          <Pressable
            key={provider}
            onPress={() => void ask(provider)}
            style={({ pressed }) => [styles.service, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
            accessibilityRole="link"
            accessibilityLabel={`Ask ${name}`}
          >
            <Text style={[styles.name, { color: colors.indigoText }]}>{name}</Text>
          </Pressable>
        ))}
      </View>
      {copiedFor === line.text ? (
        <Text style={[styles.label, { color: colors.textSecondary }]} accessibilityLiveRegion="polite">
          Question copied
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: Spacing.md,
  },
  label: {
    ...TextStyles.meta,
  },
  service: {
    minHeight: 44,
    minWidth: 44,
    justifyContent: 'center',
  },
  name: {
    ...TextStyles.rowDetail,
  },
});
