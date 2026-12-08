import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import {
  ArrowLeftRight,
  Check,
  Ellipsis,
  Grid3x3,
  ListOrdered,
  Pencil,
  Plus,
  SquarePen,
  Trash,
  Target,
} from 'lucide-react-native';
import { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { DrawnKanji } from '@/components/DrawnKanji';
import { FilledButton } from '@/components/FilledButton';
import { KanjiGlyph } from '@/components/KanjiGlyph';
import { KnownToggle } from '@/components/KnownToggle';
import { LeitnerSelector } from '@/components/LeitnerSelector';
import { FadeIn, useReducedMotion } from '@/components/Motion';
import { NoteCard } from '@/components/NoteCard';
import { RadicalTree } from '@/components/RadicalTree';
import { RubyText } from '@/components/RubyText';
import { RubyWord } from '@/components/RubyWord';
import { Section } from '@/components/Section';
import { KanjiWordRelations } from '@/components/WordRelations';
import {
  Fonts,
  IconSize,
  jlptColor,
  jlptTextColor,
  leitnerColor,
  leitnerTextColor,
  MaxScale,
  PRESSED_OPACITY,
  Radius,
  Spacing,
  Type,
  withAlpha,
} from '@/constants/theme';
import { useStackRoutes } from '@/hooks/useStackRoutes';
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
import { groupWordsByReading, readingLabel, splitReadingGroups, type ReadingGroup } from '@/utils/readingGroups';
import { parseRubyText, rubySpokenText } from '@/utils/ruby';

const WORDS_PER_READING = 3;
/** Above this Dynamic Type scale the hero's text goes under the kanji instead of beside it (the column is too narrow). */
const STACK_HERO_FONT_SCALE = 1.35;

interface ScreenData {
  literal: string;
  details: KanjiDetails | null;
  lists: CustomList[];
  sentences: CustomSentence[];
}

export default function KanjiDetailScreen() {
  const { literal } = useLocalSearchParams<{ literal: string }>();
  const router = useRouter();
  const routes = useStackRoutes();
  const { colors, isDark } = useTheme();
  const { fontScale } = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  const notifyProgressChanged = useBrowserStore((state) => state.notifyProgressChanged);
  const [data, setData] = useState<ScreenData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showStrokeNumbers, setShowStrokeNumbers] = useState(false);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const progressY = useRef(0);
  // Where "Readings in words" starts and where each of its groups sits in it, for the hero's readings to jump to.
  const readingsY = useRef(0);
  const groupY = useRef(new Map<string, number>());
  // The header shows the kanji only once the big glyph has scrolled away (it would say the same thing twice).
  const glyphBottom = useRef(0);
  const [titleShown, setTitleShown] = useState(false);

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
    (target: string) => router.push(routes.kanji.page(target)),
    [router, routes],
  );
  const openWord = useCallback(
    (word: { id: number }) => router.push(routes.kanji.word(word.id)),
    [router, routes],
  );
  const scrollToProgress = useCallback(() => {
    scrollRef.current?.scrollTo({ y: Math.max(0, progressY.current - Spacing.md), animated: !reducedMotion });
  }, [reducedMotion]);
  const scrollToReading = useCallback(
    (key: string) => {
      const y = groupY.current.get(key);
      if (y === undefined) return;
      scrollRef.current?.scrollTo({ y: Math.max(0, readingsY.current + y - Spacing.md), animated: !reducedMotion });
    },
    [reducedMotion],
  );

  if (!current || !details) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        {error || (current && !details) ? (
          <Text style={{ color: colors.vermilionText, fontFamily: Fonts.latin, fontSize: Type.md }}>
            {error ?? `${literal} is not in the dictionary.`}
          </Text>
        ) : (
          <ActivityIndicator color={colors.indigo} />
        )}
      </View>
    );
  }

  const allReadingGroups = groupWordsByReading(details.onyomi, details.kunyomi, details.words, WORDS_PER_READING);
  const { rows: readingGroups, alsoRead } = splitReadingGroups(allReadingGroups);
  const kanjiId = String(details.id);
  const stackHero = fontScale > STACK_HERO_FONT_SCALE;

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
      <Stack.Screen
        options={{
          // `title` stays the kanji, so a page opened from here still says ‹ 国.
          title: details.literal,
          headerTitle: ({ children }) =>
            titleShown ? (
              <Text style={[styles.headerTitle, { color: colors.text }]} maxFontSizeMultiplier={MaxScale.label}>
                {children}
              </Text>
            ) : null,
          headerRight: () => (
            <Pressable
              onPress={scrollToProgress}
              style={({ pressed }) => [styles.headerButton, { opacity: pressed ? 0.5 : 1 }]}
              accessibilityRole="button"
              accessibilityLabel="Your progress"
              accessibilityHint="Scrolls to the end"
            >
              <Ellipsis color={colors.indigo} size={IconSize.lg} />
            </Pressable>
          ),
        }}
      />
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={16}
        onScroll={(event) => {
          const shown = event.nativeEvent.contentOffset.y > glyphBottom.current;
          setTitleShown((was) => (was === shown ? was : shown));
        }}
      >
        {/* Hero: the kanji, what it means, how it is read */}
        <FadeIn style={[styles.hero, stackHero && styles.heroStacked]}>
          <View
            style={[styles.glyphBox, { backgroundColor: colors.surface, borderColor: colors.border }]}
            onLayout={(event) => {
              const { y, height } = event.nativeEvent.layout;
              glyphBottom.current = Spacing.md + y + height;
            }}
          >
            {showStrokeNumbers ? (
              <KanjiGlyph strokePaths={details.strokePaths} strokeStarts={details.strokeStarts} size={156} />
            ) : (
              // Writes itself when the page opens.
              <DrawnKanji key={details.literal} strokePaths={details.strokePaths} size={156} showGrid />
            )}
            <Pressable
              onPress={() => setShowStrokeNumbers((v) => !v)}
              hitSlop={12}
              style={styles.numbersToggle}
              accessibilityRole="switch"
              accessibilityState={{ checked: showStrokeNumbers }}
              accessibilityLabel="Show stroke order numbers"
            >
              <ListOrdered color={showStrokeNumbers ? colors.indigo : colors.textSecondary} size={IconSize.md} />
            </Pressable>
          </View>
          <View style={[styles.heroText, stackHero && styles.heroTextStacked]}>
            <Text style={[styles.meanings, { color: colors.text }]} lineBreakStrategyIOS="push-out">
              {details.meanings.join(', ')}
            </Text>
            <View>
              <HeroReadings type="on" groups={allReadingGroups} onJump={scrollToReading} />
              <HeroReadings type="kun" groups={allReadingGroups} onJump={scrollToReading} />
            </View>
            <View style={styles.heroChips}>
              {details.jlpt ? (
                <Chip
                  label={`JLPT N${details.jlpt}`}
                  color={jlptColor(details.jlpt, isDark)}
                  textColor={jlptTextColor(details.jlpt, isDark)}
                />
              ) : null}
              <Chip
                label={leitnerName(details.leitnerBox)}
                color={leitnerColor(details.leitnerBox, isDark)}
                textColor={leitnerTextColor(details.leitnerBox, isDark)}
              />
            </View>
          </View>
        </FadeIn>

        {details.isTrouble ? (
          <View style={[styles.trouble, { borderColor: colors.amber }]}>
            <View style={styles.troubleHeader}>
              <Target color={colors.amber} size={IconSize.sm} />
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
                      router.push(routes.kanji.compare(details.literal, k.literal))
                    }
                    accessibilityRole="button"
                    accessibilityLabel={`Compare with ${k.literal}`}
                    style={({ pressed }) => [
                      styles.troubleLookalike,
                      { borderColor: colors.border, opacity: pressed ? PRESSED_OPACITY : 1 },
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

        <View
          onLayout={(event) => {
            readingsY.current = event.nativeEvent.layout.y;
          }}
        >
          <Section title="Readings in words">
            {readingGroups.map((group) => (
              <View
                key={groupKey(group)}
                onLayout={(event) => {
                  groupY.current.set(groupKey(group), event.nativeEvent.layout.y);
                }}
              >
                <ReadingRow group={group} literal={details.literal} onOpenWord={openWord} />
              </View>
            ))}
            <AlsoRead groups={alsoRead} />
          </Section>
        </View>

        {details.lookalikes.length > 0 ? (
          <Section title="Lookalikes">
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.lookalikes}>
              {details.lookalikes.map((k) => (
                <Pressable
                  key={k.id}
                  onPress={() => router.push(routes.kanji.compare(details.literal, k.literal))}
                  accessibilityRole="button"
                  accessibilityLabel={`Compare with ${k.literal}, ${k.meanings[0] ?? ''}`}
                  style={({ pressed }) => [
                    styles.lookalike,
                    { borderColor: colors.border, backgroundColor: pressed ? colors.border : 'transparent' },
                  ]}
                >
                  <Text
                    style={[styles.lookalikeLiteral, { color: colors.text }]}
                    maxFontSizeMultiplier={MaxScale.display}
                  >
                    {k.literal}
                  </Text>
                  <Text
                    style={[styles.lookalikeMeaning, { color: colors.textSecondary }]}
                    numberOfLines={1}
                    maxFontSizeMultiplier={MaxScale.label}
                  >
                    {k.meanings[0] ?? ''}
                  </Text>
                  <ArrowLeftRight color={colors.textSecondary} size={IconSize.sm} />
                </Pressable>
              ))}
            </ScrollView>
          </Section>
        ) : null}

        {details.wordRelations.length > 0 ? (
          <Section title="Similar & opposite words">
            <KanjiWordRelations entries={details.wordRelations} onOpenWord={openWord} />
          </Section>
        ) : null}

        <Section title={`Radical ${details.radical} · ${details.radicalName} (${details.radicalNumber})`}>
          <RadicalTree
            components={details.components}
            componentKanji={details.componentKanji}
            radical={details.radical}
            radicalName={details.radicalName}
            onOpenKanji={openKanji}
          />
        </Section>

        <NoteCard
          key={details.id}
          subject={{ kind: 'kanji', id: details.id, literal: details.literal }}
          note={details.note}
          onSaved={(note) => setData((d) => (d?.details ? { ...d, details: { ...d.details, note } } : d))}
        />

        <Section title="My sentences">
          {current.sentences.length === 0 ? (
            <Text style={[styles.empty, { color: colors.textSecondary }]}>No sentences yet</Text>
          ) : null}
          {current.sentences.map((sentence) => {
            const segments = parseRubyText(sentence.text);
            return (
              <View key={sentence.id} style={[styles.sentence, { borderBottomColor: colors.border }]}>
                <View style={styles.sentenceBody}>
                  <RubyText segments={segments} fontSize={Type.lg} highlight={details.literal} />
                  {sentence.translation ? (
                    <Text style={[styles.translation, { color: colors.textSecondary }]} lineBreakStrategyIOS="push-out">
                      {sentence.translation}
                    </Text>
                  ) : null}
                </View>
                <View style={styles.sentenceActions}>
                  <AudioButton text={rubySpokenText(segments)} size={IconSize.md} label="Read sentence aloud" box={44} />
                  <Pressable
                    onPress={() =>
                      router.push(
                        routes.kanji.sentence({ kanjiId, literal: details.literal, sentenceId: String(sentence.id) }),
                      )
                    }
                    style={styles.sentenceAction}
                    accessibilityRole="button"
                    accessibilityLabel="Edit sentence"
                  >
                    <SquarePen color={colors.textSecondary} size={IconSize.md} />
                  </Pressable>
                  <Pressable
                    onPress={() => confirmDeleteSentence(sentence)}
                    style={styles.sentenceAction}
                    accessibilityRole="button"
                    accessibilityLabel="Delete sentence"
                  >
                    <Trash color={colors.textSecondary} size={IconSize.md} />
                  </Pressable>
                </View>
              </View>
            );
          })}
          <Pressable
            onPress={() => router.push(routes.kanji.sentence({ kanjiId, literal: details.literal }))}
            style={({ pressed }) => [styles.addSentence, { opacity: pressed ? 0.5 : 1 }]}
            accessibilityRole="button"
          >
            <Plus color={colors.indigo} size={IconSize.md} />
            <Text style={[styles.addSentenceLabel, { color: colors.indigoText }]}>Add sentence</Text>
          </Pressable>
        </Section>

        <Section title="Details">
          <View style={styles.facts}>
            <Fact label="Strokes" value={String(details.strokeCount)} />
            <Fact label="JLPT" value={details.jlpt ? `N${details.jlpt}` : '—'} />
            <Fact label="School" value={gradeLabel(details.grade) ?? '—'} />
            <Fact label="Frequency" value={details.frequency ? `#${details.frequency}` : '—'} />
          </View>
        </Section>

        {/* Your progress: what the learner sets (the header's ⋯ scrolls here) */}
        <View
          onLayout={(event) => {
            progressY.current = event.nativeEvent.layout.y;
          }}
        >
          <Section title="Your progress">
            <Text style={[styles.subLabel, { color: colors.textSecondary }]}>Writing</Text>
            <LeitnerSelector value={details.leitnerBox} onChange={(status) => void changeLeitner(status)} />
            {details.leitnerBox === 5 ? (
              <View style={styles.knownRow}>
                <Check color={colors.sageText} size={IconSize.sm} />
                <Text style={[styles.knownKanji, { color: colors.sageText }]}>You know this kanji</Text>
              </View>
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
            <Text style={[styles.subLabel, styles.listsLabel, { color: colors.textSecondary }]}>Lists</Text>
            <View style={styles.lists}>
              {current.lists.map((list) => (
                <Pressable
                  key={list.id}
                  onPress={() => router.push(routes.kanji.list(list.id), routes.kanji.inWords ? undefined : { withAnchor: true })}
                  style={[styles.listChip, { backgroundColor: colors.surface, borderColor: colors.border }]}
                  accessibilityRole="button"
                  accessibilityLabel={`Open list ${list.name}`}
                >
                  <Text style={[styles.listChipLabel, { color: colors.text }]}>{list.name}</Text>
                </Pressable>
              ))}
              <Pressable
                onPress={() => router.push(routes.kanji.addToList(kanjiId, details.literal))}
                style={[styles.listChip, styles.addToList, { borderColor: colors.indigo }]}
                accessibilityRole="button"
              >
                <Plus color={colors.indigo} size={IconSize.sm} />
                <Text style={[styles.listChipLabel, { color: colors.indigoText }]}>Add to list</Text>
              </Pressable>
            </View>
          </Section>
        </View>
      </ScrollView>

      {/* Primary action, pinned above the tab bar */}
      <View style={[styles.footer, { backgroundColor: colors.background, borderTopColor: colors.border }]}>
        <FilledButton
          label="Practise stroke order"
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

/**
 * A small coloured label on a soft fill of the same colour (JLPT level, writing status): the plain colour tints the
 * fill and border, its text shade writes the label.
 */
function Chip({ label, color, textColor }: { label: string; color: string; textColor: string }) {
  return (
    <View style={[styles.chip, { backgroundColor: withAlpha(color, 0.16), borderColor: withAlpha(color, 0.4) }]}>
      <Text style={[styles.chipLabel, { color: textColor }]}>{label}</Text>
    </View>
  );
}

/** A reading group's key: its row in "Readings in words" and the hero's link to it. */
function groupKey(group: ReadingGroup): string {
  return `${group.type}:${group.reading ?? ''}`;
}

/**
 * On or kun readings beside the glyph, for a glance: the same readings as "Readings in words" (one per reading, in its
 * notation there), in their own colours (on blue, kun green); kun okurigana (after the dot) is dimmed. A reading with
 * example words jumps to them; one with none (the "Also read" line) is quiet and not a link.
 */
function HeroReadings({
  type,
  groups,
  onJump,
}: {
  type: 'on' | 'kun';
  groups: ReadingGroup[];
  onJump: (key: string) => void;
}) {
  const { colors } = useTheme();
  const accent = type === 'on' ? colors.indigoText : colors.sageText;
  const readings = groups.filter((group) => group.type === type && group.reading);
  return (
    <View style={styles.heroReadingRow}>
      <View style={styles.heroReadingSlot}>
        <Text style={[styles.heroReadingType, { color: accent }]}>{READING_TYPE_LABELS[type]}</Text>
      </View>
      <View style={styles.heroReadingList}>
        {readings.length === 0 ? (
          <View style={styles.heroReadingSlot}>
            <Text style={[styles.heroReading, { color: colors.textSecondary }]}>—</Text>
          </View>
        ) : null}
        {readings.map((group) => {
          const reading = group.reading ?? '';
          const [stem, okurigana] = reading.replace(/-/g, '〜').split('.');
          const linked = group.words.length > 0;
          const text = (
            <Text style={[styles.heroReading, { color: linked ? accent : colors.textSecondary }]}>
              {stem}
              {okurigana ? <Text style={{ color: colors.textSecondary }}>{okurigana}</Text> : null}
            </Text>
          );
          return linked ? (
            <Pressable
              key={groupKey(group)}
              onPress={() => onJump(groupKey(group))}
              accessibilityRole="button"
              accessibilityLabel={`${readingLabel(reading)}, show its words`}
              style={({ pressed }) => [styles.heroReadingSlot, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
            >
              {text}
            </Pressable>
          ) : (
            <View key={groupKey(group)} style={styles.heroReadingSlot}>
              {text}
            </View>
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
  const label = group.type === 'special' ? 'Special readings' : readingLabel(group.reading ?? '');
  const accent =
    group.type === 'on' ? colors.indigoText : group.type === 'kun' ? colors.sageText : colors.textSecondary;
  return (
    <View style={styles.readingGroup}>
      <View style={styles.readingHeader}>
        <Text style={[styles.readingType, { color: accent }]}>{READING_TYPE_LABELS[group.type]}</Text>
        <Text style={[styles.readingLabel, { color: accent }]}>{label}</Text>
        {group.reading ? <AudioButton text={group.reading} size={IconSize.sm} /> : null}
      </View>
      {group.words.map((word) => (
          <View key={word.id} style={styles.word}>
          <Pressable
            onPress={() => onOpenWord(word)}
            accessibilityRole="button"
            accessibilityLabel={`${word.word}, ${word.reading}, ${word.meaning}`}
            style={({ pressed }) => [styles.wordMain, { opacity: pressed ? 0.5 : 1 }]}
          >
            <RubyWord
              segments={word.furigana}
              conjugation={word.conjugation}
              fontSize={Type.lg}
              highlight={literal}
              highlightColor={group.type === 'special' ? undefined : accent}
              style={styles.wordRuby}
            />
            <Text style={[styles.wordMeaning, { color: colors.textSecondary }]} numberOfLines={2}>
              {word.meaning}
            </Text>
            {word.hasRelations ? (
              <Text
                style={[styles.relationsMark, { color: colors.indigoText }]}
                accessibilityLabel="Has similar or opposite words"
              >
                ≈↔
              </Text>
            ) : null}
          </Pressable>
          <View style={styles.wordActions}>
            <AudioButton text={word.reading} size={IconSize.md} label={`Play ${word.word}`} box={44} />
            <KnownToggle wordId={word.id} knowledge={word.knowledge} />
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
        <Text key={`${group.type}:${group.reading}`} style={{ color: group.type === 'on' ? colors.indigoText : colors.sageText }}>
          {index > 0 ? '  ' : ''}
          {readingLabel(group.reading ?? '')}
        </Text>
      ))}
    </Text>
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
    gap: Spacing.xl,
    paddingBottom: Spacing.xl,
  },
  headerTitle: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.button,
  },
  headerButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hero: {
    flexDirection: 'row',
    gap: Spacing.md,
    alignItems: 'center',
  },
  // Large text: the text column beside a 172-point glyph would be a word wide, so it goes underneath.
  heroStacked: {
    flexDirection: 'column',
    alignItems: 'flex-start',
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
    gap: Spacing.sm + 4,
  },
  heroTextStacked: {
    flex: 0,
    alignSelf: 'stretch',
  },
  meanings: {
    fontFamily: Fonts.latin,
    fontSize: Type.lg,
    lineHeight: 24,
    fontWeight: '600',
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
    fontSize: Type.xs,
    fontWeight: '700',
  },
  heroReadingRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  // Each reading is a 44 pt row, so the links are full-size targets that never overlap.
  heroReadingSlot: {
    minHeight: 44,
    justifyContent: 'center',
  },
  heroReadingType: {
    fontFamily: Fonts.kanji,
    fontSize: Type.sm,
  },
  heroReadingList: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: Spacing.md,
  },
  heroReading: {
    fontFamily: Fonts.ui,
    fontSize: Type.lg,
    lineHeight: 26,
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
    flex: 1,
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
  },
  troubleBody: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    lineHeight: 21,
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
    fontSize: Type.xl,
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
    fontSize: Type.sm,
    minWidth: 16,
  },
  readingLabel: {
    flexShrink: 1,
    fontFamily: Fonts.uiBold,
    fontSize: Type.lg,
  },
  alsoRead: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: Type.sm * 1.6,
  },
  // Wraps at large text: a long word on its own line, its meaning under it, rather than a meaning a word wide.
  word: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    columnGap: Spacing.md,
    marginLeft: Spacing.lg,
  },
  // Audio (a 44-point square) and the known check side by side, centred on the row.
  wordActions: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    columnGap: Spacing.xs,
  },
  wordMain: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    columnGap: Spacing.md,
    rowGap: Spacing.xs,
  },
  wordRuby: {
    minWidth: 72,
  },
  wordMeaning: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 100,
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    paddingBottom: Spacing.xs,
  },
  relationsMark: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    fontWeight: '600',
    paddingBottom: Spacing.xs,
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
    fontSize: 32, // kanji size
  },
  lookalikeMeaning: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    paddingHorizontal: Spacing.xs,
  },
  empty: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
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
    fontSize: Type.md,
  },
  addSentence: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Spacing.xs,
    minHeight: 44,
  },
  addSentenceLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '500',
  },
  facts: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    columnGap: Spacing.lg,
    rowGap: Spacing.sm,
  },
  fact: {
    alignItems: 'center',
    gap: 2,
  },
  factValue: {
    fontFamily: Fonts.latin,
    fontSize: Type.xl,
    fontWeight: '300',
  },
  factLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    fontWeight: '600',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  subLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    fontWeight: '600',
  },
  listsLabel: {
    marginTop: Spacing.sm,
  },
  knownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  knownKanji: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    fontWeight: '600',
  },
  knownButton: {
    alignSelf: 'flex-start',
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
    paddingVertical: Spacing.xs,
    borderRadius: Radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  addToList: {
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  listChipLabel: {
    fontFamily: Fonts.ui,
    fontSize: Type.sm,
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
