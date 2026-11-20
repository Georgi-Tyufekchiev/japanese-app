import { ChevronDown, ChevronUp } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { FadeIn } from '@/components/Motion';
import { Fonts, IconSize, PRESSED_OPACITY, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

interface LessonGroupProps {
  title: string;
  /** Beside the title, quiet: "12 · 5 to learn". */
  count: string;
  open: boolean;
  onToggle: () => void;
  /** A hairline above the header, between groups. */
  divider?: boolean;
  children: ReactNode;
}

/**
 * A collapsible group inside a section of the lesson page (the words by kind): the header row, as the Review tab's
 * "More practice" disclosure, then the content when open (faded in, at once with Reduce Motion: `FadeIn`).
 */
export function LessonGroup({ title, count, open, onToggle, divider = false, children }: LessonGroupProps) {
  const { colors } = useTheme();
  const Chevron = open ? ChevronUp : ChevronDown;
  return (
    <View style={divider ? { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth } : null}>
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${count}`}
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => [styles.header, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
      >
        <Text style={[styles.title, { color: colors.text }]}>
          {title}
        </Text>
        <Text style={[styles.count, { color: colors.textSecondary }]} numberOfLines={1}>
          {count}
        </Text>
        <Chevron color={colors.textSecondary} size={IconSize.sm} />
      </Pressable>
      {open ? <FadeIn>{children}</FadeIn> : null}
    </View>
  );
}

/** "Show all 6" / "Show fewer" under a short list, as the word page's "More examples". */
export function ShowAllToggle({
  expanded,
  onToggle,
  more,
  less = 'Show fewer',
}: {
  expanded: boolean;
  onToggle: () => void;
  /** The label while collapsed: "Show all 6". */
  more: string;
  less?: string;
}) {
  const { colors } = useTheme();
  const Chevron = expanded ? ChevronUp : ChevronDown;
  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="button"
      accessibilityState={{ expanded }}
      hitSlop={8}
      style={({ pressed }) => [styles.toggle, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
    >
      <Text style={[styles.toggleLabel, { color: colors.indigoText }]}>{expanded ? less : more}</Text>
      <Chevron color={colors.indigoText} size={IconSize.sm} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 44,
    paddingHorizontal: Spacing.xs,
  },
  title: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
  },
  count: {
    flex: 1,
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
  },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Spacing.xs,
    paddingVertical: Spacing.sm,
  },
  toggleLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    fontWeight: '600',
  },
});
