import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { ClipboardPaste } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, TextInput, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { InfoButton } from '@/components/InfoButton';
import { reportLines } from '@/components/songs/StarterPanel';
import { Fonts, Radius, SECTION_TITLE_STYLE, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { listSongs } from '@/services/db/songs';
import { LrclibError, searchSongs, type SongSearchResult } from '@/services/lrclib';
import { addSongs, LYRICS_GAP_MS, type AddProgress, type AddReport } from '@/services/songBatch';
import { parseSongList, pickBestMatch, type ListEntry } from '@/utils/songList';

interface Checked {
  entry: ListEntry;
  match: SongSearchResult | null;
  /** The song is among the learner's songs already. */
  added: boolean;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

interface ListImportProps {
  /** Back to the search. */
  onBack: () => void;
  /** Songs were added (the Songs list reads itself again when it is shown). */
  onAdded?: () => void;
}

/**
 * Add several songs from a pasted list (docs/songs.md 14): lines like `TWICE - Fanfare` or `Fanfare`, optionally with a
 * YouTube link. Each line is searched on LRCLIB and the best synced match picked; the learner sees found / not found
 * before anything is added, then the songs go in one after another (lyrics, video, translation).
 */
export function ListImport({ onBack, onAdded }: ListImportProps) {
  const { colors } = useTheme();
  const [text, setText] = useState('');
  const [checking, setChecking] = useState<{ index: number; total: number } | null>(null);
  const [checked, setChecked] = useState<Checked[] | null>(null);
  const [progress, setProgress] = useState<AddProgress | null>(null);
  const [report, setReport] = useState<AddReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const alive = useRef(true);
  const cancelled = useRef(false);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      cancelled.current = true;
    };
  }, []);

  const paste = async () => {
    try {
      setText(await Clipboard.getStringAsync());
    } catch {
      // No clipboard access: the learner long-presses the field instead.
    }
  };

  const check = async () => {
    const entries = parseSongList(text);
    if (entries.length === 0 || checking) return;
    setError(null);
    setReport(null);
    setChecked(null);
    setChecking({ index: 0, total: entries.length });
    let have: Set<number>;
    try {
      have = new Set((await listSongs()).map((s) => s.lrclibId));
    } catch {
      have = new Set();
    }
    const out: Checked[] = [];
    for (let n = 0; n < entries.length; n += 1) {
      if (!alive.current) return;
      setChecking({ index: n + 1, total: entries.length });
      if (n > 0) await sleep(LYRICS_GAP_MS);
      let match: SongSearchResult | null = null;
      try {
        match = pickBestMatch(await searchSongs(`${entries[n].artist} ${entries[n].title}`), entries[n]);
      } catch (e) {
        if (e instanceof LrclibError && e.code === 'offline') {
          if (alive.current) {
            setError('No connection. Try again when you’re online.');
            setChecking(null);
          }
          return;
        }
      }
      out.push({ entry: entries[n], match, added: match !== null && have.has(match.id) });
    }
    if (!alive.current) return;
    setChecked(out);
    setChecking(null);
  };

  const toAdd = (checked ?? []).filter((c) => c.match !== null && !c.added);

  const start = () => {
    if (progress || toAdd.length === 0) return;
    cancelled.current = false;
    setReport(null);
    setProgress({ index: 0, total: toAdd.length, title: '' });
    addSongs(
      toAdd.map((c) => ({ lrclibId: (c.match as SongSearchResult).id, artist: c.entry.artist, title: c.entry.title, videoId: c.entry.videoId })),
      {
        isCancelled: () => cancelled.current,
        onProgress: (p) => {
          if (alive.current) setProgress(p);
        },
      },
    )
      .then((result) => {
        if (result.added > 0) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        onAdded?.();
        if (!alive.current) return;
        setReport(result);
        setProgress(null);
        // What was added is greyed; the rest stays to try again.
        listSongs()
          .then((rows) => {
            const have = new Set(rows.map((r) => r.lrclibId));
            if (alive.current) setChecked((prev) => (prev ? prev.map((c) => ({ ...c, added: c.added || (c.match !== null && have.has(c.match.id)) })) : prev));
          })
          .catch(() => undefined);
      })
      .catch(() => {
        if (alive.current) setProgress(null);
      });
  };

  const done = report ? reportLines(report) : null;

  return (
    <View style={styles.container}>
      <View style={styles.titleRow}>
        <Text accessibilityRole="header" style={[SECTION_TITLE_STYLE, { color: colors.textSecondary }]}>
          Songs
        </Text>
        <InfoButton title="Paste a list" text={['One song a line: “TWICE - Fanfare” or just “Fanfare”.', 'A YouTube link after a title sets its video.']} />
      </View>
      <TextInput
        value={text}
        onChangeText={(value) => {
          setText(value);
          setChecked(null);
          setReport(null);
        }}
        multiline
        placeholder="TWICE - Fanfare"
        placeholderTextColor={colors.textSecondary}
        style={[styles.input, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]}
        autoCapitalize="none"
        autoCorrect={false}
        editable={!progress}
        accessibilityLabel="Song list"
      />
      <View style={styles.buttons}>
        <FilledButton label="Paste" icon={ClipboardPaste} variant="outline" onPress={() => void paste()} style={styles.button} />
        <FilledButton
          label="Check"
          variant={checked ? 'outline' : 'filled'}
          disabled={text.trim() === '' || checking !== null || progress !== null}
          onPress={() => void check()}
          style={styles.button}
        />
      </View>
      {error ? (
        <Text accessibilityLiveRegion="polite" style={[styles.note, { color: colors.amberText }]}>
          {error}
        </Text>
      ) : null}
      {checking ? (
        <View style={styles.progress} accessibilityLiveRegion="polite">
          <ActivityIndicator color={colors.indigo} accessibilityLabel="Checking" />
          <Text style={[styles.note, { color: colors.textSecondary }]}>{`Checking ${checking.index} / ${checking.total}`}</Text>
        </View>
      ) : null}
      {checked ? (
        <FlatList
          data={checked}
          keyExtractor={(_, n) => String(n)}
          style={styles.list}
          renderItem={({ item }) => {
            const state = item.match === null ? 'Not found' : item.added ? 'Added' : 'Found';
            return (
              <View style={[styles.row, { borderBottomColor: colors.border }]}>
                <View style={styles.rowText}>
                  <Text style={[styles.title, { color: state === 'Found' ? colors.text : colors.textSecondary }]} numberOfLines={2}>
                    {item.entry.title}
                  </Text>
                  <Text style={[styles.note, { color: colors.textSecondary }]} numberOfLines={1}>
                    {[item.match ? item.match.artist : item.entry.artist, item.match && !item.match.hasSynced ? 'Not synced' : null].filter(Boolean).join(' · ')}
                  </Text>
                </View>
                <Text style={[styles.note, { color: state === 'Found' ? colors.sageText : colors.textSecondary }]}>{state}</Text>
              </View>
            );
          }}
        />
      ) : null}
      {progress ? (
        <View style={styles.progress} accessibilityLiveRegion="polite">
          <ActivityIndicator color={colors.indigo} />
          <Text style={[styles.note, styles.progressText, { color: colors.textSecondary }]} numberOfLines={1}>
            {progress.index === 0 ? 'Starting…' : `Adding ${progress.index} / ${progress.total} · ${progress.title}`}
          </Text>
        </View>
      ) : null}
      {done ? (
        <View style={styles.result} accessibilityLiveRegion="polite">
          <Text style={[styles.title, { color: colors.text }]}>{done.done}</Text>
          {done.problems.map((line) => (
            <Text key={line} style={[styles.note, { color: colors.amberText }]}>
              {line}
            </Text>
          ))}
        </View>
      ) : null}
      {progress ? (
        <FilledButton
          label="Cancel"
          variant="outline"
          onPress={() => {
            cancelled.current = true;
          }}
        />
      ) : checked && !report ? (
        <FilledButton label={`Add ${plural(toAdd.length, 'song', 'songs')}`} disabled={toAdd.length === 0} onPress={start} />
      ) : null}
      <FilledButton label="Back to search" variant="outline" disabled={progress !== null} onPress={onBack} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    gap: Spacing.sm,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  input: {
    minHeight: 120,
    maxHeight: 200,
    padding: Spacing.md,
    textAlignVertical: 'top',
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    fontFamily: Fonts.ui,
    fontSize: Type.md,
  },
  buttons: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  button: {
    flex: 1,
  },
  note: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 18,
    fontVariant: ['tabular-nums'],
  },
  progress: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  progressText: {
    flex: 1,
  },
  list: {
    flexGrow: 0,
    // gives up height first, so the buttons under it stay on screen
    flexShrink: 1,
    maxHeight: 280,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    minHeight: 48,
    paddingVertical: Spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontFamily: Fonts.ui,
    fontSize: Type.md,
    lineHeight: 21,
  },
  result: {
    gap: 2,
  },
});
