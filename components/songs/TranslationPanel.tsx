import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { ClipboardPaste } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Linking, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { ListRow } from '@/components/ListRow';
import { Fonts, PRESSED_OPACITY, Radius, Spacing, TextStyles, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { machineTranslationAvailability, type MachineAvailability } from '../../modules/kanji-translate/src';
import { deleteSongTranslation, getSongTranslation, type SongTranslation } from '@/services/db/songTranslations';
import { BUSY_MESSAGE, MACHINE_DOWNLOAD_MESSAGE } from '@/services/songBatch';
import {
  fetchTranslationForSong,
  linkTranslationForSong,
  listTranslationOptions,
  pasteTranslationForSong,
  type TranslationChoice,
  type TranslationOptions,
  type TranslationResult,
} from '@/services/songTranslation';

/** One line for a translation step that did not end in a translation: the cause, and what to do next. */
export function translationErrorMessage(status: Exclude<TranslationResult['status'], 'ok'>): string {
  switch (status) {
    case 'offline':
      return 'No connection. Try again when you’re online.';
    case 'timeout':
      return 'The site took too long. Try again.';
    case 'bad-response':
      return BUSY_MESSAGE;
    case 'no-song':
      return 'Song not found';
    case 'no-translation':
      return 'No English translation found';
    case 'machine-not-downloaded':
      return MACHINE_DOWNLOAD_MESSAGE;
    case 'machine-unavailable':
      return 'Machine translation needs iOS 26';
    case 'bad-link':
      return 'Not a LyricsTranslate or Color Coded Lyrics https link';
    case 'no-page':
      return 'Page not found';
    case 'site-error':
      return 'Color Coded Lyrics could not be read';
    default:
      return 'No translation matched this song';
  }
}

const SOURCE_NAME = { lyricstranslate: 'LyricsTranslate', ccl: 'Color Coded Lyrics', paste: 'Pasted', machine: 'Apple' } as const;

/** "LyricsTranslate · 46 / 56 lines" ("Apple · 46 / 56 lines" for a machine translation, which the sheet marks ✦). */
export function translationSummary(t: Pick<SongTranslation, 'source' | 'matched' | 'total'>): string {
  return `${SOURCE_NAME[t.source]} · ${t.matched} / ${t.total} lines`;
}

type Pane = 'main' | 'versions' | 'paste' | 'link';
type Busy = 'find' | 'versions' | 'pick' | 'save' | null;

interface PanelProps {
  songId: number;
  /** The translation changed (found, pasted or removed): the list's EN tag follows. */
  onChanged: () => void;
}

/** The Translation sheet's body (docs/songs.md 14): the song's translation, and Find, Other versions, Paste, Remove. */
export function TranslationPanel({ songId, onChanged }: PanelProps) {
  const { colors } = useTheme();
  const [current, setCurrent] = useState<SongTranslation | null | undefined>(undefined);
  const [view, setView] = useState<Pane>('main');
  const [busy, setBusy] = useState<Busy>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [options, setOptions] = useState<TranslationOptions | null>(null);
  const [text, setText] = useState('');
  const [link, setLink] = useState('');
  // Apple's on-device translation: offered when the phone has it (or could have it) and no translation exists yet.
  const [machine, setMachine] = useState<MachineAvailability>('unsupported');
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    machineTranslationAvailability()
      .then((status) => {
        if (active) setMachine(status);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const reload = useCallback(async () => {
    try {
      const row = await getSongTranslation(songId, { includeStale: true });
      if (alive.current) setCurrent(row);
    } catch {
      if (alive.current) setCurrent(null);
    }
  }, [songId]);
  useEffect(() => {
    let active = true;
    getSongTranslation(songId, { includeStale: true })
      .then((row) => {
        if (active) setCurrent(row);
      })
      .catch(() => {
        if (active) setCurrent(null);
      });
    return () => {
      active = false;
    };
  }, [songId]);

  const finish = async (result: TranslationResult) => {
    if (!alive.current) return;
    setBusy(null);
    if (result.status === 'ok') {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setMessage(null);
      setView('main');
      setText('');
      setLink('');
      await reload();
      onChanged();
    } else {
      setMessage(translationErrorMessage(result.status));
    }
  };

  const run = (kind: Exclude<Busy, null>, work: () => Promise<TranslationResult>) => {
    if (busy) return;
    setBusy(kind);
    setMessage(null);
    work()
      .then(finish)
      .catch(() => finish({ status: 'bad-response' }));
  };

  const find = () => run('find', () => fetchTranslationForSong(songId));
  const pick = (choice: TranslationChoice) => run('pick', () => fetchTranslationForSong(songId, choice));
  const save = () => run('save', () => pasteTranslationForSong(songId, text));
  const useLink = () => run('save', () => linkTranslationForSong(songId, link));

  const showVersions = () => {
    if (busy) return;
    setView('versions');
    setBusy('versions');
    setMessage(null);
    listTranslationOptions(songId)
      .then((found) => {
        if (!alive.current) return;
        setOptions(found);
        setBusy(null);
      })
      .catch(() => {
        if (!alive.current) return;
        setOptions({ lyricstranslate: [], ccl: [] });
        setBusy(null);
      });
  };

  const forget = () => {
    deleteSongTranslation(songId)
      .then(async () => {
        if (!alive.current) return;
        setMessage(null);
        await reload();
        onChanged();
      })
      .catch(() => {
        if (alive.current) setMessage('Could not remove it');
      });
  };

  const remove = () => {
    if (busy) return;
    Alert.alert('Remove translation?', current?.source === 'paste' ? 'The pasted text is deleted.' : undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: forget },
    ]);
  };

  const paste = async (into: (value: string) => void = setText) => {
    try {
      into(await Clipboard.getStringAsync());
    } catch {
      // No clipboard access: the learner long-presses the field instead.
    }
  };

  const note = message ? (
    <Text accessibilityLiveRegion="polite" style={[styles.note, { color: colors.amberText }]}>
      {message}
    </Text>
  ) : null;

  if (view === 'versions') {
    const rows: { key: string; label: string; choice: TranslationChoice }[] = options
      ? [
          ...options.lyricstranslate.map((o, n) => ({
            key: `lt${n}`,
            label: o.label || (n === 0 ? 'English' : `English #${n + 1}`),
            choice: { source: 'lyricstranslate', ref: o.ref } as TranslationChoice,
          })),
          ...options.ccl.map((o) => ({ key: `ccl${o.ref}`, label: `Color Coded Lyrics: ${o.label}`, choice: { source: 'ccl', ref: o.ref } as TranslationChoice })),
        ]
      : [];
    return (
      <View style={styles.body}>
        {busy === 'versions' ? <ActivityIndicator color={colors.indigo} accessibilityLabel="Loading" /> : null}
        {options && rows.length === 0 ? <Text style={[styles.note, { color: colors.textSecondary }]}>No other versions found</Text> : null}
        {rows.length > 0 ? (
          <View>
            {rows.map((row, n) => (
              <ListRow
                key={row.key}
                title={row.label}
                onPress={() => pick(row.choice)}
                disabled={busy !== null}
                chevron={false}
                last={n === rows.length - 1}
              />
            ))}
          </View>
        ) : null}
        {busy === 'pick' ? <ActivityIndicator color={colors.indigo} accessibilityLabel="Fetching" /> : null}
        {note}
        <FilledButton label="Back" variant="outline" disabled={busy === 'pick'} onPress={() => setView('main')} />
      </View>
    );
  }

  if (view === 'paste') {
    return (
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.body}>
        <TextInput
          value={text}
          onChangeText={setText}
          multiline
          placeholder="The page, Japanese and English"
          placeholderTextColor={colors.textSecondary}
          style={[styles.input, { color: colors.text, backgroundColor: colors.background, borderColor: colors.textSecondary }]}
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel="Translation text"
        />
        {note}
        <View style={styles.buttons}>
          <FilledButton label="Paste" icon={ClipboardPaste} variant="outline" onPress={() => void paste()} style={styles.button} />
          <FilledButton label="Save" disabled={busy !== null || text.trim() === ''} onPress={save} style={styles.button} />
        </View>
        <FilledButton label="Back" variant="outline" disabled={busy !== null} onPress={() => setView('main')} />
      </KeyboardAvoidingView>
    );
  }

  if (view === 'link') {
    return (
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.body}>
        <TextInput
          value={link}
          onChangeText={setLink}
          placeholder="https://…"
          placeholderTextColor={colors.textSecondary}
          style={[styles.field, { color: colors.text, backgroundColor: colors.background, borderColor: colors.textSecondary }]}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          accessibilityLabel="Page link"
        />
        {busy === 'save' ? <ActivityIndicator color={colors.indigo} accessibilityLabel="Fetching" /> : null}
        {note}
        <View style={styles.buttons}>
          <FilledButton label="Paste" icon={ClipboardPaste} variant="outline" onPress={() => void paste(setLink)} style={styles.button} />
          <FilledButton label="Save" disabled={busy !== null || link.trim() === ''} onPress={useLink} style={styles.button} />
        </View>
        <FilledButton label="Back" variant="outline" disabled={busy !== null} onPress={() => setView('main')} />
      </KeyboardAvoidingView>
    );
  }

  const open = () => {
    if (current?.url) void Linking.openURL(current.url).catch(() => undefined);
  };
  const translator = current && current.source === 'lyricstranslate' && current.title && current.title !== 'LyricsTranslate' ? current.title : null;
  const page = current && current.source === 'ccl' && current.title ? current.title : null;

  return (
    <View style={styles.body}>
      {current === undefined ? (
        <ActivityIndicator color={colors.indigo} accessibilityLabel="Loading" />
      ) : current ? (
        <Pressable
          onPress={current.url ? open : undefined}
          accessibilityRole={current.url ? 'link' : 'text'}
          style={({ pressed }) => ({ opacity: pressed && current.url ? PRESSED_OPACITY : 1 })}
        >
          {current.source === 'machine' ? (
            <Text style={[styles.current, { color: colors.text }]}>
              Machine translation <Text style={{ color: colors.amberText }}>✦</Text>
            </Text>
          ) : null}
          <Text style={[styles.current, { color: colors.text }]}>
            {current.stale ? `${SOURCE_NAME[current.source]} · out of date` : translationSummary(current)}
          </Text>
          {translator || page ? (
            <Text style={[styles.credit, { color: current.url ? colors.indigoText : colors.textSecondary }]} numberOfLines={2}>
              {translator ? `by ${translator}` : page}
            </Text>
          ) : null}
        </Pressable>
      ) : (
        <Text style={[styles.current, { color: colors.textSecondary }]}>No translation</Text>
      )}
      {busy === 'find' || (busy === 'pick' && view === 'main') ? (
        <View style={styles.finding} accessibilityLiveRegion="polite">
          <ActivityIndicator color={colors.indigo} accessibilityLabel="Finding" />
          <Text style={[styles.credit, { color: colors.textSecondary }]}>Finding…</Text>
        </View>
      ) : null}
      {note}
      <FilledButton label="Find" disabled={busy !== null} onPress={find} />
      <FilledButton label="Other versions" variant="outline" disabled={busy !== null} onPress={showVersions} />
      {!current && current !== undefined && machine !== 'unsupported' ? (
        <FilledButton label="Machine translation" variant="outline" disabled={busy !== null} onPress={() => pick({ source: 'machine' })} />
      ) : null}
      <FilledButton
        label="Paste a translation"
        variant="outline"
        disabled={busy !== null}
        onPress={() => {
          setMessage(null);
          setView('paste');
        }}
      />
      <FilledButton
        label="Paste a link"
        variant="outline"
        disabled={busy !== null}
        onPress={() => {
          setMessage(null);
          setView('link');
        }}
      />
      {current ? <FilledButton label="Remove" variant="outline" disabled={busy !== null} onPress={remove} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  body: {
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.sm,
  },
  current: {
    ...TextStyles.body,
    fontVariant: ['tabular-nums'],
  },
  credit: {
    ...TextStyles.rowDetail,
  },
  note: {
    ...TextStyles.rowDetail,
  },
  finding: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  input: {
    minHeight: 140,
    maxHeight: 220,
    padding: Spacing.ms,
    textAlignVertical: 'top',
    borderRadius: Radius.md,
    borderWidth: 1,
    fontFamily: Fonts.ui,
    fontSize: Type.body,
  },
  field: {
    minHeight: 48,
    paddingHorizontal: Spacing.ms,
    borderRadius: Radius.md,
    borderWidth: 1,
    fontFamily: Fonts.ui,
    fontSize: Type.body,
  },
  buttons: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  button: {
    flex: 1,
  },
});
