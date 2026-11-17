import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeftRight, Check, Grid3x3, ListOrdered, Pencil, Plus, SquarePen, Trash, Target } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { Card } from '@/components/Card';
import { DrawnKanji } from '@/components/DrawnKanji';
import { FilledButton } from '@/components/FilledButton';
import { KanjiGlyph } from '@/components/KanjiGlyph';
import { KnownToggle } from '@/components/KnownToggle';
import { LeitnerSelector } from '@/components/LeitnerSelector';
import { FadeIn } from '@/components/Motion';
import { NoteCard } from '@/components/NoteCard';
import { RadicalTree } from '@/components/RadicalTree';
import { RubyText } from '@/components/RubyText';
import { RubyWord } from '@/components/RubyWord';
import { KanjiWordRelations } from '@/components/WordRelations';
import { Fonts, jlptColor, leitnerColor, Radius, SECTION_TITLE_STYLE, Spacing, withAlpha } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import {
  deleteCustomSentence,
  getCustomSentences,
  getKanjiDetails,
  getListsForKanji,
  setLeitnerStatus,
} from '@/services/db';
import { useBrowserStore } from '@/store/browserStore';
import {
  gradeLabel,
  leitnerName,
  READING_TYPE_LABELS,
  type CustomList,
  type CustomSentence,
  type KanjiDetails,
  type KanjiWord,
  type LeitnerStatus,
} from '@/types/kanji';
import { groupWordsByReading, type ReadingGroup } from '@/utils/readingGroups';
import { parseRubyText, rubySpokenText } from '@/utils/ruby';

const WORDS_PER_READING = 3;

interface ScreenData {
  literal: string;
  details: KanjiDetails | null;
  lists: CustomList[];
  sentences: CustomSentence[];
}

export default function KanjiDetailScreen() {
  const { literal } = useLocalSearchParams<{ literal: string }>();
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const notifyProgressChanged = useBrowserStore((state) => state.notifyProgressChanged);
  const [data, setData] = useState<ScreenData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showStrokeNumbers, setShowStrokeNumbers] = useState(false);

  // Reload on every focus: returning from the sentence editor or list sheet must show their changes.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      (async () => {
        const details = await getKanjiDetails(literal);
        const [lists, sentences] = details
          ? await Promise.all([getListsForKanji(details.id), getCustomSentences(details.id)])
          : [[], []];
        if (active) setData({ literal, details, lists, sentences });
      })().catch((e: unknown) => {
        if (active) setError(e instanceof Error ? e.message : String(e));
      });
      return () => {
        active = false;
      };
    }, [literal]),
  );

  const current = data?.literal === literal ? data : null;
  const details = current?.details ?? null;

  const changeLeitner = useCallback(
    async (status: LeitnerStatus) => {
      if (!details) return;
      setData((d) => (d?.details ? { ...d, details: { ...d.details, leitnerBox: status } } : d));
      try {
        await setLeitnerStatus(details.id, status);
        notifyProgressChanged();
      } catch (e) {
        Alert.alert('Could not update progress', e instanceof Error ? e.message : String(e));
        setData((d) => (d?.details ? { ...d, details: { ...d.details, leitnerBox: details.leitnerBox } } : d));
      }
    },
    [details, notifyProgressChanged],
  );

  const openKanji = useCallback(
    (target: string) => router.push({ pathname: '/kanji/[literal]', params: { literal: target } }),
    [router],
  );
  const openWord = useCallback(
    (word: { id: number }) => router.push({ pathname: '/kanji/word/[id]', params: { id: String(word.id) } }),
    [router],
  );

  if (!current || !details) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        {error || (current && !details) ? (
          <Text style={{ color: colors.vermilion, fontFamily: Fonts.latin }}>
            {error ?? `${literal} is not in the dictionary.`}
          </Text>
        ) : (
          <ActivityIndicator color={colors.indigo} />
        )}
      </View>
    );
  }

  const readingGroups = groupWordsByReading(details.onyomi, details.kunyomi, details.words, WORDS_PER_READING);
  const kanjiId = String(details.id);

  const confirmDeleteSentence = (sentence: CustomSentence) => {
    Alert.alert('Delete sentence?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          deleteCustomSentence(sentence.id)
            .then(() => setData((d) => (d ? { ...d, sentences: d.sentences.filter((s) => s.id !== sentence.id) } : d)))
            .catch((e: unknown) => Alert.alert('Could not delete', e instanceof Error ? e.message : String(e)));
        },
      },
    ]);
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ title: details.literal }} />
      <ScrollView contentContainerStyle={styles.content}>
        {/* Writing progress & lists */}
        <View style={styles.headerBlock}>
          <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>Writing progress</Text>
          <LeitnerSelector value={details.leitnerBox} onChange={(status) => void changeLeitner(status)} />
          {details.leitnerBox === 5 ? (
            <Text style={[styles.knownKanji, { color: colors.sage }]}>✓ You know this kanji: its reviews come rarely now.</Text>
          ) : (
            <FilledButton
              label="I know this kanji"
              icon={Check}
              size="small"
              variant="outline"
              color={colors.sage}
              onPress={() => void changeLeitner(5)}
              style={styles.knownButton}
            />
          )}
          <Text style={[styles.sectionLabel, styles.listsLabel, { color: colors.textSecondary }]}>Lists</Text>
          <View style={styles.lists}>
            {current.lists.map((list) => (
              <Pressable
                key={list.id}
                onPress={() => router.push({ pathname: '/kanji/lists/[id]', params: { id: String(list.id) } })}
                style={[styles.listChip, { backgroundColor: colors.surface, borderColor: colors.border }]}
                accessibilityRole="button"
                accessibilityLabel={`Open list ${list.name}`}
              >
                <Text style={[styles.listChipLabel, { color: colors.text }]}>{list.name}</Text>
              </Pressable>
            ))}
            <Pressable
              onPress={() =>
                router.push({ pathname: '/kanji/add-to-list', params: { kind: 'kanji', id: kanjiId, label: details.literal } })
              }
              style={[styles.listChip, styles.addToList, { borderColor: colors.indigo }]}
              accessibilityRole="button"
            >
              <Plus color={colors.indigo} size={14} />
              <Text style={[styles.listChipLabel, { color: colors.indigo }]}>Add to list</Text>
            </Pressable>
          </View>
        </View>

        {/* Hero */}
        <FadeIn style={styles.hero}>
          <View style={[styles.glyphBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            {showStrokeNumbers ? (
              <KanjiGlyph strokePaths={details.strokePaths} strokeStarts={details.strokeStarts} size={156} />
            ) : (
              // Writes itself when the page opens.
              <DrawnKanji key={details.literal} strokePaths={details.strokePaths} size={156} showGrid />
            )}
            <Pressable
              onPress={() => setShowStrokeNumbers((v) => !v)}
              hitSlop={8}
              style={styles.numbersToggle}
              accessibilityRole="switch"
              accessibilityState={{ checked: showStrokeNumbers }}
              accessibilityLabel="Show stroke order numbers"
            >
              <ListOrdered color={showStrokeNumbers ? colors.indigo : colors.textSecondary} size={18} />
            </Pressable>
          </View>
          <View style={styles.heroText}>
            <HeroReadings type="on" readings={details.onyomi} />
            <HeroReadings type="kun" readings={details.kunyomi} />
            <View style={styles.heroChips}>
              {details.jlpt ? <Chip label={`JLPT N${details.jlpt}`} color={jlptColor(details.jlpt, isDark)} /> : null}
              <Chip label={leitnerName(details.leitnerBox)} color={leitnerColor(details.leitnerBox, isDark)} />
            </View>
          </View>
        </FadeIn>

        {details.isTrouble ? (
          <View style={[styles.trouble, { borderColor: colors.amber }]}>
            <View style={styles.troubleHeader}>
              <Target color={colors.amber} size={18} />
              <Text style={[styles.troubleTitle, { color: colors.text }]}>
                A tricky one · missed {details.misses} times, it will stick
              </Text>
            </View>
            <Text style={[styles.troubleBody, { color: colors.textSecondary }]}>
              Try writing a mnemonic below, watch the stroke order in Practice
              {details.lookalikes.length > 0 ? ', and compare it with the kanji it is easily confused with:' : '.'}
            </Text>
            {details.lookalikes.length > 0 ? (
              <View style={styles.troubleLookalikes}>
                {details.lookalikes.slice(0, 4).map((k) => (
                  <Pressable
                    key={k.id}
                    onPress={() =>
                      router.push({ pathname: '/kanji/compare', params: { a: details.literal, b: k.literal } })
                    }
                    accessibilityRole="button"
                    accessibilityLabel={`Compare with ${k.literal}`}
                    style={({ pressed }) => [
                      styles.troubleLookalike,
                      { borderColor: colors.border, opacity: pressed ? 0.6 : 1 },
                    ]}
                  >
                    <Text style={[styles.troubleLookalikeText, { color: colors.text }]}>
                      {details.literal} / {k.literal}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </View>
        ) : null}

        <Card title="Readings in words">
          {readingGroups.map((group) => (
            <ReadingRow
              key={`${group.type}:${group.reading ?? ''}`}
              group={group}
              literal={details.literal}
              onOpenWord={openWord}
            />
          ))}
        </Card>

        {details.wordRelations.length > 0 ? (
          <Card title="Similar & opposite words">
            <KanjiWordRelations entries={details.wordRelations} onOpenWord={openWord} />
          </Card>
        ) : null}

        <NoteCard
          key={details.id}
          subject={{ kind: 'kanji', id: details.id, literal: details.literal }}
          note={details.note}
          onSaved={(note) => setData((d) => (d?.details ? { ...d, details: { ...d.details, note } } : d))}
        />

        <Card title={`Radical ${details.radical} · ${details.radicalName} (${details.radicalNumber})`}>
          <RadicalTree
            components={details.components}
            componentKanji={details.componentKanji}
            radical={details.radical}
            radicalName={details.radicalName}
            onOpenKanji={openKanji}
          />
        </Card>

        <Card title="Details">
          <Text style={[styles.meanings, { color: colors.text }]} lineBreakStrategyIOS="push-out">
            {details.meanings.join(', ')}
          </Text>
          <View style={styles.facts}>
            <Fact label="Strokes" value={String(details.strokeCount)} />
            <Fact label="JLPT" value={details.jlpt ? `N${details.jlpt}` : '—'} />
            <Fact label="School" value={gradeLabel(details.grade) ?? '—'} />
            <Fact label="Frequency" value={details.frequency ? `#${details.frequency}` : '—'} />
          </View>
        </Card>

        {details.lookalikes.length > 0 ? (
          <Card title="Lookalikes">
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.lookalikes}>
              {details.lookalikes.map((k) => (
                <Pressable
                  key={k.id}
                  onPress={() =>
                    router.push({ pathname: '/kanji/compare', params: { a: details.literal, b: k.literal } })
                  }
                  accessibilityRole="button"
                  accessibilityLabel={`Compare with ${k.literal}, ${k.meanings[0] ?? ''}`}
                  style={({ pressed }) => [
                    styles.lookalike,
                    { borderColor: colors.border, backgroundColor: pressed ? colors.border : 'transparent' },
                  ]}
                >
                  <Text style={[styles.lookalikeLiteral, { color: colors.text }]}>{k.literal}</Text>
                  <Text style={[styles.lookalikeMeaning, { color: colors.textSecondary }]} numberOfLines={1}>
                    {k.meanings[0] ?? ''}
                  </Text>
                  <ArrowLeftRight color={colors.textSecondary} size={12} />
                </Pressable>
              ))}
            </ScrollView>
          </Card>
        ) : null}

        <Card title="My sentences">
          {current.sentences.length === 0 ? (
            <Text style={[styles.empty, { color: colors.textSecondary }]}>
              Write your own example sentences with this kanji.
            </Text>
          ) : null}
          {current.sentences.map((sentence) => {
            const segments = parseRubyText(sentence.text);
            return (
              <View key={sentence.id} style={[styles.sentence, { borderBottomColor: colors.border }]}>
                <View style={styles.sentenceBody}>
                  <RubyText segments={segments} fontSize={18} highlight={details.literal} />
                  {sentence.translation ? (
                    <Text style={[styles.translation, { color: colors.textSecondary }]} lineBreakStrategyIOS="push-out">
                      {sentence.translation}
                    </Text>
                  ) : null}
                </View>
                <View style={styles.sentenceActions}>
                  <AudioButton text={rubySpokenText(segments)} size={18} label="Read sentence aloud" box={44} />
                  <Pressable
                    onPress={() =>
                      router.push({
                        pathname: '/kanji/sentence',
                        params: { kanjiId, literal: details.literal, sentenceId: String(sentence.id) },
                      })
                    }
                    style={styles.sentenceAction}
                    accessibilityRole="button"
                    accessibilityLabel="Edit sentence"
                  >
                    <SquarePen color={colors.textSecondary} size={18} />
                  </Pressable>
                  <Pressable
                    onPress={() => confirmDeleteSentence(sentence)}
                    style={styles.sentenceAction}
                    accessibilityRole="button"
                    accessibilityLabel="Delete sentence"
                  >
                    <Trash color={colors.vermilion} size={18} />
                  </Pressable>
                </View>
              </View>
            );
          })}
          <Pressable
            onPress={() => router.push({ pathname: '/kanji/sentence', params: { kanjiId, literal: details.literal } })}
            style={styles.addSentence}
            accessibilityRole="button"
          >
            <Plus color={colors.indigo} size={18} />
            <Text style={[styles.addSentenceLabel, { color: colors.indigo }]}>Add sentence</Text>
          </Pressable>
        </Card>
      </ScrollView>

      {/* Primary action, pinned above the tab bar */}
      <View style={[styles.footer, { backgroundColor: colors.background, borderTopColor: colors.border }]}>
        <FilledButton
          label="Practice Stroke Order"
          icon={Pencil}
          onPress={() => router.push({ pathname: '/practice/[literal]', params: { literal: details.literal } })}
          style={styles.cta}
        />
        <FilledButton
          label="Sheet"
          icon={Grid3x3}
          variant="outline"
          accessibilityLabel="Practice sheet"
          onPress={() => router.push({ pathname: '/sheet/[literal]', params: { literal: details.literal } })}
        />
      </View>
    </View>
  );
}

/** A small coloured label on a soft fill of the same colour (JLPT level, writing status). */
function Chip({ label, color }: { label: string; color: string }) {
  return (
    <View style={[styles.chip, { backgroundColor: withAlpha(color, 0.16), borderColor: withAlpha(color, 0.4) }]}>
      <Text style={[styles.chipLabel, { color }]}>{label}</Text>
    </View>
  );
}

/**
 * On or kun readings beside the glyph, in their own colours (on blue, kun green) so the two are easy
 * to tell apart; kun okurigana (after the dot) is dimmed.
 */
function HeroReadings({ type, readings }: { type: 'on' | 'kun'; readings: string[] }) {
  const { colors } = useTheme();
  const accent = type === 'on' ? colors.indigo : colors.sage;
  return (
    <View style={styles.heroReadingRow}>
      <Text style={[styles.heroReadingType, { color: accent }]}>{READING_TYPE_LABELS[type]}</Text>
      <View style={styles.heroReadingList}>
        {readings.length === 0 ? <Text style={[styles.heroReading, { color: colors.textSecondary }]}>—</Text> : null}
        {readings.map((reading) => {
          const [stem, okurigana] = reading.replace(/-/g, '〜').split('.');
          return (
            <Text key={reading} style={[styles.heroReading, { color: accent }]}>
              {stem}
              {okurigana ? <Text style={{ color: colors.textSecondary }}>{okurigana}</Text> : null}
            </Text>
          );
        })}
      </View>
    </View>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.fact}>
      <Text style={[styles.factValue, { color: colors.text }]}>{value}</Text>
      <Text style={[styles.factLabel, { color: colors.textSecondary }]}>{label}</Text>
    </View>
  );
}

interface ReadingRowProps {
  group: ReadingGroup;
  literal: string;
  onOpenWord: (word: KanjiWord) => void;
}

function ReadingRow({ group, literal, onOpenWord }: ReadingRowProps) {
  const { colors } = useTheme();
  const label =
    group.type === 'special' ? 'Special readings' : (group.reading ?? '').replace(/\./g, '・').replace(/-/g, '〜');
  const accent = group.type === 'on' ? colors.indigo : group.type === 'kun' ? colors.sage : colors.textSecondary;
  return (
    <View style={styles.readingGroup}>
      <View style={styles.readingHeader}>
        <Text style={[styles.readingType, { color: accent }]}>{READING_TYPE_LABELS[group.type]}</Text>
        <Text style={[styles.readingLabel, { color: accent }]}>
          {label}
        </Text>
        {group.reading ? <AudioButton text={group.reading} size={16} /> : null}
      </View>
      {group.words.length === 0 ? (
        <Text style={[styles.noWords, { color: colors.textSecondary }]}>No common words</Text>
      ) : (
        group.words.map((word) => (
          <Pressable
            key={word.id}
            onPress={() => onOpenWord(word)}
            accessibilityRole="button"
            accessibilityLabel={`${word.word}, ${word.reading}, ${word.meaning}`}
            style={({ pressed }) => [styles.word, { opacity: pressed ? 0.5 : 1 }]}
          >
            <RubyWord
              segments={word.furigana}
              conjugation={word.conjugation}
              fontSize={20}
              highlight={literal}
              style={styles.wordRuby}
            />
            <Text style={[styles.wordMeaning, { color: colors.textSecondary }]} numberOfLines={2}>
              {word.meaning}
            </Text>
            {word.hasRelations ? (
              <Text
                style={[styles.relationsMark, { color: colors.indigo }]}
                accessibilityLabel="Has similar or opposite words"
              >
                ≈↔
              </Text>
            ) : null}
            <KnownToggle wordId={word.id} knowledge={word.knowledge} />
          </Pressable>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    padding: Spacing.md,
    gap: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  trouble: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  troubleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  troubleTitle: {
    fontFamily: Fonts.latin,
    fontSize: 16,
    fontWeight: '600',
  },
  troubleBody: {
    fontFamily: Fonts.latin,
    fontSize: 14,
    lineHeight: 20,
  },
  troubleLookalikes: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  troubleLookalike: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
  },
  troubleLookalikeText: {
    fontFamily: Fonts.kanji,
    fontSize: 20,
  },
  headerBlock: {
    gap: Spacing.sm,
  },
  sectionLabel: {
    ...SECTION_TITLE_STYLE,
  },
  listsLabel: {
    marginTop: Spacing.xs,
  },
  lists: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs + 2,
  },
  listChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  addToList: {
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  listChipLabel: {
    fontFamily: Fonts.ui,
    fontSize: 13,
  },
  hero: {
    flexDirection: 'row',
    gap: Spacing.md,
    alignItems: 'center',
  },
  glyphBox: {
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.sm,
  },
  numbersToggle: {
    position: 'absolute',
    right: 6,
    bottom: 6,
  },
  heroText: {
    flex: 1,
    gap: Spacing.md,
  },
  heroChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
  chip: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: Radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chipLabel: {
    fontFamily: Fonts.latin,
    fontSize: 12,
    fontWeight: '700',
  },
  heroReadingRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  heroReadingType: {
    fontFamily: Fonts.kanji,
    fontSize: 13,
    paddingTop: 4,
  },
  heroReadingList: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: Spacing.md,
    rowGap: 2,
  },
  heroReading: {
    fontFamily: Fonts.ui,
    fontSize: 17,
    lineHeight: 26,
  },
  meanings: {
    fontFamily: Fonts.latin,
    fontSize: 18,
    fontWeight: '500',
  },
  facts: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: Spacing.xs,
  },
  fact: {
    alignItems: 'center',
    gap: 2,
  },
  factValue: {
    fontFamily: Fonts.latin,
    fontSize: 20,
    fontWeight: '300',
  },
  factLabel: {
    fontFamily: Fonts.latin,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  readingGroup: {
    gap: Spacing.xs,
    paddingVertical: Spacing.xs,
  },
  readingHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  readingType: {
    fontFamily: Fonts.kanji,
    fontSize: 13,
    minWidth: 16,
  },
  readingLabel: {
    fontFamily: Fonts.uiBold,
    fontSize: 17,
  },
  noWords: {
    fontFamily: Fonts.latin,
    fontSize: 13,
    marginLeft: 24,
  },
  word: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.md,
    marginLeft: 24,
  },
  wordRuby: {
    minWidth: 72,
  },
  wordMeaning: {
    flex: 1,
    fontFamily: Fonts.latin,
    fontSize: 14,
    paddingBottom: 4,
  },
  knownKanji: {
    fontFamily: Fonts.latin,
    fontSize: 13,
    fontWeight: '600',
  },
  knownButton: {
    alignSelf: 'flex-start',
  },
  relationsMark: {
    fontFamily: Fonts.latin,
    fontSize: 13,
    fontWeight: '600',
    paddingBottom: 4,
  },
  lookalikes: {
    gap: Spacing.sm,
  },
  lookalike: {
    width: 76,
    alignItems: 'center',
    gap: 2,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
  },
  lookalikeLiteral: {
    fontFamily: Fonts.kanji,
    fontSize: 32,
  },
  lookalikeMeaning: {
    fontFamily: Fonts.latin,
    fontSize: 11,
    paddingHorizontal: 4,
  },
  empty: {
    fontFamily: Fonts.latin,
    fontSize: 14,
  },
  sentence: {
    gap: Spacing.xs,
    paddingVertical: Spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  sentenceBody: {
    gap: 2,
  },
  // Listen, edit and delete sit in a row under the sentence, each a 44-point square that touches its neighbour
  // but never overlaps it (Delete is destructive).
  sentenceActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sentenceAction: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  translation: {
    fontFamily: Fonts.latin,
    fontSize: 14,
  },
  addSentence: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    paddingTop: Spacing.sm,
  },
  addSentenceLabel: {
    fontFamily: Fonts.latin,
    fontSize: 16,
    fontWeight: '500',
  },
  footer: {
    flexDirection: 'row',
    gap: Spacing.sm,
    padding: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  cta: {
    flex: 1,
  },
});
