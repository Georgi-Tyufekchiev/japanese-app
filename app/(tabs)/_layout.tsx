import { useRouter } from 'expo-router';
import { BottomTabBar, Tabs, type BottomTabBarProps } from 'expo-router/js-tabs';
import { useEffect } from 'react';
import { Pressable, type ColorValue } from 'react-native';
import { BookOpen, ChartColumn, GraduationCap, House, Languages, Music, RefreshCcw, Settings, type LucideIcon } from 'lucide-react-native';

import { MenuButton } from '@/components/navigation/MenuButton';
import { NavDrawer } from '@/components/navigation/NavDrawer';
import { ON_IPAD } from '@/components/navigation/NavPanel';
import { SideBar } from '@/components/navigation/SideBar';
import { Fonts, HEADER_BUTTON_INSET, IconSize, PRESSED_OPACITY, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { getSidebarOpen } from '@/services/db';
import { useNavStore } from '@/store/navStore';

/** A tab's icon: a heavier stroke on the active tab, so it is not told apart by colour alone. */
function tabIcon(Icon: LucideIcon) {
  return function TabIcon({ color, size, focused }: { color: ColorValue; size: number; focused: boolean }) {
    return <Icon color={color} size={size} strokeWidth={focused ? 2.25 : 1.5} />;
  };
}

/**
 * iPad: the tabs are a side panel on the left that the menu button hides; iPhone: the bottom bar, plus the same panel
 * as a drawer from the menu button (docs/navigation-redesign.md 5).
 */
function renderTabBar(props: BottomTabBarProps) {
  if (ON_IPAD) return <SideBar {...props} />;
  return (
    <>
      <BottomTabBar {...props} />
      <NavDrawer {...props} />
    </>
  );
}

/**
 * The bottom bar's VoiceOver label ("Review, tab, 6 of 6"). The navigator counts every route, and Stats sits in the
 * panel only (its bar item is collapsed), so the position is told here; the panel's own rows have their labels.
 */
const BAR_TABS = 6;
const barLabel = (name: string, position: number) => `${name}, tab, ${position} of ${BAR_TABS}`;

/** The menu button, on each tab's first page (pages further in have their back button there). */
const menuButton = () => <MenuButton />;

export default function TabLayout() {
  const { colors } = useTheme();
  const router = useRouter();

  // The iPad's open or closed panel is kept per device.
  useEffect(() => {
    if (!ON_IPAD) return;
    getSidebarOpen()
      .then((open) => useNavStore.getState().setSidebarOpen(open))
      .catch(() => useNavStore.getState().setSidebarOpen(true));
  }, []);

  return (
    <Tabs
      tabBar={renderTabBar}
      screenOptions={{
        tabBarActiveTintColor: colors.indigo,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarPosition: ON_IPAD ? 'left' : 'bottom',
        tabBarVariant: 'uikit',
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
        tabBarLabelStyle: { fontFamily: Fonts.latin, fontSize: Type.xs },
        headerStyle: { backgroundColor: colors.background },
        headerShadowVisible: false,
        headerTintColor: colors.text,
        headerTitleStyle: { fontFamily: Fonts.uiBold },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Today',
          tabBarAccessibilityLabel: barLabel('Today', 1),
          tabBarIcon: tabIcon(House),
          headerLeft: menuButton,
          headerRight: () => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Settings"
              hitSlop={8}
              onPress={() => router.push('/settings')}
              style={({ pressed }) => ({
                minWidth: 44,
                minHeight: 44,
                paddingHorizontal: HEADER_BUTTON_INSET,
                alignItems: 'center',
                justifyContent: 'center',
                opacity: pressed ? PRESSED_OPACITY : 1,
              })}
            >
              <Settings color={colors.indigo} size={IconSize.lg} />
            </Pressable>
          ),
        }}
      />
      <Tabs.Screen
        name="lessons"
        options={{
          title: 'Lessons',
          tabBarAccessibilityLabel: barLabel('Lessons', 2),
          headerShown: false,
          tabBarIcon: tabIcon(GraduationCap),
        }}
      />
      <Tabs.Screen
        name="kanji"
        options={{
          title: 'Kanji',
          tabBarAccessibilityLabel: barLabel('Kanji', 3),
          headerShown: false,
          tabBarIcon: tabIcon(BookOpen),
        }}
      />
      <Tabs.Screen
        name="words"
        options={{
          title: 'Words',
          tabBarAccessibilityLabel: barLabel('Words', 4),
          headerShown: false,
          tabBarIcon: tabIcon(Languages),
        }}
      />
      <Tabs.Screen
        name="songs"
        options={{
          title: 'Songs',
          tabBarAccessibilityLabel: barLabel('Songs', 5),
          headerShown: false,
          tabBarIcon: tabIcon(Music),
        }}
      />
      <Tabs.Screen
        name="review/index"
        options={{
          title: 'Review',
          tabBarAccessibilityLabel: barLabel('Review', 6),
          tabBarIcon: tabIcon(RefreshCcw),
          headerLeft: menuButton,
        }}
      />
      {/*
        Stats is in the side panel (iPad column, iPhone drawer) but not the iPhone's bottom bar. `href: null` would
        hide it from the panel too (the navigator drops hidden routes from the tab bar's state and redirects away from
        one), so the bar's item is collapsed instead; the route stays in the state the panel navigates by.
      */}
      <Tabs.Screen
        name="stats"
        options={{
          title: 'Stats',
          tabBarIcon: tabIcon(ChartColumn),
          headerLeft: menuButton,
          tabBarItemStyle: { display: 'none' },
        }}
      />
    </Tabs>
  );
}
