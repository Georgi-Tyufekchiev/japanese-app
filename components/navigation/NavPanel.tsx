import { usePathname, useRouter, type Href } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Fragment } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  BookOpen,
  ChartColumn,
  Footprints,
  GraduationCap,
  House,
  Languages,
  ListChecks,
  Music,
  RefreshCcw,
  Settings,
  type LucideIcon,
} from 'lucide-react-native';

import { SquishPressable } from '@/components/Motion';
import { Fonts, IconSize, MaxScale, Radius, SECTION_TITLE_STYLE, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { navCall, stackHolds, stackTab } from '@/utils/navTargets';

/** iPad: the panel is a column beside the tabs; iPhone: a drawer over them (docs/navigation-redesign.md 5). */
export const ON_IPAD = Platform.OS === 'ios' && Platform.isPad;

/** A place the panel leads to: one of the six tabs (by route name), or a page pushed over them. */
export type NavItem = { key: string; label: string; icon: LucideIcon } & ({ tab: string } | { href: Href });

/** The panel's groups, in order: the tabs, then the top-level pages outside them. */
export const NAV_GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: 'Study',
    items: [
      { key: 'index', label: 'Today', icon: House, tab: 'index' },
      { key: 'lessons', label: 'Lessons', icon: GraduationCap, tab: 'lessons' },
      { key: 'kanji', label: 'Kanji', icon: BookOpen, tab: 'kanji' },
      { key: 'words', label: 'Words', icon: Languages, tab: 'words' },
      { key: 'lists', label: 'Lists', icon: ListChecks, href: '/words/lists' },
      { key: 'songs', label: 'Songs', icon: Music, tab: 'songs' },
      { key: 'review', label: 'Review', icon: RefreshCcw, tab: 'review/index' },
      { key: 'stats', label: 'Stats', icon: ChartColumn, tab: 'stats' },
    ],
  },
  {
    title: 'More',
    items: [
      { key: 'journey', label: 'Tama’s journey', icon: Footprints, href: '/journey' },
      { key: 'settings', label: 'Settings', icon: Settings, href: '/settings' },
    ],
  },
];

/** The key of the tab showing now, to highlight its row. */
export function activeNavKey(state: BottomTabBarProps['state']): string | null {
  const route = state.routes[state.index];
  const name = route?.name;
  // Lists live in the Words tab's stack: light the Lists row while the learner is in them.
  if (name === 'words') {
    const inner = (route as { state?: { index?: number; routes: { name: string }[] } } | undefined)?.state;
    const innerName = inner && typeof inner.index === 'number' ? inner.routes[inner.index]?.name : undefined;
    if (innerName?.startsWith('lists')) return 'lists';
  }
  for (const group of NAV_GROUPS) {
    for (const item of group.items) if ('tab' in item && item.tab === name) return item.key;
  }
  return null;
}

/** Whether the tab stack `href` belongs to already holds that page (the routes the tab's navigator keeps). */
function inTabStack(state: BottomTabBarProps['state'], href: string): boolean {
  const tab = stackTab(href);
  const route = tab ? state.routes.find((r) => r.name === tab) : undefined;
  const inner = (route as { state?: { routes: { name: string }[] } } | undefined)?.state;
  return inner ? stackHolds(href, inner.routes.map((r) => r.name)) : false;
}

/**
 * Opens a row's place. A tab goes through the same `tabPress` event as the tab bar, so tapping the tab showing now
 * pops its stack to the top, as the bar does; a page is pushed over the tabs.
 */
export function useNavSelect({ state, emitter, navigateToTab }: Pick<BottomTabBarProps, 'state' | 'emitter' | 'navigateToTab'>) {
  const router = useRouter();
  const pathname = usePathname();
  return (item: NavItem) => {
    if ('href' in item) {
      const href = item.href;
      const call = typeof href === 'string' ? navCall(href, pathname, inTabStack(state, href)) : { method: 'push' as const };
      if (call.method === 'dismissTo') router.dismissTo(href);
      else if (call.method === 'push') router.push(href, call.options);
      return;
    }
    const route = state.routes.find((r) => r.name === item.tab);
    if (!route) return;
    const focused = state.routes[state.index]?.key === route.key;
    const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (!focused && !event.defaultPrevented) navigateToTab(route.key);
  };
}

interface NavPanelProps {
  active: string | null;
  onSelect: (item: NavItem) => void;
  /** Space above the first group (the status bar's inset plus a little). */
  topInset: number;
  bottomInset: number;
}

/**
 * The navigation panel: rounded groups of rows (an outline icon and a label, thin separators), the row showing now
 * softly tinted with its icon and label in indigo's text shade, like an iOS sidebar. Never a solid fill.
 */
export function NavPanel({ active, onSelect, topInset, bottomInset }: NavPanelProps) {
  const { colors } = useTheme();
  return (
    <ScrollView
      contentContainerStyle={[styles.content, { paddingTop: topInset, paddingBottom: bottomInset + Spacing.md }]}
      showsVerticalScrollIndicator={false}
    >
      {NAV_GROUPS.map((group) => (
        <View key={group.title} style={styles.groupBlock}>
          <Text
            accessibilityRole="header"
            maxFontSizeMultiplier={MaxScale.label}
            style={[styles.groupTitle, { color: colors.textSecondary }]}
          >
            {group.title}
          </Text>
          <View style={[styles.group, { backgroundColor: colors.surface }]}>
            {group.items.map((item, index) => {
              const selected = item.key === active;
              // No line next to the tinted row: the tint is the edge.
              const separated = index > 0 && !selected && group.items[index - 1]?.key !== active;
              const Icon = item.icon;
              const tint = selected ? colors.indigoText : colors.textSecondary;
              return (
                <Fragment key={item.key}>
                  {separated ? (
                    <View style={[styles.separator, { backgroundColor: colors.border }]} />
                  ) : index > 0 ? (
                    <View style={styles.separatorSpace} />
                  ) : null}
                  <SquishPressable
                    accessibilityRole="button"
                    accessibilityLabel={item.label}
                    accessibilityState={{ selected }}
                    onPress={() => onSelect(item)}
                    style={[styles.row, selected && { backgroundColor: colors.indigoSoft }]}
                  >
                    <Icon color={tint} size={IconSize.md} strokeWidth={selected ? 2.25 : 1.75} />
                    <Text
                      numberOfLines={1}
                      maxFontSizeMultiplier={MaxScale.label}
                      style={[
                        styles.label,
                        { color: selected ? colors.indigoText : colors.text },
                        selected && styles.labelSelected,
                      ]}
                    >
                      {item.label}
                    </Text>
                  </SquishPressable>
                </Fragment>
              );
            })}
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: Spacing.md,
    gap: Spacing.lg,
  },
  groupBlock: {
    gap: Spacing.xs,
  },
  groupTitle: {
    ...SECTION_TITLE_STYLE,
    marginLeft: Spacing.md,
  },
  group: {
    borderRadius: Radius.lg,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    minHeight: 44,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  label: {
    flex: 1,
    fontFamily: Fonts.latin,
    fontSize: Type.md,
  },
  labelSelected: {
    fontWeight: '600',
  },
  // Inset past the icon, as iOS lists draw them.
  separator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: Spacing.md + IconSize.md + Spacing.md,
  },
  separatorSpace: {
    height: StyleSheet.hairlineWidth,
  },
});
