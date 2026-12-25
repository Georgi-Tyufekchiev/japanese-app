import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, FlatList, StyleSheet, Text, View } from 'react-native';

import { ActionBar } from '@/components/ActionBar';
import { FilledButton } from '@/components/FilledButton';
import { InfoButton } from '@/components/InfoButton';
import { ListRow } from '@/components/ListRow';
import { ReadingColumn, Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { clearProblems, readProblems, shareProblems } from '@/services/problemLog';
import { screenName, whenText, type ProblemEntry } from '@/utils/problemLog';

const rowKey = (entry: ProblemEntry, index: number) => `${entry.at} ${index}`;

/** What went wrong lately (Settings → Problem log), newest first; a tap shows the details. */
export default function ProblemLogScreen() {
  const { colors } = useTheme();
  const [entries, setEntries] = useState<ProblemEntry[]>([]);
  const [open, setOpen] = useState<string | null>(null);

  useFocusEffect(useCallback(() => setEntries(readProblems()), []));

  const share = () => void shareProblems().catch(() => Alert.alert('Could not share'));

  const confirmClear = () =>
    Alert.alert('Clear the log?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Clear',
        style: 'destructive',
        onPress: () => {
          clearProblems();
          setEntries([]);
        },
      },
    ]);

  if (entries.length === 0) {
    return (
      <View style={[styles.empty, { backgroundColor: colors.background }]}>
        <Text style={[styles.emptyText, { color: colors.textSecondary }]}>No problems logged.</Text>
        <InfoButton
          title="Problem log"
          text={[
            'Kept on this phone and sent nowhere unless you share it. Japanese text and keys are taken out.',
            'A crash of iOS’s own parts shows only in iPhone Settings → Privacy & Security → Analytics & Improvements → Analytics Data.',
          ]}
        />
      </View>
    );
  }

  return (
    <View style={[styles.page, { backgroundColor: colors.background }]}>
      <FlatList
        data={entries}
        extraData={open}
        keyExtractor={rowKey}
        contentContainerStyle={styles.content}
        renderItem={({ item, index }) => {
          const key = rowKey(item, index);
          const shown = open === key;
          const times = item.count ? ` · ${item.count} times` : '';
          return (
            <View>
              <ListRow
                title={item.title}
                detail={`${screenName(item.screen)} · ${whenText(item.at)}${times}`}
                expanded={shown}
                last={shown}
                onPress={() => setOpen(shown ? null : key)}
              />
              {shown ? (
                <View style={[styles.details, { borderBottomColor: colors.border }]}>
                  {item.detail ? (
                    <Text selectable style={[styles.detail, { color: colors.text }]}>
                      {item.detail}
                    </Text>
                  ) : null}
                  {item.trail?.length ? (
                    <Text selectable style={[styles.detail, { color: colors.textSecondary }]}>
                      {['Before it', ...item.trail].join('\n')}
                    </Text>
                  ) : null}
                </View>
              ) : null}
            </View>
          );
        }}
      />
      <ActionBar secondary={<FilledButton label="Clear" variant="plain" onPress={confirmClear} />}>
        <FilledButton label="Share" onPress={share} />
      </ActionBar>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
  },
  content: {
    ...ReadingColumn,
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.lg,
  },
  details: {
    gap: Spacing.sm,
    paddingBottom: Spacing.ms,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  detail: {
    ...TextStyles.meta,
    fontVariant: ['tabular-nums'],
  },
  empty: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    padding: Spacing.lg,
  },
  emptyText: {
    ...TextStyles.body,
  },
});
