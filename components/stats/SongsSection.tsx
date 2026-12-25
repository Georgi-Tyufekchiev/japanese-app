import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { ListRow } from '@/components/ListRow';
import { SegmentedControl } from '@/components/SegmentedControl';
import { Spacing, TextStyles } from '@/constants/theme';
import { useMetDetails, useSongCounts } from '@/hooks/useSongCounts';
import { useTheme } from '@/hooks/useTheme';
import { coverage, MET_KINDS, type MetKind } from '@/utils/songCounts';

import { BigCount } from './BigCount';
import { MetRow } from './MetRow';
import { MET_SEGMENTS } from './metKinds';
import { RateTrack } from './RateTrack';
import { StatsSection } from './StatsSection';
import { useGrow } from './useGrow';
import { useOpenMet } from './useOpenMet';

const TITLE = 'In your songs';
const INFO = [
  'Counts the lines of the songs in your library; a repeated chorus counts once. Doubtful words and unclear grammar are left out.',
  'Known: held for three weeks as a flashcard, marked known, or written up to Confident. Grammar: taught by your lesson or an earlier one.',
  'The tick shows where knowing these five would bring you.',
];
const COUNTED: Record<MetKind, string> = {
  kanji: 'of the kanji in your songs known',
  words: 'of the words in your songs known',
  grammar: 'of the grammar in your songs from your lessons',
};
/** About the section's height with its five rows, so what is under it doesn't jump. */
const LOADING_HEIGHT = 500;

/** What the learner meets in their songs, and how much of it they know. Loads on its own; nothing without songs. */
export function SongsSection({ revision }: { revision: number }) {
  const { colors } = useTheme();
  const router = useRouter();
  const open = useOpenMet();
  const { state } = useSongCounts(revision);
  const [kind, setKind] = useState<MetKind>('kanji');
  const data = state.status === 'ready' ? state.data : null;
  const figures = data && coverage(data[kind]);
  const details = useMetDetails(
    data ? Object.fromEntries(MET_KINDS.map((k) => [k, coverage(data[k])?.next.map((i) => i.key) ?? []])) : {},
  );
  const grow = useGrow(data && details ? kind : null);

  if (state.status === 'reading' || (data && !details)) {
    return (
      <StatsSection title={TITLE} info={INFO}>
        <View style={styles.loading}>
          <Text style={[styles.note, { color: colors.textSecondary }]}>Reading your songs…</Text>
        </View>
      </StatsSection>
    );
  }
  if (!data || !details) return null;

  const rows = (figures?.next ?? []).flatMap((item) => {
    const detail = details[kind]?.get(item.key);
    return detail ? [{ item, detail }] : [];
  });
  return (
    <StatsSection title={TITLE} info={INFO}>
      <SegmentedControl segments={MET_SEGMENTS} selected={kind} onSelect={setKind} accessibilityLabel="Kind" />
      {!figures ? (
        <Text style={[styles.note, { color: colors.textSecondary }]}>None in your songs</Text>
      ) : (
        <>
          <View accessible accessibilityLabel={`${figures.percent}% ${COUNTED[kind]}`}>
            <BigCount value={`${figures.percent}%`} text={COUNTED[kind]} />
          </View>
          <View style={styles.track}>
            <RateTrack value={figures.percent / 100} mark={rows.length > 0 ? figures.withNext / 100 : undefined} grow={grow} />
          </View>
          {figures.next.length === 0 ? (
            <Text style={[styles.note, { color: colors.textSecondary }]}>All known</Text>
          ) : (
            <Text accessibilityRole="header" style={[styles.heading, { color: colors.textSecondary }]}>
              Met most, not known yet
            </Text>
          )}
          <View>
            {rows.map(({ item, detail }) => (
              <MetRow key={item.key} item={item} detail={detail} onPress={() => open(detail)} />
            ))}
            <ListRow title="See all" last onPress={() => router.push({ pathname: '/most-met', params: { kind } } as unknown as Href)} />
          </View>
        </>
      )}
    </StatsSection>
  );
}

const styles = StyleSheet.create({
  loading: {
    minHeight: LOADING_HEIGHT,
  },
  note: {
    ...TextStyles.rowDetail,
  },
  track: {
    flexDirection: 'row',
  },
  heading: {
    ...TextStyles.meta,
    fontWeight: '600',
    paddingTop: Spacing.sm,
  },
});
