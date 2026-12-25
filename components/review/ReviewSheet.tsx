import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Fonts, PRESSED_OPACITY, SHEET_TITLE_STYLE, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

interface ReviewSheetProps {
  visible: boolean;
  title: string;
  onClose: () => void;
  /** Called once the sheet has finished closing: navigate from here, not while it is still on screen. */
  onDismiss?: () => void;
  children: ReactNode;
}

/** iOS page sheet with a title and Done, for the Review tab's set-up and settings. */
export function ReviewSheet({ visible, title, onClose, onDismiss, children }: ReviewSheetProps) {
  const { colors } = useTheme();
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      // A swipe down closes it too, through onRequestClose.
      allowSwipeDismissal
      onRequestClose={onClose}
      onDismiss={onDismiss}
    >
      <View style={[styles.sheet, { backgroundColor: colors.background }]}>
        <View style={styles.header}>
          <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Done"
            style={({ pressed }) => [styles.doneTarget, pressed && styles.pressed]}
          >
            <Text style={[styles.done, { color: colors.indigoText }]}>Done</Text>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">{children}</ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
  },
  title: {
    ...SHEET_TITLE_STYLE,
    flexShrink: 1,
  },
  doneTarget: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  pressed: {
    opacity: PRESSED_OPACITY,
  },
  done: {
    fontFamily: Fonts.latin,
    fontSize: Type.button,
    fontWeight: '600',
  },
  content: {
    padding: Spacing.md,
    gap: Spacing.lg,
    paddingBottom: Spacing.xl,
  },
});
