import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { FilledButton } from '@/components/FilledButton';
import { RubyNote } from '@/components/RubyNote';
import { Spacing, TextStyles, type ThemeColors } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { ExplainPair } from '@/utils/explain';

interface TryItProps {
  example: ExplainPair;
  ruby?: (text: string) => string;
  colors?: ThemeColors;
  fromLesson?: boolean;
  onStart?: () => void;
  onCopy?: (answer: string) => void;
}

/** A quiet recall prompt: think of the Japanese, then reveal one possible answer. */
export function TryIt({ example, ruby, colors: ownColors, fromLesson = false, onStart, onCopy }: TryItProps) {
  const theme = useTheme();
  const colors = ownColors ?? theme.colors;
  // Reloading the same example should not close it. A different example must start closed.
  const key = JSON.stringify([example.japanese, example.says]);
  const [stage, setStage] = useState<{ key: string; revealed: boolean } | null>(null);
  const open = stage?.key === key;
  const revealed = open && stage.revealed;

  const retry = () => {
    onStart?.();
    setStage({ key, revealed: false });
  };

  return (
    <View style={[styles.root, { borderTopColor: colors.border }]}>
      {open ? (
        <>
          <Text style={[styles.answerLabel, { color: colors.textSecondary }]}>
            {fromLesson ? 'From Lessons · Say it in Japanese' : '✦ Say it in Japanese'}
          </Text>
          <Text style={[styles.cue, { color: colors.text }]}>{example.says}</Text>
          {revealed ? (
            <View style={styles.answer}>
              <Text style={[styles.answerLabel, { color: colors.textSecondary }]}>One possible answer</Text>
              <View style={styles.jpRow}>
                <Pressable
                  style={styles.words}
                  accessible
                  accessibilityRole="text"
                  accessibilityLabel={example.japanese}
                  accessibilityLanguage="ja-JP"
                  onLongPress={() => onCopy?.(example.japanese)}
                  accessibilityActions={onCopy ? [{ name: 'copy', label: 'Copy' }] : []}
                  onAccessibilityAction={() => onCopy?.(example.japanese)}
                >
                  <RubyNote text={ruby?.(example.japanese) ?? example.japanese} style={[styles.japanese, { color: colors.text }]} />
                </Pressable>
                <AudioButton text={example.japanese} label="Pronounce answer" box={44} />
              </View>
              <FilledButton label="Hide answer" variant="outline" size="small" onPress={retry} />
            </View>
          ) : (
            <FilledButton label="Reveal answer" variant="outline" size="small" onPress={() => setStage({ key, revealed: true })} />
          )}
          <FilledButton label="Hide practice" variant="plain" size="small" onPress={() => setStage(null)} />
        </>
      ) : (
        <FilledButton label="Try it yourself" variant="outline" size="small" onPress={retry} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  cue: {
    ...TextStyles.body,
  },
  words: {
    flex: 1,
  },
  answerLabel: {
    ...TextStyles.meta,
  },
  answer: {
    gap: Spacing.sm,
  },
  jpRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  japanese: {
    ...TextStyles.jpLead,
    flexShrink: 1,
  },
});
