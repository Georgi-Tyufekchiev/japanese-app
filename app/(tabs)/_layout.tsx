import { useRouter } from 'expo-router';
import { BottomTabBar, Tabs, type BottomTabBarProps } from 'expo-router/js-tabs';
import { useEffect } from 'react';
import { StyleSheet, Text, type ColorValue } from 'react-native';
import { BookOpen, ChartNoAxesColumn, Music, Notebook, RotateCcw, Search, Settings, Sun, type LucideIcon } from 'lucide-react-native';

import { HeaderAction } from '@/components/navigation/HeaderAction';
import { NavDrawer } from '@/components/navigation/NavDrawer';
import { ON_IPAD } from '@/components/navigation/NavPanel';
import { rootHeader } from '@/components/navigation/RootHeader';
import { SideBar } from '@/components/navigation/SideBar';
import { Fonts, MaxScale, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { getSidebarOpen } from '@/services/db';
import { useNavStore } from '@/store/navStore';

/** A tab's icon: a heavier stroke on the active tab (with its semibold label), so it is not told apart by colour alone. */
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

/** A tab's label, semibold when active. */
function tabLabel(title: string) {
  return function TabLabel({ color, focused }: { color: ColorValue; focused: boolean }) {
    return (
      <Text
        style={[styles.label, { color }, focused && styles.labelActive]}
        numberOfLines={1}
        // On a 320 pt phone or at a large text size a long name shrinks a little rather than cut off.
        adjustsFontSizeToFit
        minimumFontScale={0.8}
        maxFontSizeMultiplier={MaxScale.label}
      >
        {title}
      </Text>
    );
  };
}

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
        tabBarStyle: {
          backgroundColor: colors.background,
          borderTopColor: colors.border,
          borderTopWidth: StyleSheet.hairlineWidth,
        },
        header: rootHeader,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Today',
          tabBarAccessibilityLabel: barLabel('Today', 1),
          tabBarIcon: tabIcon(Sun),
          tabBarLabel: tabLabel('Today'),
          headerRight: () => (
            <HeaderAction icon={Settings} accessibilityLabel="Settings" onPress={() => router.push('/settings')} />
          ),
        }}
      />
      <Tabs.Screen
        name="lessons"
        options={{
          title: 'Lessons',
          tabBarAccessibilityLabel: barLabel('Lessons', 2),
          headerShown: false,
          tabBarIcon: tabIcon(BookOpen),
          tabBarLabel: tabLabel('Lessons'),
        }}
      />
      <Tabs.Screen
        name="kanji"
        options={{
          title: 'Kanji',
          tabBarAccessibilityLabel: barLabel('Kanji', 3),
          headerShown: false,
          tabBarIcon: tabIcon(Notebook),
          tabBarLabel: tabLabel('Kanji'),
        }}
      />
      <Tabs.Screen
        name="words"
        options={{
          title: 'Words',
          tabBarAccessibilityLabel: barLabel('Words', 4),
          headerShown: false,
          tabBarIcon: tabIcon(Search),
          tabBarLabel: tabLabel('Words'),
        }}
      />
      <Tabs.Screen
        name="songs"
        options={{
          title: 'Songs',
          tabBarAccessibilityLabel: barLabel('Songs', 5),
          headerShown: false,
          tabBarIcon: tabIcon(Music),
          tabBarLabel: tabLabel('Songs'),
        }}
      />
      <Tabs.Screen
        name="review/index"
        options={{
          title: 'Review',
          tabBarAccessibilityLabel: barLabel('Review', 6),
          tabBarIcon: tabIcon(RotateCcw),
          tabBarLabel: tabLabel('Review'),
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
          tabBarIcon: tabIcon(ChartNoAxesColumn),
          tabBarLabel: tabLabel('Stats'),
          tabBarItemStyle: { display: 'none' },
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  label: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    lineHeight: 16,
  },
  labelActive: {
    fontWeight: '600',
  },
});
