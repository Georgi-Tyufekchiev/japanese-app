import { useRouter } from 'expo-router';
import { BookMarked } from 'lucide-react-native';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { ListRow } from '@/components/ListRow';
import { Section } from '@/components/Section';
import { SectionTitle } from '@/components/SectionTitle';
import { WordListRow } from '@/components/WordListRow';
import { encodeSiblings } from '@/components/WordSwiper';
import { Fonts, PRESSED_OPACITY, Spacing, TextStyles } from '@/constants/theme';
import { useStackRoutes } from '@/hooks/useStackRoutes';
import { useTheme } from '@/hooks/useTheme';
import type { LessonPage } from '@/services/db';
import { hasNativeInput } from '@/services/nativeInput';
import type { Word } from '@/types/kanji';
import { formsCode } from '@/utils/conjugation';
import { COURSE_PRESETS } from '@/utils/coursePresets';
import { lessonGroupCount, lessonListName, lessonWordGroups } from '@/utils/lessonPage';
import { parseRubyText, rubyPlainText } from '@/utils/ruby';

const PRESET = COURSE_PRESETS[0];

/**
 * A lesson's words: how many are known and their review, then every word by kind (`lessonWordGroups`), a notes word
 * with its example line under it; last what the dictionary lacks, the word table from a photo and the list it is in.
 */
export function WordsPart({ view }: { view: LessonPage }) {
  const router = useRouter();
  const routes = useStackRoutes();
  const { colors } = useTheme();
  const wordIds = useMemo(() => view.words.map((w) => w.word.id), [view]);
  // The word rows say Known from the word's own `knowledge`.
  const groups = useMemo(
    () =>
      lessonWordGroups(view.words).map((group) => ({
        ...group,
        rows: group.words.map((w) => ({
          word: { ...w.word, knowledge: w.knowledge } as Word,
          example: w.example === null ? null : rubyPlainText(parseRubyText(w.example)),
        })),
      })),
    [view],
  );

  const openWord = (word: Word) =>
    router.push(routes.word(word.id, encodeSiblings(wordIds)));
  const openSentence = (text: string) => router.push(routes.breakdown(text));
  const review = (mode: 'meaning' | 'produce' | 'forms') =>
    router.push({ pathname: '/drills/words', params: { lesson: String(view.lesson), mode } });
  const addTable = () =>
    router.push(
      routes.photoWords({ lesson: String(view.lesson), listName: view.linkedListName ?? lessonListName(PRESET, view.lesson) }),
    );

  const hasForms = view.words.some((w) => formsCode(w.word) !== null);

  return (
    <View style={styles.part}>
      {view.words.length > 0 ? (
        <View style={styles.stack}>
          <SectionTitle style={styles.tabular}>
            {`${view.counts.wordsKnown} of ${view.counts.wordsTotal} ${view.startersOnly ? 'starter words ' : ''}known`}
          </SectionTitle>
          {view.startersOnly ? (
            <Text style={[styles.note, { color: colors.textSecondary }]}>
              {hasNativeInput ? 'Not the whole lesson yet. Add its word table to complete it.' : 'Not the whole lesson yet.'}
            </Text>
          ) : null}
          <FilledButton label="Review words" onPress={() => review('meaning')} />
          {hasForms ? (
            <View style={styles.seconds}>
              <FilledButton label="English to Japanese" variant="outline" size="small" onPress={() => review('produce')} style={styles.second} />
              <FilledButton label="Forms" variant="outline" size="small" onPress={() => review('forms')} style={styles.second} />
            </View>
          ) : null}
          {view.wordsToAdd > 0 ? (
            // The one way a lesson's words enter study (docs/lesson-and-speaking.md 2.3), opened at this lesson.
            <ListRow
              icon={BookMarked}
              title="Add to My words"
              detail={`${view.wordsToAdd} ${view.wordsToAdd === 1 ? 'word' : 'words'}`}
              onPress={() => router.push(routes.lists({ addLesson: String(view.lesson) }))}
              last
            />
          ) : null}
        </View>
      ) : (
        <Text style={[styles.note, { color: colors.textSecondary }]}>
          {view.linkedListName && !view.list ? `The list “${view.linkedListName}” is not in your lists any more.` : 'No words for this lesson yet.'}
        </Text>
      )}
      {groups.map((group) => (
        <Section
          key={group.key}
          title={group.title}
          action={
            <Text style={[styles.count, { color: colors.textSecondary }]}>{lessonGroupCount(group.words.length, group.toLearn)}</Text>
          }
        >
          <View>
            {group.rows.map(({ word, example }) => (
              <WordListRow
                key={word.id}
                word={word}
                onPress={openWord}
                flat
                footer={
                  example ? (
                    // The notes' example for the word: quiet, a tap breaks it down like a notes line (as written: its spaces help the breakdown).
                    <Pressable
                      onPress={() => openSentence(example)}
                      accessibilityRole="button"
                      accessibilityLabel={`Example from your notes: ${example}`}
                      accessibilityHint="Opens its breakdown"
                      style={({ pressed }) => [styles.example, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
                    >
                      <Text style={[styles.exampleText, { color: colors.textSecondary }]}>{example}</Text>
                    </Pressable>
                  ) : undefined
                }
              />
            ))}
          </View>
        </Section>
      ))}
      {view.missing.length > 0 || hasNativeInput || view.list ? (
        <View style={styles.stack}>
          {view.missing.length > 0 ? (
            <Text style={[styles.note, { color: colors.textSecondary }]}>Not in the dictionary: {view.missing.join(', ')}</Text>
          ) : null}
          {hasNativeInput ? (
            <FilledButton label={view.list ? 'Add words from a photo' : 'Add the lesson’s word table'} variant="outline" onPress={addTable} />
          ) : null}
          {view.list ? (
            <Text style={[styles.note, { color: colors.textSecondary }]}>
              Also from your list “{view.list.name}” ({view.list.wordCount}).
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  part: {
    gap: Spacing.lg,
  },
  stack: {
    gap: Spacing.sm,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  seconds: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  second: {
    flexGrow: 1,
    flexBasis: '45%',
  },
  note: {
    ...TextStyles.rowDetail,
  },
  count: {
    ...TextStyles.meta,
    fontVariant: ['tabular-nums'],
  },
  example: {
    minHeight: 44,
    justifyContent: 'center',
    paddingBottom: Spacing.sm,
  },
  exampleText: {
    ...TextStyles.rowDetail,
    fontFamily: Fonts.ui,
  },
});
