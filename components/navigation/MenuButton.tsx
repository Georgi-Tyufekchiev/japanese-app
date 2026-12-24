import { Menu } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { SquishPressable } from '@/components/Motion';
import { IconSize, PRESSED_OPACITY } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { setSidebarOpen as saveSidebarOpen } from '@/services/db';
import { useNavStore } from '@/store/navStore';

import { ON_IPAD } from './NavPanel';

/**
 * The menu button at the top left: a bare 44 pt target, no circle or fill. On iPad it shows and hides the side panel
 * (the choice kept on this device), on iPhone it opens the drawer. Root pages draw it in `RootHeader`; on iPad the
 * native header of a deeper page carries it too (`IPAD_MENU_OPTIONS`).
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
    <SquishPressable
      accessibilityRole="button"
      accessibilityLabel={expanded ? 'Hide menu' : 'Show menu'}
      accessibilityState={{ expanded }}
      onPress={toggle}
      style={styles.button}
    >
      {({ pressed }) => (
        <View style={{ opacity: pressed ? PRESSED_OPACITY : 1 }}>
          <Menu color={colors.text} size={IconSize.lg} />
        </View>
      )}
    </SquishPressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 44,
    height: 44,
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
