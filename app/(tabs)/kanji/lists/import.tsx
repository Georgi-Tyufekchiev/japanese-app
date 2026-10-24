import { File } from 'expo-file-system';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { FileUp } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { SettingRow } from '@/components/SettingRow';
import { SheetTitle } from '@/components/SheetTitle';
import { Fonts, Radius, SECTION_TITLE_STYLE, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { importWords, matchImportRows, type ImportMatch } from '@/services/db';
import { listNameFromFile, parseWordExport } from '@/utils/wordImport';

interface Picked {
  fileName: string;
  matches: ImportMatch[];
}

/**
 * Imports a word list exported from Shirabe Jisho (TSV or CSV): each row is matched to a dictionary word,
 * and the words go into a list (named after the file) and, if chosen, into My words for flashcards.
 */
export default function ImportWordsSheet() {
  const router = useRouter();
  const { colors } = useTheme();
  const [picked, setPicked] = useState<Picked | null>(null);
  const [listName, setListName] = useState('');
  const [toMyWords, setToMyWords] = useState(true);
  const [busy, setBusy] = useState(false);

  const choose = async () => {
    try {
      const file = await File.pickFileAsync({
        mimeTypes: ['text/tab-separated-values', 'text/csv', 'text/plain', 'public.plain-text'],
      });
      if (file.canceled) return;
      setBusy(true);
      const rows = parseWordExport(await file.result.text());
      if (rows.length === 0) {
        Alert.alert('No words found', 'Export the list from Shirabe Jisho as TSV or CSV and choose that file.');
        return;
      }
      setPicked({ fileName: file.result.name, matches: await matchImportRows(rows) });
      setListName(listNameFromFile(file.result.name));
    } catch (e) {
      Alert.alert('Could not read the file', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const found = picked?.matches.filter((m) => m.word !== null) ?? [];
  const missing = picked?.matches.filter((m) => m.word === null) ?? [];
  const checks = found.filter((m) => m.check);

  const run = async () => {
    if (!picked || found.length === 0 || !listName.trim()) return;
    setBusy(true);
    try {
      const result = await importWords(
        listName,
        found.map((m) => m.word!.id),
        { myWords: toMyWords },
      );
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      const lines = [
        `${result.addedToList} new in “${listName.trim()}”.`,
        toMyWords ? `${result.addedToMyWords} new in My words: they come in on the Review tab, a few a day.` : null,
      ].filter(Boolean);
      // Opened from the Lists screen or from My words: close the sheet first, then open the list.
      Alert.alert('Words imported', lines.join('\n'), [
        { text: 'Done', onPress: () => router.back() },
        {
          text: 'Open the list',
          onPress: () => {
            router.back();
            router.push(
              { pathname: '/kanji/lists/[id]', params: { id: String(result.listId) } },
              { withAnchor: true },
            );
          },
        },
      ]);
    } catch (e) {
      Alert.alert('Could not import', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const rowLabel = (m: ImportMatch) => m.row.spelling || m.row.readings[0] || `line ${m.row.line}`;

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <SheetTitle>Import words</SheetTitle>
      <Text style={[styles.hint, { color: colors.textSecondary }]}>
        From Shirabe Jisho: open the list, share or export it as TSV (or CSV) and save it to Files. Each word is
        matched to the dictionary, so it comes with its readings, forms, pitch accent and examples.
      </Text>
      <FilledButton
        label={picked ? 'Choose another file' : 'Choose file'}
        icon={FileUp}
        variant={picked ? 'outline' : 'filled'}
        disabled={busy}
        onPress={() => void choose()}
      />
      {busy ? <ActivityIndicator color={colors.indigo} /> : null}

      {picked ? (
        <>
          <Text style={[styles.summary, { color: colors.text }]}>
            {picked.fileName}: {found.length} of {picked.matches.length} words found
          </Text>
          <TextInput
            value={listName}
            onChangeText={setListName}
            placeholder="List name"
            placeholderTextColor={colors.textSecondary}
            autoCorrect={false}
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
            accessibilityLabel="List name"
          />
          <SettingRow
            name="Add to My words"
            note="Flashcards of their own on the Review tab, with a daily limit separate from kanji cards."
          >
            <Switch value={toMyWords} onValueChange={setToMyWords} trackColor={{ true: colors.amber }} />
          </SettingRow>
          <FilledButton
            label={busy ? 'Importing…' : `Import ${found.length} words`}
            onPress={() => void run()}
            disabled={busy || found.length === 0 || !listName.trim()}
          />

          {missing.length > 0 ? (
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
                Not in the dictionary · {missing.length}
              </Text>
              {missing.map((m) => (
                <Text key={m.row.line} style={[styles.row, { color: colors.text }]}>
                  {rowLabel(m)} <Text style={{ color: colors.textSecondary }}>{m.row.readings.join('、')}</Text>
                </Text>
              ))}
            </View>
          ) : null}

          {checks.length > 0 ? (
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
                Found under another spelling · {checks.length}
              </Text>
              {checks.map((m) => (
                <Text key={m.row.line} style={[styles.row, { color: colors.text }]}>
                  {rowLabel(m)} → {m.word!.word}
                  <Text style={{ color: colors.textSecondary }}>
                    {' '}
                    {m.word!.reading} · {m.word!.meaning}
                  </Text>
                </Text>
              ))}
            </View>
          ) : null}
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: Spacing.md,
    paddingTop: Spacing.lg,
    gap: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  hint: {
    fontFamily: Fonts.latin,
    fontSize: 14,
    lineHeight: 20,
  },
  summary: {
    fontFamily: Fonts.latin,
    fontSize: 15,
    fontWeight: '600',
  },
  input: {
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    fontFamily: Fonts.ui,
    fontSize: 17,
  },
  section: {
    gap: Spacing.xs,
  },
  sectionTitle: {
    ...SECTION_TITLE_STYLE,
  },
  row: {
    fontFamily: Fonts.ui,
    fontSize: 15,
    lineHeight: 22,
  },
});
