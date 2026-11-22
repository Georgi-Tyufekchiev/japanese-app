import { Menu } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { SquishPressable } from '@/components/Motion';
import { HEADER_BUTTON_INSET, IconSize, PRESSED_OPACITY } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { setSidebarOpen as saveSidebarOpen } from '@/services/db';
import { useNavStore } from '@/store/navStore';

import { ON_IPAD } from './NavPanel';

/** The round button: 36 pt, with the hit area grown to 44. */
const SIZE = 36;
const HIT_SLOP = (44 - SIZE) / 2;

/**
 * The round menu button at the top left of each tab's first page: on iPad it shows and hides the side panel (the
 * choice kept on this device), on iPhone it opens the drawer.
 */
export function MenuButton() {
  const { colors } = useTheme();
  const sidebarOpen = useNavStore((s) => s.sidebarOpen);
  const drawerOpen = useNavStore((s) => s.drawerOpen);
  const expanded = ON_IPAD ? sidebarOpen : drawerOpen;

  const toggle = () => {
    const { setSidebarOpen, setDrawerOpen } = useNavStore.getState();
    if (!ON_IPAD) {
      setDrawerOpen(!drawerOpen);
      return;
    }
    setSidebarOpen(!sidebarOpen);
    void saveSidebarOpen(!sidebarOpen).catch(() => undefined);
  };

  return (
    <View style={styles.inset}>
      <SquishPressable
        accessibilityRole="button"
        accessibilityLabel={expanded ? 'Hide menu' : 'Show menu'}
        accessibilityState={{ expanded }}
        hitSlop={HIT_SLOP}
        onPress={toggle}
        style={[styles.button, { backgroundColor: colors.surface, borderColor: colors.border }]}
      >
        {({ pressed }) => (
          <View style={{ opacity: pressed ? PRESSED_OPACITY : 1 }}>
            <Menu color={colors.text} size={IconSize.md} />
          </View>
        )}
      </SquishPressable>
    </View>
  );
}

const styles = StyleSheet.create({
  // Mirrors the Settings gear's inset on the right.
  inset: {
    paddingHorizontal: HEADER_BUTTON_INSET,
  },
  button: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

/** The menu button as a `headerLeft`. */
const menuButton = () => <MenuButton />;

/**
 * Stack `screenOptions` that put the menu button on every page of a tab's stack on iPad. `headerBackVisible` keeps
 * the native back button (and its swipe) beside it on deeper pages; on iPhone nothing changes.
 */
export const IPAD_MENU_OPTIONS = ON_IPAD ? ({ headerLeft: menuButton, headerBackVisible: true } as const) : {};
