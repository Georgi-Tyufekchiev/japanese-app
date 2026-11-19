import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ChevronDown, ChevronRight, ChevronUp, Circle, CircleCheck } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { OptionSheet } from '@/components/OptionSheet';
import { PhotoTextButton } from '@/components/PhotoTextButton';
import { Section } from '@/components/Section';
import { SettingRow } from '@/components/SettingRow';
import { SheetTitle } from '@/components/SheetTitle';
import { WordHeadword } from '@/components/WordHeadword';
import { Fonts, IconSize, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import {
  addPhotoWords,
  findPhotoWords,
  getCustomLists,
  getGrammarSettings,
  photoWordsAlreadyIn,
  type PhotoDestination,
  type PhotoWord,
  type PhotoWords,
  updateGrammarSettings,
} from '@/services/db';
import type { CustomList } from '@/types/kanji';
import { displayForm, usuallyKana } from '@/utils/grammarNotes';

/** The destination picker's value: My words, a list by id, or a new list named on the spot. */
type Choice = 'mine' | 'new' | `list:${number}`;

const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/**
 * Words from a photo: a screenshot of a lesson's word table is read on the device, its words are matched to the
 * dictionary, and the ones ticked go into My words or a list, each with its example line from the photo kept as a
 * saved line. Opened from Lists, a list's page (that list chosen) and My words (My words chosen); only in the
 * installed app, where the text can be read.
 */
export default function PhotoWordsSheet() {
  // From a lesson page (`lesson`, `listName`): the lesson's list is the default destination (a new one when it
  // doesn't exist yet), and the list the words go to is remembered for the lesson afterwards.
  const params = useLocalSearchParams<{ listId?: string; mine?: string; lesson?: string; listName?: string }>();
  const lesson = Number(params.lesson) || null;
  const router = useRouter();
  const { colors } = useTheme();
  const [found, setFound] = useState<PhotoWords | null>(null);
  const [busy, setBusy] = useState(false);
  const [lists, setLists] = useState<CustomList[]>([]);
  const [choice, setChoice] = useState<Choice>(
    params.listId ? `list:${Number(params.listId)}` : lesson && params.listName ? 'new' : 'mine',
  );
  const [newName, setNewName] = useState(lesson ? (params.listName ?? '') : '');
  const [picking, setPicking] = useState(false);
  const [examples, setExamples] = useState(true);
  // With table words on the photo, the other words of its example sentences stay folded away until asked for.
  const [showLineWords, setShowLineWords] = useState(false);
  // What is already in the destination, for the words found.
  const [already, setAlready] = useState<Set<number>>(new Set());
  // The learner's own ticks; a word without one takes its default (see `defaultTicked`).
  const [ticks, setTicks] = useState<Map<number, boolean>>(new Map());

  useEffect(() => {
    let active = true;
    getCustomLists()
      .then((rows) => {
        if (!active) return;
        setLists(rows);
        // The lesson's list exists already: it is the destination (lists are matched by name, ignoring case).
        const wanted = lesson ? params.listName?.trim().toLowerCase() : undefined;
        const lessonList = wanted ? rows.find((l) => l.name.trim().toLowerCase() === wanted) : undefined;
        // The list it was opened from is gone: My words instead.
        setChoice((current) =>
          lessonList
            ? `list:${lessonList.id}`
            : current.startsWith('list:') && !rows.some((l) => `list:${l.id}` === current)
              ? 'mine'
              : current,
        );
      })
      .catch((e: unknown) => Alert.alert('Could not load lists', e instanceof Error ? e.message : String(e)));
    return () => {
      active = false;
    };
  }, [lesson, params.listName]);

  const destination = useMemo<PhotoDestination>(
    () =>
      choice === 'mine'
        ? { kind: 'mine' }
        : choice === 'new'
          ? { kind: 'newList', name: newName.trim() }
          : { kind: 'list', listId: Number(choice.slice('list:'.length)) },
    [choice, newName],
  );
  const listName = choice.startsWith('list:') ? lists.find((l) => `list:${l.id}` === choice)?.name : undefined;
  const destinationName =
    choice === 'mine' ? 'My words' : choice === 'new' ? (newName.trim() ? `“${newName.trim()}”` : 'a new list') : `“${listName ?? ''}”`;

  // Which words are already there, again whenever the destination changes (a new list holds none).
  const destinationKey = choice === 'new' ? 'new' : choice;
  useEffect(() => {
    if (!found) return;
    let active = true;
    const target: PhotoDestination = destinationKey === 'new' ? { kind: 'newList', name: '' } : destination;
    photoWordsAlreadyIn(target, found.words.map((w) => w.word.id))
      .then((ids) => {
        if (active) setAlready(ids);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new list's name changes nothing here
  }, [found, destinationKey]);

  const hasCells = found?.words.some((w) => w.from === 'cell') ?? false;
  // The table's words are ticked; the other words of its example sentences only when the photo has no word cells.
  const defaultTicked = (w: PhotoWord) => !already.has(w.word.id) && (w.from === 'cell' || !hasCells);
  const isTicked = (w: PhotoWord) => ticks.get(w.word.id) ?? defaultTicked(w);
  const toggle = (w: PhotoWord) => {
    void Haptics.selectionAsync();
    setTicks((current) => new Map(current).set(w.word.id, !isTicked(w)));
  };

  const read = async (lines: string[]) => {
    setBusy(true);
    try {
      const result = await findPhotoWords(lines);
      setTicks(new Map());
      setAlready(new Set());
      setShowLineWords(false);
      setFound(result);
    } catch (e) {
      Alert.alert('Could not match the words', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const chosen = found?.words.filter(isTicked) ?? [];
  const withExample = found?.words.some((w) => w.example) ?? false;
  const ready = chosen.length > 0 && (choice !== 'new' || newName.trim().length > 0);

  const add = async () => {
    if (!ready) return;
    setBusy(true);
    try {
      const result = await addPhotoWords(
        destination,
        chosen.map((w) => ({ wordId: w.word.id, example: examples ? w.example : null })),
      );
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      // The lesson page keeps the list the table went into (its name, because a sync matches lists by name).
      const lessonListName = choice === 'new' ? newName.trim() : choice === 'mine' ? '' : (listName ?? '');
      if (lesson && lessonListName && (choice !== 'new' || result.added > 0)) {
        try {
          const settings = await getGrammarSettings();
          await updateGrammarSettings({ lessonLists: { ...settings.lessonLists, [lesson]: lessonListName } });
        } catch {
          // The words are in; the link can be made again from the lesson page.
        }
      }
      const details = [
        result.already > 0 ? `${plural(result.already, 'was', 'were')} there already.` : null,
        result.examples > 0 ? `${plural(result.examples, 'example line')} kept with ${result.examples === 1 ? 'its word' : 'their words'}.` : null,
        choice === 'mine' && result.added > 0 ? 'They come in as new flashcards on the Review tab, a few a day.' : null,
      ].filter(Boolean);
      Alert.alert(
        result.added > 0 ? `${plural(result.added, 'word')} added to ${destinationName}` : `Already in ${destinationName}`,
        details.join('\n') || undefined,
        [{ text: 'OK', onPress: () => router.back() }],
      );
    } catch (e) {
      Alert.alert('Could not add the words', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const options = [
    { value: 'mine' as Choice, label: 'My words' },
    ...lists.map((l) => ({ value: `list:${l.id}` as Choice, label: l.name })),
    { value: 'new' as Choice, label: 'New list…' },
  ];

  const cells = found?.words.filter((w) => w.from === 'cell') ?? [];
  const inLines = found?.words.filter((w) => w.from === 'line') ?? [];

  const renderWord = (w: PhotoWord) => {
    const checked = isTicked(w);
    const there = already.has(w.word.id);
    const shown = displayForm(w.word);
    // Under the headword: the reading, or the kanji spelling when the word is usually written in kana.
    const sub = usuallyKana(w.word.senses) ? (w.word.word !== w.word.reading ? w.word.word : null) : w.word.reading;
    return (
      <Pressable
        key={w.word.id}
        onPress={() => toggle(w)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        accessibilityLabel={`${shown}, ${w.word.reading}, ${w.word.meaning}${there ? ', already there' : ''}`}
        style={({ pressed }) => [styles.row, { borderBottomColor: colors.border, opacity: pressed ? PRESSED_OPACITY : 1 }]}
      >
        {checked ? (
          <CircleCheck color={colors.indigo} fill={colors.indigoSoft} size={IconSize.lg} />
        ) : (
          <Circle color={colors.textSecondary} size={IconSize.lg} />
        )}
        <View style={styles.headword}>
          <WordHeadword word={w.word} fit />
          {sub ? (
            <Text style={[styles.sub, { color: colors.textSecondary }]} numberOfLines={1}>
              {sub}
            </Text>
          ) : null}
        </View>
        <View style={styles.body}>
          <Text style={[styles.meaning, { color: colors.text }]} numberOfLines={2}>
            {w.word.meaning}
          </Text>
          {there ? <Text style={[styles.note, { color: colors.sageText }]}>Already there</Text> : null}
          {examples && w.example ? (
            <Text style={[styles.example, { color: colors.textSecondary }]} numberOfLines={2}>
              {w.example.text}
            </Text>
          ) : null}
        </View>
      </Pressable>
    );
  };

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.top}>
        <SheetTitle>Words from a photo</SheetTitle>
        <Text style={[styles.hint, { color: colors.textSecondary }]}>
          A screenshot or photo of a word table from your lessons: its Japanese is read on this phone and each word
          matched to the dictionary. The translations (English, Bulgarian…) are skipped; a sentence that uses a word
          can be kept with it as an example.
        </Text>
        <PhotoTextButton
          label={found ? 'Choose another photo' : 'Choose a photo'}
          variant={found ? 'outline' : 'filled'}
          onText={(lines) => void read(lines)}
        />
        {busy ? <ActivityIndicator color={colors.indigo} /> : null}
        {found ? (
          <Text style={[styles.summary, { color: colors.text }]}>
            {found.words.length === 0 ? 'No dictionary words found' : `${plural(found.words.length, 'word')} found`}
            {found.englishLines > 0 ? (
              <Text style={[styles.summaryNote, { color: colors.textSecondary }]}>
                {` · ${plural(found.englishLines, 'line')} not in Japanese skipped`}
              </Text>
            ) : null}
          </Text>
        ) : null}
      </View>

      {found ? (
        <>
          {found.words.length > 0 ? (
            <Section>
              <SettingRow
                name="Add to"
                onPress={() => setPicking(true)}
                accessibilityLabel={`Add to ${choice === 'new' ? 'a new list' : destinationName}. Change`}
              >
                <View style={styles.choice}>
                  <Text style={[styles.choiceLabel, { color: colors.indigoText }]} numberOfLines={1}>
                    {choice === 'mine' ? 'My words' : choice === 'new' ? 'New list' : (listName ?? '')}
                  </Text>
                  <ChevronRight color={colors.textSecondary} size={IconSize.md} />
                </View>
              </SettingRow>
              {choice === 'new' ? (
                <TextInput
                  value={newName}
                  onChangeText={setNewName}
                  placeholder="New list name"
                  placeholderTextColor={colors.textSecondary}
                  autoCorrect={false}
                  returnKeyType="done"
                  style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
                  accessibilityLabel="New list name"
                />
              ) : null}
              {withExample ? (
                <SettingRow
                  name="Keep the examples"
                  note="The photo's sentence that uses a word is saved with it, as a saved line on its page."
                >
                  <Switch value={examples} onValueChange={setExamples} trackColor={{ true: colors.indigo }} />
                </SettingRow>
              ) : null}
              <FilledButton
                label={
                  busy
                    ? 'Adding…'
                    : chosen.length === 0
                      ? 'Tick the words to add'
                      : `Add ${plural(chosen.length, 'word')} to ${destinationName}`
                }
                onPress={() => void add()}
                disabled={busy || !ready}
              />
            </Section>
          ) : null}

          {cells.length > 0 ? (
            <Section title={hasCells && inLines.length > 0 ? `On the table · ${cells.length}` : undefined}>
              <View>{cells.map(renderWord)}</View>
            </Section>
          ) : null}

          {inLines.length > 0 && !hasCells ? (
            <Section>
              <View>{inLines.map(renderWord)}</View>
            </Section>
          ) : null}

          {inLines.length > 0 && hasCells ? (
            <Section>
              <Pressable
                onPress={() => setShowLineWords((shown) => !shown)}
                accessibilityRole="button"
                accessibilityState={{ expanded: showLineWords }}
                hitSlop={8}
                style={({ pressed }) => [styles.toggle, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
              >
                <Text style={[styles.toggleLabel, { color: colors.indigoText }]}>
                  {`Also in the example sentences · ${inLines.length}`}
                </Text>
                {showLineWords ? (
                  <ChevronUp color={colors.indigoText} size={IconSize.sm} />
                ) : (
                  <ChevronDown color={colors.indigoText} size={IconSize.sm} />
                )}
              </Pressable>
              {showLineWords ? (
                <>
                  <Text style={[styles.hint, { color: colors.textSecondary }]}>
                    Other words the sentences use. Tick the ones you want too.
                  </Text>
                  <View>{inLines.map(renderWord)}</View>
                </>
              ) : null}
            </Section>
          ) : null}

          {found.missed.length > 0 ? (
            <Section title={`Nothing found in · ${found.missed.length}`}>
              {found.missed.map((line, i) => (
                <Text key={`${i}:${line}`} style={[styles.missed, { color: colors.textSecondary }]}>
                  {line}
                </Text>
              ))}
            </Section>
          ) : null}
        </>
      ) : null}

      <OptionSheet<Choice>
        visible={picking}
        title="Add the words to"
        options={options}
        selected={choice}
        onSelect={setChoice}
        onClose={() => setPicking(false)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: Spacing.md,
    paddingTop: Spacing.lg,
    gap: Spacing.xl,
    paddingBottom: Spacing.xl,
  },
  top: {
    gap: Spacing.md,
  },
  hint: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 19,
  },
  summary: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
  },
  summaryNote: {
    fontWeight: '400',
  },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    maxWidth: '60%',
  },
  choiceLabel: {
    fontFamily: Fonts.ui,
    fontSize: Type.md,
    flexShrink: 1,
  },
  input: {
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 2,
    fontFamily: Fonts.ui,
    fontSize: Type.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    minHeight: 44,
    paddingVertical: Spacing.sm + 4,
    paddingHorizontal: Spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headword: {
    width: 104,
  },
  sub: {
    fontFamily: Fonts.ui,
    fontSize: Type.xs,
  },
  body: {
    flex: 1,
    gap: 2,
  },
  meaning: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
  },
  note: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    fontWeight: '600',
  },
  example: {
    fontFamily: Fonts.ui,
    fontSize: Type.sm,
  },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    minHeight: 44,
  },
  toggleLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
  },
  missed: {
    fontFamily: Fonts.ui,
    fontSize: Type.sm,
  },
});
