import { useRouter } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { Platform, Pressable, type ColorValue } from 'react-native';
import { BookOpen, GraduationCap, House, Languages, RefreshCcw, Settings, type LucideIcon } from 'lucide-react-native';

import { Fonts, IconSize, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

/** A tab's icon: a heavier stroke on the active tab, so it is not told apart by colour alone. */
function tabIcon(Icon: LucideIcon) {
  return function TabIcon({ color, size, focused }: { color: ColorValue; size: number; focused: boolean }) {
    return <Icon color={color} size={size} strokeWidth={focused ? 2.25 : 1.5} />;
  };
}

/** iPad: the tab bar is a column on the left (docs/navigation-redesign.md 5); iPhone keeps the bottom bar. */
const ON_IPAD = Platform.OS === 'ios' && Platform.isPad;

export default function TabLayout() {
  const { colors } = useTheme();
  const router = useRouter();

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.indigo,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarPosition: ON_IPAD ? 'left' : 'bottom',
        tabBarVariant: 'uikit',
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border, borderRightColor: colors.border },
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
          tabBarIcon: tabIcon(House),
          headerRight: () => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Settings"
              hitSlop={8}
              onPress={() => router.push('/settings')}
              style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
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
          headerShown: false,
          tabBarIcon: tabIcon(GraduationCap),
        }}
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
    </Tabs>
  );
}
