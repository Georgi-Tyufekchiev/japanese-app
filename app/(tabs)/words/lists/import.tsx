import { File } from 'expo-file-system';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { FileUp } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Switch, View } from 'react-native';

import { BilingualRow } from '@/components/BilingualRow';
import { FilledButton } from '@/components/FilledButton';
import { CountHeading, FlowError, FlowList, FlowResult, FlowTitle } from '@/components/ImportFlow';
import { ListRow } from '@/components/ListRow';
import { SettingRow } from '@/components/SettingRow';
import { TextField } from '@/components/TextField';
import { Spacing, SWITCH_ON } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { getCustomLists, getWordsInList, importWords, matchImportRows, splitListName, type ImportMatch } from '@/services/db';
import type { CustomList } from '@/types/kanji';
import { planImport } from '@/utils/importPreview';
import { IMPORT_KINDS, listNameFromFile, parseWordExport, type ImportKind } from '@/utils/wordImport';

interface Picked {
  fileName: string;
  matches: ImportMatch[];
  lists: CustomList[];
}

interface Written {
  headline: string;
  facts: string[];
  /** The one list written, or null when several were. */
  listId: number | null;
}

const words = (count: number) => `${count} ${count === 1 ? 'word' : 'words'}`;

/**
 * Imports a word list exported from Shirabe Jisho (TSV or CSV): each row is matched to a dictionary word,
 * and the words go into a list (named after the file) and so into My words, for flashcards. Nothing is written until
 * the button: the preview shows where the words go and which rows are new, there already, repeated, found under another
 * spelling or not in the dictionary.
 */
export default function ImportWordsSheet() {
  const router = useRouter();
  const { colors } = useTheme();
  const [picked, setPicked] = useState<Picked | null>(null);
  const [listName, setListName] = useState('');
  // One list per kind: "<name> · verbs", "· adjectives", "· adverbs", "· nouns", "· expressions".
  const [split, setSplit] = useState(true);
  const [busy, setBusy] = useState<'reading' | 'writing' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [written, setWritten] = useState<Written | null>(null);
  // What the lists this import would write to hold already, by lower-case name.
  const [held, setHeld] = useState<Map<string, Set<number>>>(new Map());

  const choose = async () => {
    try {
      const file = await File.pickFileAsync({
        mimeTypes: ['text/tab-separated-values', 'text/csv', 'text/plain', 'public.plain-text'],
      });
      if (file.canceled) return;
      setBusy('reading');
      setError(null);
      const rows = parseWordExport(await file.result.text());
      if (rows.length === 0) {
        setError('No words found. Choose a TSV or CSV export from Shirabe Jisho.');
        return;
      }
      const [matches, lists] = await Promise.all([matchImportRows(rows), getCustomLists()]);
      setHeld(new Map());
      setPicked({ fileName: file.result.name, matches, lists });
      setListName(listNameFromFile(file.result.name));
    } catch (e) {
      setError(`Couldn’t read the file: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(null);
    }
  };

  // The existing lists under the names the words would go to, whenever the name or the split changes.
  useEffect(() => {
    if (!picked) return;
    let active = true;
    const names = (split ? IMPORT_KINDS.map((k) => splitListName(listName, k)) : [listName.trim()]).map((n) => n.toLowerCase());
    const wanted = picked.lists.filter((l) => names.includes(l.name.toLowerCase()));
    Promise.all(wanted.map((l) => getWordsInList(l.id)))
      .then((found) => {
        if (active) setHeld(new Map(wanted.map((l, i) => [l.name.toLowerCase(), new Set(found[i].map((w) => w.id))])));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [picked, listName, split]);

  const found = picked?.matches.filter((m) => m.word !== null) ?? [];
  const missing = picked?.matches.filter((m) => m.word === null) ?? [];
  const checks = found.filter((m) => m.check);
  const plan = planImport(
    found.map((m) => ({ match: m, wordId: m.word!.id, kind: m.kind as ImportKind })),
    { split, listName, kindName: splitListName },
    held,
  );

  // How many words go into each list when the import is split by kind.
  const byKind = IMPORT_KINDS.map((kind) => ({ kind, count: found.filter((m) => m.kind === kind).length })).filter(
    (k) => k.count > 0,
  );

  const run = async () => {
    if (!picked || plan.fresh.length === 0 || !listName.trim()) return;
    setBusy('writing');
    setError(null);
    try {
      const result = await importWords(
        listName,
        found.map((m) => ({ wordId: m.word!.id, kind: m.kind })),
        { split },
      );
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      const added = result.lists.reduce((sum, list) => sum + list.added, 0);
      setWritten({
        headline: `Added ${words(added)}`,
        facts: [
          ...result.lists.map((list) => `“${list.name}”: ${list.added} new`),
          ...(result.addedToMyWords > 0 ? [`${result.addedToMyWords} new in My words`] : []),
          ...(missing.length > 0 ? [`Not in the dictionary, left out: ${missing.length}`] : []),
        ],
        listId: result.lists.length === 1 ? result.lists[0].listId : null,
      });
    } catch (e) {
      // The preview stays, and the button tries again.
      setError(`Couldn’t import: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(null);
    }
  };

  if (written) {
    const open = () => {
      // Opened from the Lists screen or from My words: close the sheet first, then open the list(s).
      router.back();
      if (written.listId !== null) {
        router.push({ pathname: '/words/lists/[id]', params: { id: String(written.listId) } }, { withAnchor: true });
      } else {
        router.push('/words/lists', { withAnchor: true });
      }
    };
    return (
      <FlowResult
        headline={written.headline}
        facts={written.facts}
        primary={{ label: written.listId !== null ? 'Open the list' : 'Open Lists', onPress: open }}
        secondary={{ label: 'Done', onPress: () => router.back() }}
      />
    );
  }

  const rowLabel = (m: ImportMatch) => m.row.spelling || m.row.readings[0] || `line ${m.row.line}`;
  const wordRows = (key: string, title: string, rows: ImportMatch[], japanese: (m: ImportMatch) => string, english: (m: ImportMatch) => string) =>
    rows.length === 0
      ? []
      : [
          <CountHeading key={key} title={title} count={rows.length} />,
          ...rows.map((m) => <BilingualRow key={`${key}:${m.row.line}`} japanese={japanese(m)} english={english(m)} />),
        ];
  const wordOf = (m: ImportMatch) => m.word!.word;
  const meaningOf = (m: ImportMatch) => `${m.word!.reading} · ${m.word!.meaning}`;

  return (
    <FlowList
      blocks={[
        <FlowTitle
          key="title"
          title="Import words"
          info={{
            title: 'Import words',
            text: 'In Shirabe Jisho, open the list, then share or export it as TSV or CSV and save it to Files. Each word is matched to the dictionary, so it comes with its readings, forms, pitch accent and examples.',
          }}
        />,
        error && !picked ? <FlowError key="readError" text={error} /> : null,
        <FilledButton
          key="choose"
          label={busy === 'reading' ? 'Reading…' : picked ? 'Choose another file' : 'Choose file'}
          icon={FileUp}
          variant={picked ? 'outline' : 'filled'}
          disabled={busy !== null}
          onPress={() => void choose()}
        />,
        busy === 'reading' ? <ActivityIndicator key="spinner" color={colors.indigo} style={styles.gap} /> : null,
        picked ? (
          <View key="destination" style={styles.destination}>
            <ListRow title={picked.fileName} detail={`${found.length} of ${picked.matches.length} words found`} />
            <TextField
              value={listName}
              onChangeText={setListName}
              placeholder="List name"
              autoCorrect={false}
              label="List name"
            />
            <SettingRow
              name="Separate lists by kind"
              note={split ? byKind.map((k) => `${k.kind} ${k.count}`).join(' · ') : 'One list'}
            >
              <Switch value={split} onValueChange={setSplit} trackColor={{ true: SWITCH_ON }} accessibilityLabel="Separate lists by kind" />
            </SettingRow>
            {error ? <FlowError text={error} /> : null}
            <FilledButton
              label={
                busy === 'writing'
                  ? 'Adding…'
                  : found.length > 0 && plan.fresh.length === 0
                    ? 'Already in the list'
                    : `Add ${words(plan.fresh.length)}`
              }
              onPress={() => void run()}
              disabled={busy !== null || plan.fresh.length === 0 || !listName.trim()}
            />
          </View>
        ) : null,
        picked && listName.trim() && plan.destinations.length > 0 ? (
          <CountHeading key="lists" title={split ? 'Lists' : 'List'} count={plan.destinations.length} />
        ) : null,
        ...(picked && listName.trim()
          ? plan.destinations.map((d) => <ListRow key={`list:${d.name}`} title={d.name} value={`${d.added} new`} />)
          : []),
        ...wordRows('missing', 'Not in the dictionary', missing, rowLabel, (m) => m.row.readings.join('、')),
        ...wordRows('checks', 'Found under another spelling', checks, wordOf, (m) => `${rowLabel(m)} → ${meaningOf(m)}`),
        ...wordRows('already', 'Already in the list', plan.already.map((i) => i.match), wordOf, meaningOf),
        ...wordRows('repeated', 'Repeated in the file', plan.repeated.map((i) => i.match), wordOf, meaningOf),
        ...wordRows('fresh', 'New', plan.fresh.map((i) => i.match), wordOf, meaningOf),
      ]}
    />
  );
}

const styles = StyleSheet.create({
  destination: {
    paddingTop: Spacing.md,
    gap: Spacing.ms,
  },
  gap: {
    paddingTop: Spacing.md,
  },
});
