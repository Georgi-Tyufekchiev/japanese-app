import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ChevronDown, ChevronRight, ChevronUp, Circle, CircleCheck } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { CountHeading, FlowError, FlowList, FlowResult, FlowTitle } from '@/components/ImportFlow';
import { OptionSheet } from '@/components/OptionSheet';
import { PhotoTextButton } from '@/components/PhotoTextButton';
import { SettingRow } from '@/components/SettingRow';
import { TextField } from '@/components/TextField';
import { WordHeadword } from '@/components/WordHeadword';
import { Fonts, IconSize, PRESSED_OPACITY, Spacing, SWITCH_ON, TextStyles, Type } from '@/constants/theme';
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
 * installed app, where the text can be read. The preview is in counted parts (words of the table, of its sentences,
 * those there already, lines with nothing found); the result is said once the words are written.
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
  const [error, setError] = useState<string | null>(null);
  const [written, setWritten] = useState<{ headline: string; facts: string[] } | null>(null);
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
    setError(null);
    try {
      const result = await findPhotoWords(lines);
      setTicks(new Map());
      setAlready(new Set());
      setShowLineWords(false);
      setFound(result);
    } catch (e) {
      setError(`Couldn’t match the words: ${e instanceof Error ? e.message : String(e)}`);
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
    setError(null);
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
      setWritten({
        headline: result.added > 0 ? `${plural(result.added, 'word')} added to ${destinationName}` : `Already in ${destinationName}`,
        facts: [
          ...(result.already > 0 ? [`${plural(result.already, 'was', 'were')} there already`] : []),
          ...(result.examples > 0
            ? [`${plural(result.examples, 'example line')} kept with ${result.examples === 1 ? 'its word' : 'their words'}`]
            : []),
        ],
      });
    } catch (e) {
      setError(`Couldn’t add the words: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const options = [
    { value: 'mine' as Choice, label: 'My words' },
    ...lists.map((l) => ({ value: `list:${l.id}` as Choice, label: l.name })),
    { value: 'new' as Choice, label: 'New list…' },
  ];

  if (written) {
    return <FlowResult headline={written.headline} facts={written.facts} primary={{ label: 'Done', onPress: () => router.back() }} />;
  }

  // The words the destination holds are a part of their own; they can still be ticked, to keep an example with them.
  const there = found?.words.filter((w) => already.has(w.word.id)) ?? [];
  const cells = found?.words.filter((w) => w.from === 'cell' && !already.has(w.word.id)) ?? [];
  const inLines = found?.words.filter((w) => w.from === 'line' && !already.has(w.word.id)) ?? [];

  const renderWord = (w: PhotoWord) => {
    const checked = isTicked(w);
    const held = already.has(w.word.id);
    const shown = displayForm(w.word);
    // Under the headword: the reading, or the kanji spelling when the word is usually written in kana.
    const sub = usuallyKana(w.word.senses) ? (w.word.word !== w.word.reading ? w.word.word : null) : w.word.reading;
    return (
      <Pressable
        key={w.word.id}
        onPress={() => toggle(w)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        accessibilityLabel={`${shown}, ${w.word.reading}, ${w.word.meaning}${held ? ', already there' : ''}`}
        style={({ pressed }) => [styles.row, { borderBottomColor: colors.border, opacity: pressed ? PRESSED_OPACITY : 1 }]}
      >
        <View style={styles.body}>
          <WordHeadword word={w.word} style={styles.headword} />
          {sub ? <Text style={[styles.sub, { color: colors.textSecondary }]}>{sub}</Text> : null}
          <Text style={[styles.meaning, { color: colors.textSecondary }]}>{w.word.meaning}</Text>
          {examples && w.example ? (
            <Text style={[styles.example, { color: colors.textSecondary }]}>{w.example.text}</Text>
          ) : null}
        </View>
        {checked ? (
          <CircleCheck color={colors.indigo} fill={colors.indigoSoft} size={IconSize.lg} />
        ) : (
          <Circle color={colors.textSecondary} size={IconSize.lg} />
        )}
      </Pressable>
    );
  };

  const part = (key: string, title: string, rows: PhotoWord[]) =>
    rows.length === 0 ? [] : [<CountHeading key={key} title={title} count={rows.length} />, ...rows.map(renderWord)];

  return (
    <>
      <FlowList
        blocks={[
          <FlowTitle
            key="title"
            title="Words from a photo"
            info={{
              title: 'Words from a photo',
              text: 'Choose a screenshot or photo of a word table from your lessons. Its Japanese is read on this phone and each word matched to the dictionary; translations are skipped. A sentence that uses a word can be kept with it.',
            }}
          />,
          <PhotoTextButton
            key="choose"
            label={found ? 'Choose another photo' : 'Choose a photo'}
            variant={found ? 'outline' : 'filled'}
            onText={(lines) => void read(lines)}
          />,
          busy && !found ? <ActivityIndicator key="spinner" color={colors.indigo} style={styles.gap} /> : null,
          error && !(found && found.words.length > 0) ? <FlowError key="readError" text={error} /> : null,
          found ? (
            <View key="summary" style={styles.summary}>
              <Text style={[styles.summaryText, { color: colors.text }]}>
                {found.words.length === 0 ? 'No dictionary words found' : `${plural(found.words.length, 'word')} found`}
              </Text>
              {found.englishLines > 0 ? (
                <Text style={[styles.meaning, { color: colors.textSecondary }]}>
                  {`${plural(found.englishLines, 'line')} not in Japanese skipped`}
                </Text>
              ) : null}
            </View>
          ) : null,
          found && found.words.length > 0 ? (
            <View key="destination" style={styles.destination}>
              <SettingRow
                name="Add to"
                onPress={() => setPicking(true)}
                accessibilityLabel={`Add to: ${choice === 'new' ? 'new list' : destinationName}`}
              >
                <View style={styles.choice}>
                  <Text style={[styles.choiceLabel, { color: colors.indigoText }]}>
                    {choice === 'mine' ? 'My words' : choice === 'new' ? 'New list' : (listName ?? '')}
                  </Text>
                  <ChevronRight color={colors.textSecondary} size={IconSize.sm} />
                </View>
              </SettingRow>
              {choice === 'new' ? (
                <TextField
                  value={newName}
                  onChangeText={setNewName}
                  placeholder="New list name"
                  autoCorrect={false}
                  returnKeyType="done"
                  label="New list name"
                />
              ) : null}
              {withExample ? (
                <SettingRow name="Keep the examples" note="Saved with the word as a line">
                  <Switch
                    value={examples}
                    onValueChange={setExamples}
                    trackColor={{ true: SWITCH_ON }}
                    accessibilityLabel="Keep the examples"
                  />
                </SettingRow>
              ) : null}
              {error ? <FlowError text={error} /> : null}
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
            </View>
          ) : null,
          ...part('cells', hasCells ? 'On the table' : 'Words', cells),
          ...(hasCells
            ? inLines.length === 0
              ? []
              : [
                  <Pressable
                    key="toggle"
                    onPress={() => setShowLineWords((shown) => !shown)}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: showLineWords }}
                    style={({ pressed }) => [styles.toggle, pressed && styles.pressed]}
                  >
                    <Text style={[styles.toggleLabel, { color: colors.text }]}>
                      {`Also in the example sentences · ${inLines.length}`}
                    </Text>
                    {showLineWords ? (
                      <ChevronUp color={colors.textSecondary} size={IconSize.sm} />
                    ) : (
                      <ChevronDown color={colors.textSecondary} size={IconSize.sm} />
                    )}
                  </Pressable>,
                  ...(showLineWords ? inLines.map(renderWord) : []),
                ]
            : part('lines', 'Words', inLines)),
          ...part('there', 'Already there', there),
          ...(found && found.missed.length > 0
            ? [
                <CountHeading key="missed" title="Nothing found in" count={found.missed.length} />,
                ...found.missed.map((line, i) => (
                  <Text key={`missed:${i}:${line}`} style={[styles.missed, { color: colors.textSecondary }]}>
                    {line}
                  </Text>
                )),
              ]
            : []),
        ]}
      />
      <OptionSheet<Choice>
        visible={picking}
        title="Add the words to"
        options={options}
        selected={choice}
        onSelect={setChoice}
        onClose={() => setPicking(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  gap: {
    paddingTop: Spacing.md,
  },
  summary: {
    paddingTop: Spacing.md,
    gap: 2,
  },
  summaryText: {
    ...TextStyles.sectionTitle,
  },
  destination: {
    paddingTop: Spacing.sm,
    gap: Spacing.ms,
  },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    maxWidth: '60%',
  },
  choiceLabel: {
    fontFamily: Fonts.ui,
    fontSize: Type.body,
    flexShrink: 1,
    textAlign: 'right',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    minHeight: 72,
    paddingVertical: Spacing.ms,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  body: {
    flex: 1,
    gap: 2,
  },
  headword: {
    ...TextStyles.jpRow,
  },
  sub: {
    fontFamily: Fonts.ui,
    fontSize: Type.sm,
  },
  meaning: {
    ...TextStyles.rowDetail,
  },
  example: {
    fontFamily: Fonts.kanji,
    fontSize: Type.md,
    lineHeight: 24,
  },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    minHeight: 52,
    marginTop: Spacing.md,
  },
  toggleLabel: {
    ...TextStyles.sectionTitle,
    flex: 1,
  },
  pressed: {
    opacity: PRESSED_OPACITY,
  },
  missed: {
    fontFamily: Fonts.ui,
    fontSize: Type.md,
    lineHeight: 24,
  },
});
