import { useRef, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';

import { useReducedMotion } from '@/components/Motion';
import { Section } from '@/components/Section';
import { Fonts, MaxScale, PRESSED_OPACITY, ReadingColumn, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

export interface ReferencePart {
  title: string;
  /** Its name in the index, when shorter than the title. */
  short?: string;
  action?: ReactNode;
  content: ReactNode;
}

/**
 * A topic page of the Reference: flat sections one after another, and with three or more a line of their names at the
 * top that scrolls to each. Only that line scrolls sideways.
 */
export function ReferencePage({ parts, lead }: { parts: readonly ReferencePart[]; lead?: ReactNode }) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const page = useRef<ScrollViewInstance>(null);
  const places = useRef(new Map<string, number>());
  return (
    <ScrollView ref={page} style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      {parts.length >= 3 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={[styles.index, { borderBottomColor: colors.border }]}
          contentContainerStyle={styles.indexRow}
        >
          {parts.map((part) => (
            <Pressable
              key={part.title}
              onPress={() => page.current?.scrollTo({ y: places.current.get(part.title) ?? 0, animated: !reduceMotion })}
              accessibilityRole="button"
              accessibilityLabel={`Jump to ${part.title}`}
              style={({ pressed }) => [styles.jump, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
            >
              <Text style={[styles.jumpText, { color: colors.indigoText }]} maxFontSizeMultiplier={MaxScale.label}>
                {part.short ?? part.title}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      {lead}
      {parts.map((part) => (
        <View key={part.title} onLayout={(event) => places.current.set(part.title, event.nativeEvent.layout.y)}>
          <Section title={part.title} action={part.action}>
            {part.content}
          </Section>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    ...ReadingColumn,
    padding: Spacing.md,
    gap: Spacing.xl,
    paddingBottom: Spacing.xl,
  },
  index: {
    flexGrow: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
    // The names run to the screen's edge as they scroll; the page's gap under it is for sections.
    marginHorizontal: -Spacing.md,
    marginTop: -Spacing.sm,
    marginBottom: -Spacing.sm,
  },
  indexRow: {
    paddingHorizontal: Spacing.md,
    gap: Spacing.lg,
  },
  jump: {
    minHeight: 44,
    minWidth: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  jumpText: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
  },
});
