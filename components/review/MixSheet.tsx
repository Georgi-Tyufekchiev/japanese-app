import { ChevronRight, Plus, X } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { OptionSheet } from '@/components/OptionSheet';
import { Stepper } from '@/components/Stepper';
import { Fonts, IconSize, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { CustomList } from '@/types/kanji';
import { MIX_EXTRA_LISTS_MAX, MIX_KIND_MAX, type MixedCards, type MixSettings } from '@/types/review';
import { mixTotal } from '@/utils/mixedReview';

import { ReviewSheet } from './ReviewSheet';

type MixListKey = 'verbListId' | 'adjectiveListId';
/** The picker's target: one of the two fixed kinds, or a new extra list. */
type Picking = MixListKey | 'extra';

/** Each kind with the kanji on its badge: 字 (character), 動 (動詞, verb), 形 (形容詞, adjective). */
const KINDS: readonly { key: 'kanji' | 'verbs' | 'adjectives'; label: string; glyph: string; listKey: MixListKey | null }[] =
  [
    { key: 'kanji', label: 'Kanji', glyph: '字', listKey: null },
    { key: 'verbs', label: 'Verbs', glyph: '動', listKey: 'verbListId' },
    { key: 'adjectives', label: 'Adjectives', glyph: '形', listKey: 'adjectiveListId' },
  ];

interface MixSheetProps {
  visible: boolean;
  mix: MixSettings | null;
  /** What the mixed review would hold now, per kind. */
  cards: MixedCards | null;
  /** Lists that have words, to take verbs and adjectives from. */
  lists: CustomList[];
  onChange: (changes: Partial<MixSettings>) => void;
  onStart: () => void;
  onClose: () => void;
}

/**
 * Set up and start the mixed review: how many kanji, verbs and adjectives, and the list each kind of word
 * comes from. Start waits for the sheet to close before opening the review.
 */
export function MixSheet({ visible, mix, cards, lists, onChange, onStart, onClose }: MixSheetProps) {
  const { colors } = useTheme();
  const [picking, setPicking] = useState<Picking | null>(null);
  const startPending = useRef(false);
  const accents = { kanji: colors.indigoText, verbs: colors.sageText, adjectives: colors.amberText };
  const tints = { kanji: colors.indigoSoft, verbs: colors.sageSoft, adjectives: colors.amberSoft };
  const total = cards ? mixTotal(cards) : 0;
  const extras = mix?.extraLists ?? [];
  const setExtras = (next: typeof extras) => onChange({ extraLists: next });

  return (
    <ReviewSheet
      visible={visible}
      title="Mixed review"
      onClose={onClose}
      onDismiss={() => {
        if (!startPending.current) return;
        startPending.current = false;
        onStart();
      }}
    >
      <Text style={[styles.intro, { color: colors.textSecondary }]}>
        Kanji and words from your lists as flashcards, all in one go. Cards due today come first, then ones you
        haven&apos;t seen; if that isn&apos;t enough, cards that aren&apos;t due fill in as practice. New cards here
        count toward today&apos;s new cards.
      </Text>
      {KINDS.map((kind) => {
        const list = kind.listKey ? lists.find((l) => l.id === mix?.[kind.listKey as MixListKey]) : undefined;
        const ready = cards?.[kind.key] ?? [];
        const due = ready.filter((c) => !c.practice && !c.isNew).length;
        return (
          <View key={kind.key} style={[styles.kind, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.kindTop}>
              <View style={[styles.badge, { backgroundColor: tints[kind.key] }]}>
                <Text style={[styles.glyph, { color: accents[kind.key] }]}>{kind.glyph}</Text>
              </View>
              <View style={styles.kindText}>
                <Text style={[styles.kindName, { color: colors.text }]}>{kind.label}</Text>
                <Text style={[styles.kindNote, { color: colors.textSecondary }]} numberOfLines={1}>
                  {kind.listKey && !list
                    ? 'Choose a list below'
                    : `${ready.length} ready · ${due} due today`}
                </Text>
              </View>
              <Stepper
                value={mix ? mix[kind.key] : null}
                min={0}
                max={MIX_KIND_MAX}
                onChange={(count) => onChange({ [kind.key]: count })}
                label={`${kind.label.toLowerCase()} in the mixed review`}
              />
            </View>
            {kind.listKey ? (
              <Pressable
                onPress={() => setPicking(kind.listKey)}
                disabled={lists.length === 0}
                accessibilityRole="button"
                accessibilityLabel={`${kind.label} from ${list?.name ?? 'no list'}. Change`}
                style={({ pressed }) => [
                  styles.listRow,
                  { borderTopColor: colors.border, opacity: pressed ? 0.6 : 1 },
                ]}
              >
                <Text style={[styles.listLabel, { color: colors.textSecondary }]}>From</Text>
                <Text style={[styles.listName, { color: list ? colors.text : accents[kind.key] }]} numberOfLines={1}>
                  {lists.length === 0 ? 'No list with words yet' : (list?.name ?? 'Choose a list')}
                </Text>
                {lists.length > 0 ? <ChevronRight color={colors.textSecondary} size={IconSize.sm} /> : null}
              </Pressable>
            ) : (
              <Text style={[styles.listFixed, { borderTopColor: colors.border, color: colors.textSecondary }]}>
                From the kanji you have started
              </Text>
            )}
          </View>
        );
      })}
      {extras.map((extra, index) => {
        const list = lists.find((l) => l.id === extra.listId);
        const ready = cards?.extras[index] ?? [];
        const due = ready.filter((c) => !c.practice && !c.isNew).length;
        return (
          <View key={extra.listId} style={[styles.kind, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.kindTop}>
              <View style={styles.kindText}>
                <Text style={[styles.kindName, { color: colors.text }]} numberOfLines={1}>
                  {list?.name ?? 'List'}
                </Text>
                <Text style={[styles.kindNote, { color: colors.textSecondary }]} numberOfLines={1}>
                  All its words · {ready.length} ready · {due} due today
                </Text>
              </View>
              <Stepper
                value={extra.count}
                min={0}
                max={MIX_KIND_MAX}
                onChange={(count) => setExtras(extras.map((e, i) => (i === index ? { ...e, count } : e)))}
                label={`words from ${list?.name ?? 'the list'} in the mixed review`}
              />
              <Pressable
                onPress={() => setExtras(extras.filter((_, i) => i !== index))}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={`Remove ${list?.name ?? 'the list'} from the mixed review`}
              >
                <X color={colors.textSecondary} size={IconSize.md} />
              </Pressable>
            </View>
          </View>
        );
      })}
      {extras.length < MIX_EXTRA_LISTS_MAX && lists.some((l) => !extras.some((e) => e.listId === l.id)) ? (
        <FilledButton
          label="Add a list"
          icon={Plus}
          variant="outline"
          onPress={() => setPicking('extra')}
        />
      ) : null}
      <FilledButton
        label={total === 0 ? 'Nothing to mix yet' : `Start · ${total} cards`}
        color={colors.amber}
        disabled={total === 0}
        onPress={() => {
          startPending.current = true;
          onClose();
        }}
      />
      <OptionSheet<number>
        visible={picking !== null}
        title={picking === 'extra' ? 'Add words from' : picking === 'adjectiveListId' ? 'Adjectives from' : 'Verbs from'}
        options={(picking === 'extra' ? lists.filter((l) => !extras.some((e) => e.listId === l.id)) : lists).map((l) => ({
          value: l.id,
          label: `${l.name} · ${l.wordCount} words`,
        }))}
        selected={picking && picking !== 'extra' && mix ? (mix[picking] ?? NaN) : NaN}
        onSelect={(listId) => {
          if (picking === 'extra') setExtras([...extras, { listId, count: 5 }]);
          else if (picking) onChange({ [picking]: listId });
        }}
        onClose={() => setPicking(null)}
      />
    </ReviewSheet>
  );
}

const styles = StyleSheet.create({
  intro: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 20,
  },
  kind: {
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.sm + 4,
    gap: Spacing.sm,
  },
  kindTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm + 2,
  },
  badge: {
    width: 36,
    height: 36,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  glyph: {
    fontFamily: Fonts.kanjiBold,
    fontSize: Type.lg,
  },
  kindText: {
    flex: 1,
    gap: 1,
  },
  kindName: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
  },
  kindNote: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingTop: Spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  listLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
  },
  listName: {
    flex: 1,
    fontFamily: Fonts.ui,
    fontSize: Type.md,
    textAlign: 'right',
  },
  listFixed: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    paddingTop: Spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
