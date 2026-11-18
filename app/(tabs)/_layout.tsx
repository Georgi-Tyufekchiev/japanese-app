import { Tabs } from 'expo-router/js-tabs';
import type { ColorValue } from 'react-native';
import { BookOpen, House, Languages, RefreshCcw, Settings, type LucideIcon } from 'lucide-react-native';

import { Fonts, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

/** A tab's icon: a heavier stroke on the active tab, so it is not told apart by colour alone. */
function tabIcon(Icon: LucideIcon) {
  return function TabIcon({ color, size, focused }: { color: ColorValue; size: number; focused: boolean }) {
    return <Icon color={color} size={size} strokeWidth={focused ? 2.25 : 1.5} />;
  };
}

export default function TabLayout() {
  const { colors } = useTheme();

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.indigo,
        tabBarInactiveTintColor: colors.textSecondary,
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
        options={{ title: 'Dashboard', tabBarIcon: tabIcon(House) }}
      />
      <Tabs.Screen
        name="kanji"
        options={{
          title: 'Kanji',
          headerShown: false,
          tabBarIcon: tabIcon(BookOpen),
        }}
      />
      <Tabs.Screen
        name="words"
        options={{
          title: 'Words',
          headerShown: false,
          tabBarIcon: tabIcon(Languages),
        }}
      />
      <Tabs.Screen
        name="review/index"
        options={{ title: 'Review', tabBarIcon: tabIcon(RefreshCcw) }}
      />
      <Tabs.Screen
        name="settings"
        options={{ title: 'Settings', tabBarIcon: tabIcon(Settings) }}
      />
    </Tabs>
  );
}
