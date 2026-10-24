import type { LucideIcon } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';

import { SquishPressable } from '@/components/Motion';
import { Fonts, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

interface PracticeTileProps {
  icon: LucideIcon;
  title: string;
  /** One short line, e.g. "18 cards" or "Write whole words". */
  detail: string;
  /** Accent and its soft tint for the icon badge. */
  color: string;
  tint: string;
  width: number;
  disabled?: boolean;
  onPress: () => void;
}

/** Square-ish grid tile for a practice mode: a coloured icon badge, a title and one line. */
export function PracticeTile({ icon: Icon, title, detail, color, tint, width, disabled = false, onPress }: PracticeTileProps) {
  const { colors } = useTheme();
  return (
    <SquishPressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${detail}`}
      style={[
        styles.tile,
        { width, backgroundColor: colors.surface, borderColor: colors.border, opacity: disabled ? 0.45 : 1 },
      ]}
    >
      <View style={[styles.badge, { backgroundColor: tint }]}>
        <Icon color={color} size={20} />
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
    fontSize: 15,
    fontWeight: '600',
  },
  detail: {
    fontFamily: Fonts.latin,
    fontSize: 12,
    lineHeight: 16,
  },
});
