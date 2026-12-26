import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { FilledButton } from '@/components/FilledButton';
import { SegmentedControl } from '@/components/SegmentedControl';
import { SentencePieces } from '@/components/SentencePieces';
import { TextLink } from '@/components/drills/drillPieces';
import { Spacing, TextStyles, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { PatternExample } from '@/services/db';

type Mode = 'listen' | 'english';
const MODES = [{ key: 'listen', label: 'Listen first' }, { key: 'english', label: 'English cue' }] as const;

interface PracticeProps {
  examples: readonly PatternExample[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onBreakdown: (text: string) => void;
}

/** Only corpus examples with English are offered. Listening and recall never write grades. */
export function GrammarPractice({ examples, open, onOpenChange, onBreakdown }: PracticeProps) {
  const { colors } = useTheme();
  const [mode, setMode] = useState<Mode>('listen');
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const useful = examples.filter((e) => e.english?.trim() && !e.englishAi);
  if (!useful.length) return null;
  const position = index % useful.length;
  const current = useful[position];
  const japanese = current.breakdown.text;
  const next = () => {
    setIndex((position + 1) % useful.length);
    setRevealed(false);
  };
  if (!open) return <TextLink label="Practise examples" onPress={() => onOpenChange(true)} />;
  return (
    <View style={styles.group}>
      <View style={styles.row}>
        <Text style={[TextStyles.meta, { color: colors.textSecondary }]}>{position + 1} of {useful.length}</Text>
        <TextLink label="Close practice" onPress={() => { setRevealed(false); onOpenChange(false); }} />
      </View>
      <SegmentedControl segments={MODES} selected={mode} onSelect={(value) => { setMode(value); setRevealed(false); }} accessibilityLabel="Sentence practice" />
      {mode === 'listen' ? (
        <View style={styles.row}>
          <AudioButton text={japanese} label="Listen to the Japanese sentence" box={44} />
          <Text style={[TextStyles.body, styles.cue, { color: colors.textSecondary }]}>Listen and repeat the sentence aloud.</Text>
        </View>
      ) : (
        <>
          <Text style={[TextStyles.meta, { color: colors.textSecondary }]}>Say it in Japanese using this pattern.</Text>
          <Text style={[TextStyles.body, { color: colors.text }]}>{current.english}</Text>
        </>
      )}
      {revealed ? (
        <>
          {mode === 'english' ? <Text style={[TextStyles.meta, { color: colors.textSecondary }]}>One possible answer</Text> : null}
          <SentencePieces pieces={current.breakdown.pieces} highlight={current.highlight} fontSize={Type.xl} />
          {mode === 'listen' ? <Text style={[TextStyles.body, { color: colors.textSecondary }]}>{current.english}</Text> : null}
          <View style={styles.row}>
            <TextLink label="Break it down" onPress={() => onBreakdown(japanese)} />
            {mode === 'english' ? <AudioButton text={japanese} label="Listen to the answer" box={44} /> : null}
          </View>
        </>
      ) : null}
      <FilledButton label={revealed ? 'Hide answer' : 'Reveal answer'} variant="outline" size="small" onPress={() => setRevealed(!revealed)} />
      {useful.length > 1 ? <FilledButton label="Next example" variant="plain" size="small" onPress={next} /> : null}
      <Text style={[TextStyles.meta, { color: colors.textSecondary }]}>Tanaka Corpus / Tatoeba (CC BY)</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: Spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.sm },
  cue: { flex: 1 },
});
