import { useRef, type ReactNode } from 'react';
import { Pressable, ScrollView, type ScrollViewInstance, StyleSheet, Text, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActionBar } from '@/components/ActionBar';
import { MaxScale, PRESSED_OPACITY, ReadingColumn, Spacing, TextStyles, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

/**
 * The pieces the practice questions and the word review share: the grammar drill's page (`WorkbookQuestion`): the
 * header, one instruction line, the Japanese on the flat page, and the action in the bar at the foot.
 */

/** An iPhone SE or mini held upright: little room under the header once the bar (and a canvas or keypad) is there. */
export function useShortScreen(): boolean {
  return useWindowDimensions().height < 700;
}

/**
 * A question without a canvas: everything under the header scrolls; `footer` sits in the `ActionBar`. With `showEnd`
 * (just answered) it scrolls to the end, so the verdict is in view on a short screen.
 */
export function QuestionPage({ header, children, footer, contentStyle, showEnd = false }: {
  header: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
  showEnd?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const short = useShortScreen();
  const scroll = useRef<ScrollViewInstance>(null);
  return (
    <View style={styles.column}>
      <View style={styles.header}>{header}</View>
      <ScrollView
        ref={scroll}
        onContentSizeChange={() => {
          if (showEnd) scroll.current?.scrollToEnd({ animated: false });
        }}
        alwaysBounceVertical={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          short && styles.contentShort,
          !footer && { paddingBottom: insets.bottom + Spacing.lg },
          contentStyle,
        ]}
      >
        {children}
      </ScrollView>
      {footer ? <ActionBar>{footer}</ActionBar> : null}
    </View>
  );
}

/** What to do, in one line, with the page's one quiet switch at the right (Write it, ふりがな). */
export function Instruction({ text, action }: {
  text: string;
  /** null: the row's switch has gone for now, and the row keeps its height. */
  action?: { label: string; onPress: () => void; selected?: boolean; accessibilityLabel?: string } | null;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.instructionRow, action !== undefined && styles.holdsAction]}>
      <Text style={[styles.instruction, { color: colors.text }]} maxFontSizeMultiplier={MaxScale.display}>
        {text}
      </Text>
      {action ? (
        <Pressable
          onPress={action.onPress}
          accessibilityRole={action.selected === undefined ? 'button' : 'switch'}
          accessibilityState={action.selected === undefined ? undefined : { checked: action.selected }}
          accessibilityLabel={action.accessibilityLabel}
          style={({ pressed }) => [
            styles.action,
            action.selected ? { backgroundColor: colors.indigoSoft } : null,
            { opacity: pressed ? PRESSED_OPACITY : 1 },
          ]}
        >
          <Text style={[styles.actionLabel, { color: colors.indigoText }]} maxFontSizeMultiplier={MaxScale.label}>
            {action.label}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/**
 * The size for a word standing alone: `max` points, less for a long one so it keeps to one line (never under 28).
 * `beside`: the width kept for a button next to it.
 */
export function useWordSize(text: string, max = 56, beside = 0): number {
  const { width, fontScale } = useWindowDimensions();
  const room = (width - Spacing.md * 2 - beside) / Math.min(fontScale, MaxScale.display);
  return Math.max(Type.xxl, Math.min(max, Math.floor(room / Math.max(1, [...text].length))));
}

const styles = StyleSheet.create({
  column: { flex: 1 },
  header: { paddingHorizontal: Spacing.md },
  content: { ...ReadingColumn, paddingHorizontal: Spacing.md, paddingTop: Spacing.ms, paddingBottom: Spacing.lg, gap: Spacing.md },
  contentShort: { paddingTop: Spacing.sm, paddingBottom: Spacing.sm, gap: Spacing.sm },
  instructionRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  holdsAction: { minHeight: 44 },
  instruction: { ...TextStyles.title, flex: 1 },
  action: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'flex-end', paddingHorizontal: Spacing.sm, borderRadius: Spacing.ms },
  actionLabel: { ...TextStyles.rowDetail, fontWeight: '600' },
});
