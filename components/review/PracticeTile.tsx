import type { LucideIcon } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';

import { SquishPressable } from '@/components/Motion';
import { Fonts, IconSize, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

/** A colour that means something (writing indigo, flashcards sage, mixed review amber), or none. */
export type PracticeTileAccent = 'indigo' | 'sage' | 'amber' | 'neutral';

const SOFT = { indigo: 'indigoSoft', sage: 'sageSoft', amber: 'amberSoft' } as const;

interface PracticeTileProps {
  icon: LucideIcon;
  title: string;
  /** One short line, e.g. "18 cards" or "Write whole words". */
  detail: string;
  /** The icon badge's colour; neutral (the default) for drills whose colour would mean nothing. */
  accent?: PracticeTileAccent;
  width: number;
  disabled?: boolean;
  onPress: () => void;
}

/** Square-ish grid tile for a practice mode: an icon badge, a title and one line. */
export function PracticeTile({ icon: Icon, title, detail, accent = 'neutral', width, disabled = false, onPress }: PracticeTileProps) {
  const { colors } = useTheme();
  const iconColor = accent === 'neutral' ? colors.textSecondary : colors[accent];
  const tint = accent === 'neutral' ? colors.border : colors[SOFT[accent]];
  return (
    <SquishPressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${detail}`}
      accessibilityState={{ disabled }}
      style={[
        styles.tile,
        { width, backgroundColor: colors.surface, borderColor: colors.border, opacity: disabled ? 0.45 : 1 },
      ]}
    >
      <View style={[styles.badge, { backgroundColor: tint }]}>
        <Icon color={iconColor} size={IconSize.md} />
      </View>
      <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
        {title}
      </Text>
      <Text style={[styles.detail, { color: colors.textSecondary }]} numberOfLines={2}>
        {detail}
      </Text>
    </SquishPressable>
  );
}

const styles = StyleSheet.create({
  tile: {
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.sm + 4,
    gap: Spacing.xs,
    minHeight: 118,
  },
  badge: {
    width: 38,
    height: 38,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.xs,
  },
  title: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
  },
  detail: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    lineHeight: 16,
  },
});
