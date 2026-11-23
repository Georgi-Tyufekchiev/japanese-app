import { useFocusEffect, useRouter } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { SectionTitle } from '@/components/SectionTitle';
import { Fonts, IconSize, MaxScale, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { getSpeakSets } from '@/services/db/speak';
import type { SpeakSet } from '@/utils/repeatAfterMe';

/**
 * The Speak section (docs/speaking.md 5.6): what can I say with my words today? For now the learner's sets, each
 * opening Repeat after me; Talk and past conversations come with step 3. A page over the tabs, opened from the
 * navigation panel (docs/navigation-redesign.md 5).
 */

const countLabel = (set: SpeakSet): string => {
  const unit = set.ref.kind === 'lines' ? 'line' : 'word';
  return `${set.count} ${unit}${set.count === 1 ? '' : 's'}`;
};

export default function SpeakScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const [sets, setSets] = useState<SpeakSet[] | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      getSpeakSets()
        .then((found) => {
          if (active) setSets(found);
        })
        .catch(() => {
          if (active) setSets([]);
        });
      return () => {
        active = false;
      };
    }, []),
  );

  const open = (set: SpeakSet) => router.push({ pathname: '/speak/repeat', params: { set: set.key } });

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <SectionTitle>Your sets</SectionTitle>
      {sets === null ? (
        <ActivityIndicator color={colors.indigo} />
      ) : sets.length === 0 ? (
        <Text style={[styles.empty, { color: colors.textSecondary }]}>No words or saved lines yet.</Text>
      ) : (
        <View style={[styles.group, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          {sets.map((set, index) => {
            const kanji = set.ref.kind === 'kanji';
            return (
              <Pressable
                key={set.key}
                onPress={() => open(set)}
                accessibilityRole="button"
                accessibilityLabel={`Repeat after me, ${[set.title, set.detail, countLabel(set)].filter(Boolean).join(', ')}`}
                style={({ pressed }) => [
                  styles.row,
                  index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
                  { opacity: pressed ? PRESSED_OPACITY : 1 },
                ]}
              >
                <View style={styles.names}>
                  <Text
                    numberOfLines={1}
                    maxFontSizeMultiplier={MaxScale.label}
                    style={[kanji ? styles.kanji : styles.name, { color: colors.text }]}
                  >
                    {set.title}
                  </Text>
                  {set.detail ? (
                    <Text numberOfLines={1} maxFontSizeMultiplier={MaxScale.label} style={[styles.detail, { color: colors.textSecondary }]}>
                      {set.detail}
                    </Text>
                  ) : null}
                </View>
                <Text maxFontSizeMultiplier={MaxScale.label} style={[styles.count, { color: colors.textSecondary }]}>
                  {countLabel(set)}
                </Text>
                <ChevronRight color={colors.textSecondary} size={IconSize.md} />
              </Pressable>
            );
          })}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: Spacing.md,
    gap: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  empty: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    lineHeight: 21,
  },
  group: {
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 56,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
  },
  names: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: Spacing.sm,
  },
  name: {
    flexShrink: 1,
    fontFamily: Fonts.ui,
    fontSize: Type.md,
    lineHeight: 21,
  },
  kanji: {
    fontFamily: Fonts.kanji,
    fontSize: Type.xl,
    lineHeight: 30,
  },
  detail: {
    flexShrink: 1,
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 18,
  },
  count: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 18,
    fontVariant: ['tabular-nums'],
  },
});
