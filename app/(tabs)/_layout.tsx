import { useRouter } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { Platform, Pressable, type ColorValue } from 'react-native';
import { BookOpen, GraduationCap, House, Languages, RefreshCcw, Settings, type LucideIcon } from 'lucide-react-native';

import { Fonts, HEADER_BUTTON_INSET, IconSize, PRESSED_OPACITY, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

/** A tab's icon: a heavier stroke on the active tab, so it is not told apart by colour alone. */
function tabIcon(Icon: LucideIcon) {
  return function TabIcon({ color, size, focused }: { color: ColorValue; size: number; focused: boolean }) {
    return <Icon color={color} size={size} strokeWidth={focused ? 2.25 : 1.5} />;
  };
}

/** iPad: the tab bar is a column on the left (docs/navigation-redesign.md 5); iPhone keeps the bottom bar. */
const ON_IPAD = Platform.OS === 'ios' && Platform.isPad;

/** Width of the iPad's left tab column. */
const IPAD_SIDEBAR_WIDTH = 220;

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
        // The default left sidebar is 360pt wide: on iPad a narrow column (merged last, so it wins).
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          borderRightColor: colors.border,
          ...(ON_IPAD ? { minWidth: 0, width: IPAD_SIDEBAR_WIDTH } : null),
        },
        tabBarLabelStyle: { fontFamily: Fonts.latin, fontSize: ON_IPAD ? Type.md : Type.xs },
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
