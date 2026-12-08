import * as Haptics from 'expo-haptics';
import { Check } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts, IconSize, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { setWordKnown } from '@/services/db';
import type { WordKnowledge } from '@/types/kanji';

interface KnownToggleProps {
  wordId: number;
  knowledge: WordKnowledge | undefined;
  /** Also show the label ("I know it" / "known"), not only the check. */
  labelled?: boolean;
  onChange?: (knowledge: WordKnowledge) => void;
}

/**
 * Marks a word known (or not) in one tap, wherever a word appears without its own page: a kanji page's
 * words, breakdown cards. Known-word tracking: services/db/wordStates.ts.
 */
export function KnownToggle({ wordId, knowledge, labelled = false, onChange }: KnownToggleProps) {
  const { colors } = useTheme();
  const [state, setState] = useState<WordKnowledge | undefined>(knowledge);
  const known = state === 'known';

  const toggle = () => {
    setWordKnown(wordId, !known)
      .then((next) => {
        setState(next);
        onChange?.(next);
        if (next === 'known') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        else void Haptics.selectionAsync();
      })
      .catch(() => undefined);
  };

  return (
    <Pressable
      onPress={toggle}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityState={{ selected: known }}
      accessibilityLabel={known ? 'Known. Mark as not known yet' : 'I know this word'}
      style={({ pressed }) => [
        styles.chip,
        labelled && styles.labelled,
        {
          borderColor: known ? colors.sage : colors.textSecondary,
          backgroundColor: known ? colors.sageSoft : 'transparent',
          opacity: pressed ? PRESSED_OPACITY : 1,
        },
      ]}
    >
      {/* Not known yet: an empty circle, so only the known words carry a check. */}
      {known || labelled ? (
        <Check color={known ? colors.sage : colors.textSecondary} size={IconSize.sm} strokeWidth={known ? 3 : 2} />
      ) : (
        <View style={styles.empty} />
      )}
      {labelled ? <Text style={[styles.label, { color: colors.sageText }]}>{known ? 'known' : 'I know it'}</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.pill,
    padding: 5,
  },
  empty: {
    width: IconSize.sm,
    height: IconSize.sm,
  },
  labelled: {
    paddingHorizontal: Spacing.sm,
  },
  label: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    fontWeight: '600',
  },
});
