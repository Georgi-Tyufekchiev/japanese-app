import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { groupKey, wordDefinition } from '@/components/kanji/groups';
import { KnownToggle } from '@/components/KnownToggle';
import { RubyWord } from '@/components/RubyWord';
import { Section } from '@/components/Section';
import { Fonts, IconSize, PRESSED_OPACITY, Spacing, TextStyles, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { READING_TYPE_LABELS, type KanjiWord, type WordKnowledge } from '@/types/kanji';
import { readingLabel, type ReadingGroup } from '@/utils/readingGroups';

interface KanjiWordsProps {
  /** The readings that have words. */
  groups: ReadingGroup[];
  /** The readings with no common word. */
  alsoRead: ReadingGroup[];
  literal: string;
  onOpenWord: (word: KanjiWord) => void;
  onKnownChange: (wordId: number, knowledge: WordKnowledge) => void;
  /** Whether there are more words than shown, and whether they are all showing. */
  hasMore: boolean;
  showingAll: boolean;
  onToggleAll: () => void;
  onGroupLayout: (key: string, event: LayoutChangeEvent) => void;
}

/**
 * "In words": the kanji's words under the reading it takes in them. Each word's Japanese on its own line with one
 * definition under it; audio and the known check are targets of their own at the right.
 */
export function KanjiWords({
  groups,
  alsoRead,
  literal,
  onOpenWord,
  onKnownChange,
  hasMore,
  showingAll,
  onToggleAll,
  onGroupLayout,
}: KanjiWordsProps) {
  const { colors } = useTheme();
  return (
    <Section
      title="In words"
      action={
        hasMore ? (
          <Pressable
            onPress={onToggleAll}
            accessibilityRole="button"
            accessibilityState={{ expanded: showingAll }}
            style={({ pressed }) => [styles.showAll, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
          >
            <Text style={[styles.showAllLabel, { color: colors.indigoText }]}>{showingAll ? 'Show fewer' : 'Show all'}</Text>
          </Pressable>
        ) : undefined
      }
    >
      {groups.map((group) => (
        <View key={groupKey(group)} onLayout={(event) => onGroupLayout(groupKey(group), event)}>
          <ReadingWords group={group} literal={literal} onOpenWord={onOpenWord} onKnownChange={onKnownChange} />
        </View>
      ))}
      <AlsoRead groups={alsoRead} />
    </Section>
  );
}

type ReadingWordsProps = Pick<KanjiWordsProps, 'literal' | 'onOpenWord' | 'onKnownChange'> & { group: ReadingGroup };

function ReadingWords({ group, literal, onOpenWord, onKnownChange }: ReadingWordsProps) {
  const { colors } = useTheme();
  const label = group.type === 'special' ? 'Special readings' : readingLabel(group.reading ?? '');
  const accent =
    group.type === 'on' ? colors.indigoText : group.type === 'kun' ? colors.sageText : colors.textSecondary;
  return (
    <View>
      <View style={styles.header}>
        <Text style={[styles.type, { color: colors.textSecondary }]}>{READING_TYPE_LABELS[group.type]}</Text>
        <Text style={[styles.label, { color: accent }]} accessibilityRole="header">
          {label}
        </Text>
        {group.reading ? <AudioButton text={group.reading} size={IconSize.sm} box={44} /> : null}
      </View>
      {group.words.map((word, index) => (
        <View
          key={word.id}
          style={[
            styles.word,
            index < group.words.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
          ]}
        >
          <Pressable
            onPress={() => onOpenWord(word)}
            accessibilityRole="button"
            accessibilityLabel={`${word.word}, ${word.reading}, ${wordDefinition(word)}${word.hasRelations ? ', has similar or opposite words' : ''}`}
            style={({ pressed }) => [styles.main, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
          >
            <RubyWord
              segments={word.furigana}
              conjugation={word.conjugation}
              fontSize={Type.xl}
              highlight={literal}
              highlightColor={group.type === 'special' ? undefined : accent}
            />
            <Text style={[styles.definition, { color: colors.textSecondary }]} lineBreakStrategyIOS="push-out">
              {wordDefinition(word)}
              {word.hasRelations ? <Text style={{ color: colors.indigoText }}>{'  ≈↔'}</Text> : null}
            </Text>
          </Pressable>
          <AudioButton text={word.reading} size={IconSize.md} label={`Play ${word.word}`} box={44} />
          <View style={styles.known}>
            <KnownToggle wordId={word.id} knowledge={word.knowledge} onChange={(next) => onKnownChange(word.id, next)} />
          </View>
        </View>
      ))}
    </View>
  );
}

/** Readings with no common word, on one quiet line instead of an empty row each. */
function AlsoRead({ groups }: { groups: ReadingGroup[] }) {
  const { colors } = useTheme();
  if (groups.length === 0) return null;
  return (
    <Text style={[styles.alsoRead, { color: colors.textSecondary }]}>
      Also read{' '}
      {groups.map((group, index) => (
        <Text key={groupKey(group)} style={{ color: group.type === 'on' ? colors.indigoText : colors.sageText }}>
          {index > 0 ? '  ' : ''}
          {readingLabel(group.reading ?? '')}
        </Text>
      ))}
    </Text>
  );
}

const styles = StyleSheet.create({
  showAll: {
    minHeight: 44,
    justifyContent: 'center',
    marginVertical: -Spacing.ms,
  },
  showAllLabel: {
    ...TextStyles.rowDetail,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 44,
  },
  type: {
    fontFamily: Fonts.kanji,
    fontSize: Type.sm,
  },
  label: {
    flexShrink: 1,
    fontFamily: Fonts.uiBold,
    fontSize: Type.body,
  },
  word: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  main: {
    flex: 1,
    minHeight: 72,
    justifyContent: 'center',
    gap: Spacing.xs,
    paddingVertical: Spacing.ms,
  },
  definition: {
    ...TextStyles.rowDetail,
    fontSize: Type.md,
  },
  known: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  alsoRead: {
    ...TextStyles.rowDetail,
  },
});
