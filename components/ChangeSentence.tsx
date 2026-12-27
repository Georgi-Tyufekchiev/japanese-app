import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { FilledButton } from '@/components/FilledButton';
import { RubyNote } from '@/components/RubyNote';
import { TextLink } from '@/components/drills/drillPieces';
import { Spacing, TextStyles, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { stripRuby } from '@/utils/ruby';
import type { Transformation } from '@/utils/transformations';

/** A short, ungraded retrieval exercise using an authored sentence transformation. */
export function ChangeSentence({ items, onBreakdown, onOpenChange }: { onOpenChange?: (open: boolean) => void; items: readonly Transformation[]; onBreakdown: (text: string) => void }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  if (!items.length) return null;
  const item = items[index % items.length];
  const next = () => {
    setIndex((n) => (n + 1) % items.length);
    setRevealed(false);
  };

  return (
    <View style={styles.root}>
      <TextLink label={open ? 'Close changes' : 'Change the sentence'} onPress={() => {
        setRevealed(false);
        setOpen(!open);
        onOpenChange?.(!open);
      }} />
      {open ? (
        <View style={styles.content}>
          <View style={styles.sentence}>
            <RubyNote text={item.source} style={[styles.jp, { color: colors.text }]} />
            <AudioButton text={stripRuby(item.source)} label="Listen to the starting sentence" />
          </View>
          <RubyNote text={item.task} style={[TextStyles.body, { color: colors.text }]} />
          {!revealed ? (
            <FilledButton label="Reveal one possible answer" variant="outline" size="small" onPress={() => setRevealed(true)} />
          ) : (
            <>
              <Text style={[TextStyles.meta, { color: colors.textSecondary }]}>One possible answer</Text>
              <RubyNote text={item.answer} style={[styles.jp, { color: colors.text }]} />
              <View style={styles.sentence}>
                <AudioButton text={stripRuby(item.answer)} label="Listen to the answer" />
                <TextLink label="Break it down" onPress={() => onBreakdown(stripRuby(item.answer))} />
              </View>
              <RubyNote text={item.why} style={[TextStyles.body, { color: colors.textSecondary }]} />
              <FilledButton label="Try again" variant="plain" size="small" onPress={() => setRevealed(false)} />
            </>
          )}
          {items.length > 1 ? <FilledButton label="Next change" variant="plain" size="small" onPress={next} /> : null}
          {items.length > 1 ? <Text style={[TextStyles.meta, { color: colors.textSecondary }]}>{index + 1} of {items.length}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: Spacing.xs },
  content: { gap: Spacing.sm },
  sentence: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: Spacing.xs },
  jp: { ...TextStyles.jpLead, fontSize: Type.xl, flexShrink: 1 },
});
