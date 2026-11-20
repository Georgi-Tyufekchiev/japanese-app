import { CircleHelp } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { Fonts, IconSize, PRESSED_OPACITY, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

interface InfoButtonProps {
  /** The sheet's title, usually the name of the setting or section it explains. */
  title: string;
  /** How it works, at most a few short lines; an array is separate paragraphs. */
  text: string | string[];
  accessibilityLabel?: string;
}

/** 16 icon + 2 × 14 = 44 square target. */
const HIT_SLOP = 14;

/**
 * The "?" beside a title or setting: how something works goes behind it, never inline (docs/ui-standard-phone.md 7).
 * Opens a BottomSheet. The sheet is rendered in this component's own tree, so inside another modal (a ReviewSheet)
 * it presents over that modal, as MixSheet's OptionSheet does.
 */
export function InfoButton({ title, text, accessibilityLabel }: InfoButtonProps) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const paragraphs = Array.isArray(text) ? text : [text];
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        hitSlop={HIT_SLOP}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? `About ${title}`}
        style={({ pressed }) => ({ opacity: pressed ? PRESSED_OPACITY : 1 })}
      >
        <CircleHelp size={IconSize.sm} color={colors.textSecondary} />
      </Pressable>
      <BottomSheet visible={open} title={title} onClose={() => setOpen(false)}>
        <View style={styles.body}>
          {paragraphs.map((paragraph, index) => (
            <Text key={index} style={[styles.paragraph, { color: colors.text }]}>
              {paragraph}
            </Text>
          ))}
        </View>
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  body: {
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  paragraph: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    lineHeight: 21,
  },
});
