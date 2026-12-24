import { Circle, CircleCheck, ListPlus, Star, type LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { IconSize, MaxScale, PRESSED_OPACITY, Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { WordKnowledge } from '@/types/kanji';

interface WordActionsProps {
  /** Whether the word is already in a list. */
  listed: boolean;
  /** In My words; null while loading (the action waits). */
  mine: boolean | null;
  /** Null while loading. */
  knowledge: WordKnowledge | null;
  onLists: () => void;
  onToggleMine: () => void;
  onToggleKnown: () => void;
}

/**
 * What the learner can do with a word, in one quiet row between two hairlines: lists, My words (its flashcard) and,
 * separately, whether they know it. A state shows in the icon's shape and the label, not in colour alone.
 */
export function WordActions({ listed, mine, knowledge, onLists, onToggleMine, onToggleKnown }: WordActionsProps) {
  const { colors } = useTheme();
  const known = knowledge === 'known';
  return (
    <View style={[styles.row, { borderColor: colors.border }]}>
      <Action
        icon={ListPlus}
        label={listed ? 'Lists' : 'Add to list'}
        accessibilityLabel={listed ? 'Change lists' : 'Add to a list'}
        onPress={onLists}
      />
      {mine !== null ? (
        <Action
          icon={Star}
          filled={mine}
          label={mine ? 'In My words' : 'Add to My words'}
          accessibilityLabel={mine ? 'In My words. Remove' : 'Add to My words, for flashcards'}
          onPress={onToggleMine}
        />
      ) : null}
      {knowledge !== null ? (
        <Action
          icon={known ? CircleCheck : Circle}
          tone={known ? 'known' : 'indigo'}
          label={known ? 'Known' : knowledge === 'learning' ? 'Learning · I know it' : 'I know this'}
          accessibilityLabel={known ? 'Known. Mark as not known yet' : 'Mark as known'}
          onPress={onToggleKnown}
        />
      ) : null}
    </View>
  );
}

function Action({
  icon: Icon,
  label,
  accessibilityLabel,
  onPress,
  filled = false,
  tone = 'indigo',
}: {
  icon: LucideIcon;
  label: string;
  accessibilityLabel: string;
  onPress: () => void;
  filled?: boolean;
  tone?: 'indigo' | 'known';
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [styles.action, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
    >
      <Icon
        color={tone === 'known' ? colors.sage : colors.indigo}
        fill={filled ? colors.indigo : 'transparent'}
        size={IconSize.md}
      />
      <Text
        style={[styles.label, { color: tone === 'known' ? colors.sageText : colors.indigoText }]}
        maxFontSizeMultiplier={MaxScale.label}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: Spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  action: {
    flex: 1,
    minHeight: 64,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
    paddingVertical: Spacing.sm,
  },
  label: {
    ...TextStyles.meta,
    textAlign: 'center',
  },
});
