import { Check } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';

import { ListRow } from '@/components/ListRow';
import { RubyNote } from '@/components/RubyNote';
import { RubyText } from '@/components/RubyText';
import { IconSize, MaxScale, Spacing, TextStyles, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { MetDetail } from '@/services/db/songCounts';
import { rubyPlainText, stripRuby } from '@/utils/ruby';
import type { MetItem } from '@/utils/songCounts';

interface MetRowProps {
  detail: MetDetail;
  item: MetItem;
  onPress: () => void;
  /** The full ranking: its place, the songs it is in, and a check when it is known. */
  rank?: number;
  last?: boolean;
}

/** A kanji, word or grammar pattern of the learner's songs, with the lines it is in. */
export function MetRow({ detail, item, onPress, rank, last }: MetRowProps) {
  const { colors } = useTheme();
  const full = rank !== undefined;
  const known = full && item.state === 'known';
  const lines = `${item.lines} ${item.lines === 1 ? 'line' : 'lines'}`;
  const notes = [
    item.state === 'learning' ? 'learning' : null,
    full ? `${item.songs} ${item.songs === 1 ? 'song' : 'songs'}` : null,
  ].filter((n) => n !== null);
  const meaning = stripRuby(detail.meaning);
  const name =
    detail.kind === 'kanji' ? detail.literal : detail.kind === 'words' ? rubyPlainText(detail.furigana) || detail.word : stripRuby(detail.title);
  const under = [detail.meaning, ...notes].join(' · ');
  return (
    <ListRow
      title={name}
      titleNode={
        <>
          {detail.kind === 'words' && <RubyText segments={detail.furigana} fontSize={Type.lg} />}
          {detail.kind === 'grammar' && <RubyNote text={detail.title} style={[styles.pattern, { color: colors.text }]} />}
          <RubyNote text={under} style={[styles.under, { color: colors.textSecondary }]} />
        </>
      }
      leading={
        full || detail.kind === 'kanji' ? (
          <View style={styles.leading}>
            {full && (
              <Text maxFontSizeMultiplier={MaxScale.label} style={[styles.rank, { color: colors.textSecondary }]}>
                {rank}
              </Text>
            )}
            {detail.kind === 'kanji' && (
              <Text maxFontSizeMultiplier={MaxScale.label} style={[styles.kanji, { color: colors.text }]}>
                {detail.literal}
              </Text>
            )}
          </View>
        ) : undefined
      }
      value={full ? item.lines : lines}
      // Its room is kept when there is no check, so the numbers stay in one column.
      trailing={full ? <View style={styles.check}>{known && <Check size={IconSize.sm} color={colors.sageText} />}</View> : undefined}
      chevron={false}
      last={last}
      onPress={onPress}
      accessibilityLabel={[rank, name, meaning, ...notes, lines, known ? 'known' : null].filter(Boolean).join(', ')}
    />
  );
}

const styles = StyleSheet.create({
  leading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  rank: {
    ...TextStyles.meta,
    fontVariant: ['tabular-nums'],
    minWidth: 28,
  },
  kanji: {
    ...TextStyles.jpLead,
  },
  pattern: {
    ...TextStyles.rowTitle,
  },
  under: {
    ...TextStyles.rowDetail,
  },
  check: {
    width: IconSize.sm,
  },
});
