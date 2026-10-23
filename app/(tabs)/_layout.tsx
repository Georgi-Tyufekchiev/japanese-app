import { Tabs } from 'expo-router/js-tabs';
import { BookOpen, House, Languages, RefreshCcw, Settings } from 'lucide-react-native';

import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

export default function TabLayout() {
  const { colors } = useTheme();

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.indigo,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
        tabBarLabelStyle: { fontFamily: Fonts.latin, fontSize: 11 },
        headerStyle: { backgroundColor: colors.background },
        headerShadowVisible: false,
        headerTintColor: colors.text,
        headerTitleStyle: { fontFamily: Fonts.uiBold },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: 'Dashboard', tabBarIcon: ({ color, size }) => <House color={color} size={size} /> }}
      />
      <Tabs.Screen
        name="kanji"
        options={{
          title: 'Kanji',
          headerShown: false,
          tabBarIcon: ({ color, size }) => <BookOpen color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="words"
        options={{
          title: 'Words',
          headerShown: false,
          tabBarIcon: ({ color, size }) => <Languages color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="review/index"
        options={{ title: 'Review', tabBarIcon: ({ color, size }) => <RefreshCcw color={color} size={size} /> }}
      />
      <Tabs.Screen
        name="settings"
        options={{ title: 'Settings', tabBarIcon: ({ color, size }) => <Settings color={color} size={size} /> }}
      />
    </Tabs>
  );
}
