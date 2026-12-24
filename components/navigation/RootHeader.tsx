import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MenuButton } from '@/components/navigation/MenuButton';
import { MaxScale, Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

/** What both navigators hand their `header` (the tabs' JS header and the stacks' native-stack one). */
export interface RootHeaderProps {
  options: {
    title?: string;
    headerTitle?: unknown;
    headerRight?: (props: { tintColor?: string; canGoBack: boolean }) => ReactNode;
  };
  route: { name: string };
}

/**
 * The one header of the root pages (Today, Lessons, Kanji, Words, Songs, Review, Stats): the bare menu button, the
 * page's name left-aligned after it, and the page's action at the right. Drawn here rather than by the native bar,
 * which puts its own capsule round a custom item. Deeper pages keep the native header (`detailHeaderOptions`), so
 * swipe back stays.
 */
export function RootHeader({ options, route }: RootHeaderProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const title = typeof options.headerTitle === 'string' ? options.headerTitle : (options.title ?? route.name);
  return (
    <View
      style={{
        backgroundColor: colors.background,
        paddingTop: insets.top,
        paddingLeft: insets.left,
        paddingRight: insets.right,
      }}
    >
      <View style={styles.row}>
        <MenuButton />
        <Text
          style={[styles.title, { color: colors.text }]}
          accessibilityRole="header"
          numberOfLines={1}
          // A long name at a large text size shrinks to fit beside the action rather than cut off.
          adjustsFontSizeToFit
          minimumFontScale={0.7}
          maxFontSizeMultiplier={MaxScale.display}
        >
          {title}
        </Text>
        {options.headerRight?.({ tintColor: colors.indigo, canGoBack: false })}
      </View>
    </View>
  );
}

/** `header: rootHeader` in either navigator's screen options. */
export const rootHeader = (props: RootHeaderProps) => <RootHeader options={props.options} route={props.route} />;

const styles = StyleSheet.create({
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    // The menu glyph is centred in its 44 pt target, so 6 puts its edge on the page's 16 pt margin.
    paddingLeft: 6,
    paddingRight: Spacing.md,
  },
  title: {
    ...TextStyles.rootTitle,
    flex: 1,
  },
});
