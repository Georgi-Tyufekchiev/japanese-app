import { SectionList, StyleSheet, View } from 'react-native';

import { AppClipRow } from '@/components/songs/AppClipRow';
import { SectionTitle } from '@/components/SectionTitle';
import { ReadingColumn, Spacing } from '@/constants/theme';
import { useHiddenClips } from '@/hooks/useHiddenClips';
import { useTheme } from '@/hooks/useTheme';
import { FANCAMS } from '@/utils/fancams';
import { clipOwner } from '@/utils/footage';

const SECTIONS = [...new Set(FANCAMS.map((c) => c.who))].map((who) => ({ title: clipOwner(who), data: FANCAMS.filter((c) => c.who === who) }));

/** The app's own clips for Reels, each with a switch. */
export default function ReelClipsScreen() {
  const { colors } = useTheme();
  const { hidden, toggle } = useHiddenClips();
  return (
    <SectionList
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
      sections={SECTIONS}
      extraData={hidden}
      keyExtractor={(clip) => clip.id}
      stickySectionHeadersEnabled={false}
      renderSectionHeader={({ section }) => (
        <View style={styles.heading}>
          <SectionTitle>{section.title}</SectionTitle>
        </View>
      )}
      renderItem={({ item }) => <AppClipRow clip={item} title={item.song ?? 'Any song'} on={!hidden.has(item.id)} onToggle={(on) => toggle(item.id, on)} />}
    />
  );
}

const styles = StyleSheet.create({
  content: {
    ...ReadingColumn,
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  heading: {
    paddingTop: Spacing.lg,
  },
});
