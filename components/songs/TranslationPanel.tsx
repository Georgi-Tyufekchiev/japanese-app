import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { ClipboardPaste } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { TranslationReviewPanel } from '@/components/songs/TranslationReviewPanel';
import { InfoButton } from '@/components/InfoButton';
import { ListRow } from '@/components/ListRow';
import { Fonts, PRESSED_OPACITY, Radius, Spacing, TextStyles, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { machineTranslationAvailability, type MachineAvailability } from '../../modules/kanji-translate/src';
import { checkSongHints, deleteSongHints, getSongHints, importSongHints, type SongHints } from '@/services/db/songHints';
import { canAskSong } from '@/services/db/songRequests';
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
import { canLink, useLinkStore } from '@/services/link';
import { pickHintFile } from '@/services/songHintFile';
import { getSyncSettings } from '@/services/sync';
import { getSongReviewEntries, refreshReviews, reviewPreview, useReviewVersion, type TranslationEntry } from '@/services/songReviews';
import { estimateReviews, getReviewConsent, requestReviews } from '@/services/translationReview';
import { askPc, cancelAsk, loadSongRequests, useSongRequests, type SongRequestView } from '@/services/songRequests';
import { isHumanTranslation } from '@/utils/learningEvidence';
import { LINK_PORT } from '@/utils/link';
import { HintFileError, type HintFile, type HintFileProblem } from '@/utils/songHints';
import { MAX_ASKED, type SongReason } from '@/utils/songWire';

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

const SOURCE_NAME = {
  lyricstranslate: 'LyricsTranslate',
  ccl: 'Color Coded Lyrics',
  paste: 'Pasted',
  machine: 'Apple',
} as const;

/** "LyricsTranslate · 46 / 56 lines" ("Apple · 46 / 56 lines" for a machine translation, which the sheet marks ✦). */
export function translationSummary(t: Pick<SongTranslation, 'source' | 'matched' | 'total'>): string {
  return `${SOURCE_NAME[t.source]} · ${t.matched} / ${t.total} lines`;
}

/** Why a PC file was not taken. */
const HINT_PROBLEM: Record<HintFileProblem | 'no-fit' | 'no-song', string> = {
  'not-hints': 'Not an Onigi Reader file',
  newer: 'Made by a newer Onigi Reader. Update KanjiApp',
  damaged: 'The file is damaged. Save it again on the PC',
  'too-large': 'The file is too large',
  'no-fit': 'This file is for other lyrics',
  'no-song': 'Song not found',
};

const BLOCKED: Partial<Record<SongReason, string>> = {
  off: 'Turn on the AI in Onigi Reader',
  ollama: 'Open Ollama on the PC',
  setup: 'Set up the AI in Onigi Reader',
  model: 'The PC has no AI model yet',
  offline: 'The PC is offline',
};

const FAILED: Partial<Record<SongReason, string>> = {
  lyrics: 'The PC has other lyrics for this song',
  'no-english': 'The AI gave no usable English',
  stopped: 'Stopped on the PC',
  storage: 'The PC’s storage is full',
};

/** Where an asked song stands, without the line count. */
function requestStatus({ state, reason }: SongRequestView): string {
  if (state === 'queued') return 'Next on the PC';
  if (state === 'running') return 'Translating on the PC';
  if (state === 'blocked') return (reason && BLOCKED[reason]) || 'Waiting for the PC';
  if (state === 'failed') return (reason && FAILED[reason]) || 'The PC couldn’t translate it';
  return 'Waiting for the PC';
}

/** In place of "Translate on the PC" while asked. */
function PcRequest({ request, onRetry, onCancel }: { request: SongRequestView; onRetry: () => void; onCancel: () => void }) {
  const { colors } = useTheme();
  const address = useLinkStore((s) => s.addresses[0]);
  const problem = request.state === 'blocked' || request.state === 'failed';
  const color = problem ? colors.amberText : colors.textSecondary;
  return (
    <>
      {/* 44 high, so the ?'s target stays off Cancel. */}
      <View style={[styles.finding, styles.request]}>
        {request.state === 'queued' || request.state === 'running' ? <ActivityIndicator color={colors.indigo} accessibilityLabel="Translating" /> : null}
        <View style={styles.status}>
          {/* The count is outside the live region: only a change of state is read out, not every line. */}
          <Text accessibilityLiveRegion="polite" style={[styles.statusText, { color }]}>
            {requestStatus(request)}
          </Text>
          {request.state === 'running' && request.total > 0 ? (
            <Text style={[styles.statusText, { color }]}>
              · {request.done} / {request.total}
            </Text>
          ) : null}
        </View>
        {request.state === 'waiting' ? (
          <InfoButton
            title="Translate on the PC"
            text={[
              'On the PC, open Chrome and Ollama, on the same Wi-Fi. Keep KanjiApp open.',
              `Once, in Onigi Reader: Study → Data → Link with KanjiApp, and type ${address ? `${address}:${LINK_PORT}` : 'the address from Settings → Sync & backups'}.`,
            ]}
          />
        ) : null}
      </View>
      {request.state === 'failed' ? <FilledButton label="Try again" variant="outline" onPress={onRetry} /> : null}
      <FilledButton label="Cancel" variant="outline" onPress={onCancel} />
    </>
  );
}

/** "Onigi Reader ✦ · 29 lines": the PC's AI English. */
function PcSummary({ count }: { count: number }) {
  const { colors } = useTheme();
  return (
    <Text style={[styles.current, { color: colors.text }]}>
      Onigi Reader <Text style={{ color: colors.amberText }}>✦</Text> · {count} {count === 1 ? 'line' : 'lines'}
    </Text>
  );
}

type Pane = 'main' | 'versions' | 'paste' | 'link' | 'pc' | 'review';
type Busy = 'find' | 'versions' | 'pick' | 'save' | 'pc' | null;

interface PanelProps {
  songId: number;
  /** The translation changed (found, pasted or removed): the list's EN tag follows. */
  onChanged: () => void;
}

/** The Translation sheet's body (docs/songs.md 14): the song's translation, and Find, Other versions, Paste, the PC, Remove. */
export function TranslationPanel({ songId, onChanged }: PanelProps) {
  const { colors } = useTheme();
  const [current, setCurrent] = useState<SongTranslation | null | undefined>(undefined);
  const [hints, setHints] = useState<SongHints | null>(null);
  /** A PC file that fits the song, shown before it is added. */
  const [pcFile, setPcFile] = useState<{
    file: HintFile;
    lines: number;
  } | null>(null);
  /** Whether the song has lyrics the PC could translate. */
  const [askable, setAskable] = useState(false);
  const request = useSongRequests((s) => s.songs.get(songId));
  const version = useSongRequests((s) => s.version);
  const reviewVersion = useReviewVersion();
  const seen = useRef(version);
  const [view, setView] = useState<Pane>('main');
  const [busy, setBusy] = useState<Busy>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [options, setOptions] = useState<TranslationOptions | null>(null);
  const [text, setText] = useState('');
  const [link, setLink] = useState('');
  // Apple's on-device translation: offered when the phone has it (or could have it) and no translation exists yet.
  const [machine, setMachine] = useState<MachineAvailability>('unsupported');
  const [reviewEntries, setReviewEntries] = useState<TranslationEntry[]>([]);
  const [privateReviews, setPrivateReviews] = useState(false);
  const [reviewBusy, setReviewBusy] = useState(false);
  const [reviewMessage, setReviewMessage] = useState('');
  const [reviewProgress, setReviewProgress] = useState(0);
  const [reviewPaused, setReviewPaused] = useState(false);
  const [disagreementsOnly, setDisagreementsOnly] = useState(false);
  const alive = useRef(true);
  const cancelReviewRef = useRef(false);

  useEffect(() => {
    alive.current = true;
    cancelReviewRef.current = false;
    return () => {
      alive.current = false;
      cancelReviewRef.current = true;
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

  /** The stored translation and the PC's English, read together: "No translation" never flashes beside the latter. */
  const read = useCallback(
    () => Promise.all([getSongTranslation(songId, { includeStale: true }).catch(() => null), getSongHints(songId).catch(() => null), canAskSong(songId).catch(() => false)]),
    [songId],
  );
  const reload = useCallback(async () => {
    const [row, pc, lyrics] = await read();
    if (!alive.current) return;
    setAskable(lyrics);
    setHints(pc);
    setCurrent(row);
  }, [read]);
  useEffect(() => {
    let active = true;
    void read().then(([row, pc, lyrics]) => {
      if (!active) return;
      setAskable(lyrics);
      setHints(pc);
      setCurrent(row);
    });
    return () => {
      active = false;
    };
    // `version`: the PC's English came in while the sheet was open.
  }, [read, version]);
  useEffect(() => {
    if (view !== 'review') return;
    let active = true;
    void getSongReviewEntries(songId)
      .then((rows) => { if (active) setReviewEntries(rows); })
      .catch(() => { if (active) setReviewMessage('Could not reload translations.'); });
    return () => { active = false; };
  }, [reviewVersion, songId, view]);
  useEffect(() => {
    if (version === seen.current) return;
    seen.current = version;
    if (useSongRequests.getState().arrived === songId) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }, [version, songId]);

  const finish = async (result: TranslationResult) => {
    // A human translation: the PC need not make one.
    if (result.status === 'ok') void loadSongRequests().catch(() => undefined);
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

  /** What a new one would take the place of: asked first. An out-of-date one is no loss. */
  const guarded = (title: string, button: string, go: () => void) => {
    if (busy) return;
    if (!current || current.stale) {
      go();
      return;
    }
    Alert.alert(title, current.source === 'paste' ? 'It replaces the text you pasted.' : 'It replaces the translation you have.', [
      { text: 'Cancel', style: 'cancel' },
      { text: button, onPress: go },
    ]);
  };
  const replace = (go: () => void) => guarded('Replace the translation?', 'Replace', go);

  const find = () => guarded('Find it again?', 'Find again', () => run('find', () => fetchTranslationForSong(songId)));
  const pick = (choice: TranslationChoice) => replace(() => run('pick', () => fetchTranslationForSong(songId, choice)));
  const save = () => replace(() => run('save', () => pasteTranslationForSong(songId, text)));
  const useLink = () => replace(() => run('save', () => linkTranslationForSong(songId, link)));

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

  const openPcFile = () => {
    if (busy) return;
    setBusy('pc');
    setMessage(null);
    pickHintFile()
      .then(async (file) => {
        const checked = file ? await checkSongHints(songId, file) : null;
        if (!alive.current) return;
        setBusy(null);
        if (!file || !checked) return;
        if (checked.status !== 'ok') {
          setMessage(HINT_PROBLEM[checked.status]);
          return;
        }
        setPcFile({ file, lines: checked.lines });
        setView('pc');
      })
      .catch((error: unknown) => {
        if (!alive.current) return;
        setBusy(null);
        setMessage(error instanceof HintFileError ? HINT_PROBLEM[error.code] : 'Could not read the file');
      });
  };

  const openReviews = async () => {
    setReviewMessage('');
    try {
      setPrivateReviews(await getReviewConsent());
      setView('review');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not load song lines');
    }
  };
  const preview = reviewPreview(reviewEntries, privateReviews);
  const startReviewBatch = async () => {
    const { targets } = preview;
    if (!targets.length || reviewBusy) return;
    try {
      const estimate = await estimateReviews(targets);
      const go = async () => {
        setReviewBusy(true);
        setReviewProgress(0);
        setReviewMessage('');
        try {
          const done = await requestReviews(targets, estimate.usd, {
            retryUnknown: estimate.retryUnknown,
            cancelled: () => cancelReviewRef.current || !alive.current,
            onProgress: () => setReviewProgress((n) => n + 1),
          });
          setReviewPaused(cancelReviewRef.current);
          const without = done?.noAnswer ? ` · ${done.noAnswer} with no verdict` : '';
          setReviewMessage(cancelReviewRef.current ? 'Paused. Completed reviews are saved and ready to reuse.' : `Review complete${without}`);
        } catch (e) {
          const cancelled = cancelReviewRef.current;
          setReviewPaused(cancelled);
          setReviewMessage(cancelled ? 'Paused. Completed reviews are saved and ready to reuse.' : e instanceof Error ? e.message : 'Review stopped');
        } finally {
          refreshReviews();
          setReviewBusy(false);
          cancelReviewRef.current = false;
        }
      };
      const consent = await getReviewConsent();
      if (!consent && targets.some((t) => t.source !== 'human')) {
        setReviewMessage('Enable translation review consent in AI settings before sending private or machine English.');
        return;
      }
      Alert.alert(
        estimate.retryUnknown ? 'Previous request may have been billed. Retry?' : 'Review song translations?',
        `${reviewEntries.length} occurrences · ${targets.length} distinct review targets\n${estimate.requests} requests · maximum $${(Math.ceil(estimate.usd * 100) / 100).toFixed(2)}\n\nLyrics, context, English and available explanations are sent to the configured AI provider.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: estimate.retryUnknown ? 'Approve retry' : 'Review',
            onPress: () => {
              void go();
            },
          },
        ],
      );
    } catch (e) {
      setReviewMessage(e instanceof Error ? e.message : 'Could not estimate review');
    }
  };

  if (view === 'review') {
    const counted: Record<'accurate' | 'awkward' | 'incorrect' | 'ambiguous', number> = { accurate: 0, awkward: 0, incorrect: 0, ambiguous: 0 };
    for (const e of reviewEntries) if (e.review) counted[e.review.verdict] += 1;
    const visibleEntries = disagreementsOnly ? reviewEntries.filter((e) => e.review && e.review.verdict !== 'accurate' && e.decision?.dismissed !== e.target?.basis) : reviewEntries;
    return (
      <ScrollView keyboardShouldPersistTaps="handled" style={styles.scroll} contentContainerStyle={styles.body}>
        <FilledButton label="Back to translation" variant="outline" size="small" disabled={reviewBusy} onPress={() => setView('main')} />
        <Text style={[styles.current, { color: colors.text }]}>Review translations</Text>
        <Text style={[styles.credit, { color: colors.textSecondary }]}>
          {reviewEntries.length} occurrences · {preview.targets.length} new reviews · {preview.cached} cached
        </Text>
        <Text style={[styles.credit, { color: colors.textSecondary }]}>
          {preview.protectedCount} kept or edited · {preview.missing} without English
          {preview.skipped ? ` · ${preview.skipped} private lines skipped (AI help)` : ''}
        </Text>
        <Text style={[styles.credit, { color: colors.textSecondary }]}>
          Accurate {counted.accurate} · Awkward {counted.awkward} · Incorrect {counted.incorrect} · Ambiguous {counted.ambiguous}
        </Text>
        <FilledButton label={disagreementsOnly ? 'Show all lines' : 'Show disagreements'} variant="outline" onPress={() => setDisagreementsOnly((v) => !v)} />
        <FilledButton
          label={reviewBusy ? `Reviewing ${reviewProgress}…` : reviewPaused ? 'Resume remaining reviews' : 'Review eligible translations'}
          disabled={reviewBusy || preview.targets.length === 0}
          onPress={() => void startReviewBatch()}
        />
        {reviewBusy ? (
          <FilledButton
            label="Pause after current request"
            variant="outline"
            onPress={() => {
              cancelReviewRef.current = true;
            }}
          />
        ) : null}
        {reviewMessage ? (
          <Text accessibilityLiveRegion="polite" style={[styles.note, { color: colors.textSecondary }]}>
            {reviewMessage}
          </Text>
        ) : null}
        {visibleEntries.map((entry) => (
          <View key={entry.key} style={{ gap: Spacing.xs }}>
            <Text style={[styles.credit, { color: colors.textSecondary }]}>
              {entry.title} · {Math.floor(entry.startMs / 1000)}s
              {entry.target && (preview.repeats.get(entry.target.fingerprint) ?? 0) > 1
                ? ` · ${(preview.repeats.get(entry.target.fingerprint) ?? 0)} occurrences share review`
                : ''}
            </Text>
            <Text selectable style={[styles.current, { color: colors.text }]}>
              {entry.text}
              {entry.english ? `\n${entry.english}` : ''}
            </Text>
            <TranslationReviewPanel entry={entry} />
          </View>
        ))}
        <FilledButton label="Back" variant="outline" disabled={reviewBusy} onPress={() => setView('main')} />
      </ScrollView>
    );
  }

  const addPcFile = () => {
    if (busy || !pcFile) return;
    setBusy('pc');
    setMessage(null);
    importSongHints(songId, pcFile.file)
      .then(async (result) => {
        if (!alive.current) return;
        setBusy(null);
        if (result.status !== 'ok') {
          setMessage(HINT_PROBLEM[result.status]);
          return;
        }
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        setView('main');
        // The English is here: nothing left to ask the PC for.
        if (request) await cancelAsk(songId).catch(() => undefined);
        await reload();
        onChanged();
      })
      .catch(() => {
        if (!alive.current) return;
        setBusy(null);
        setMessage('Could not save it');
      });
  };

  const forgetPc = () => {
    deleteSongHints(songId)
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

  const removePc = () => {
    if (busy) return;
    Alert.alert('Remove PC English?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: forgetPc },
    ]);
  };

  const askNow = () => {
    setMessage(null);
    askPc(songId)
      .then((result) => {
        if (!alive.current || result === 'ok') return;
        setMessage(result === 'full' ? `${MAX_ASKED} songs are already waiting` : 'No lyrics to translate');
      })
      .catch(() => {
        if (alive.current) setMessage('Could not ask the PC');
      });
  };

  /** The link is the whole sync with the PC, not only this song: turning it on is asked for. */
  const ask = () => {
    getSyncSettings()
      .then(({ linkEnabled }) => {
        if (!alive.current) return;
        if (linkEnabled) {
          askNow();
          return;
        }
        Alert.alert('Turn on sync with your PC?', 'It also syncs your study data with Onigi Reader, until you turn it off in Settings.', [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Open a PC file', onPress: openPcFile },
          { text: 'Turn on', onPress: askNow },
        ]);
      })
      .catch(() => {
        if (alive.current) setMessage('Could not ask the PC');
      });
  };

  /** With a translation here (the machine's, or out of date) this asks the PC to do it over. */
  const askAgain = () => {
    if (!current) {
      ask();
      return;
    }
    Alert.alert('Ask the PC again?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Ask', onPress: ask },
    ]);
  };

  const cancel = () => {
    cancelAsk(songId).catch(() => {
      if (alive.current) setMessage('Could not cancel it');
    });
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
            choice: {
              source: 'lyricstranslate',
              ref: o.ref,
            } as TranslationChoice,
          })),
          ...options.ccl.map((o) => ({
            key: `ccl${o.ref}`,
            label: `Color Coded Lyrics: ${o.label}`,
            choice: { source: 'ccl', ref: o.ref } as TranslationChoice,
          })),
        ]
      : [];
    return (
      <View style={styles.body}>
        {busy === 'versions' ? <ActivityIndicator color={colors.indigo} accessibilityLabel="Loading" /> : null}
        {options && rows.length === 0 ? <Text style={[styles.note, { color: colors.textSecondary }]}>No other versions found</Text> : null}
        {rows.length > 0 ? (
          <View>
            {rows.map((row, n) => (
              <ListRow key={row.key} title={row.label} onPress={() => pick(row.choice)} disabled={busy !== null} chevron={false} last={n === rows.length - 1} />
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
          style={[
            styles.input,
            {
              color: colors.text,
              backgroundColor: colors.background,
              borderColor: colors.textSecondary,
            },
          ]}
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
          style={[
            styles.field,
            {
              color: colors.text,
              backgroundColor: colors.background,
              borderColor: colors.textSecondary,
            },
          ]}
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

  if (view === 'pc' && pcFile) {
    return (
      <View style={styles.body}>
        <PcSummary count={pcFile.lines} />
        <Text style={[styles.credit, { color: colors.textSecondary }]}>{pcFile.file.profile.model}</Text>
        {current && !current.stale && isHumanTranslation(current) ? (
          <Text style={[styles.note, { color: colors.textSecondary }]}>The translation stays. This fills the cards it doesn’t fully cover</Text>
        ) : null}
        {note}
        <FilledButton label="Add" disabled={busy !== null} onPress={addPcFile} />
        <FilledButton
          label="Back"
          variant="outline"
          disabled={busy !== null}
          onPress={() => {
            setMessage(null);
            setView('main');
          }}
        />
      </View>
    );
  }

  const open = () => {
    if (current?.url) void Linking.openURL(current.url).catch(() => undefined);
  };
  const translator = current && current.source === 'lyricstranslate' && current.title && current.title !== 'LyricsTranslate' ? current.title : null;
  const page = current && current.source === 'ccl' && current.title ? current.title : null;

  // Scrolls: with every button and a long message it can pass the sheet's height on a small phone.
  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
      {current === undefined ? (
        <ActivityIndicator color={colors.indigo} accessibilityLabel="Loading" />
      ) : current ? (
        <Pressable
          onPress={current.url ? open : undefined}
          accessibilityRole={current.url ? 'link' : 'text'}
          style={({ pressed }) => ({
            opacity: pressed && current.url ? PRESSED_OPACITY : 1,
          })}
        >
          {current.source === 'machine' ? (
            <Text style={[styles.current, { color: colors.text }]}>
              Machine translation <Text style={{ color: colors.amberText }}>✦</Text>
            </Text>
          ) : null}
          <Text style={[styles.current, { color: colors.text }]}>{current.stale ? `${SOURCE_NAME[current.source]} · out of date` : translationSummary(current)}</Text>
          {translator || page ? (
            <Text
              style={[
                styles.credit,
                {
                  color: current.url ? colors.indigoText : colors.textSecondary,
                },
              ]}
              numberOfLines={2}
            >
              {translator ? `by ${translator}` : page}
            </Text>
          ) : null}
        </Pressable>
      ) : hints ? null : (
        <Text style={[styles.current, { color: colors.textSecondary }]}>No translation</Text>
      )}
      {current !== undefined && hints ? <PcSummary count={hints.count} /> : null}
      {busy === 'find' || (busy === 'pick' && view === 'main') ? (
        <View style={styles.finding} accessibilityLiveRegion="polite">
          <ActivityIndicator color={colors.indigo} accessibilityLabel="Finding" />
          <Text style={[styles.credit, { color: colors.textSecondary }]}>Finding…</Text>
        </View>
      ) : null}
      {note}
      <FilledButton label="Review translations" variant="outline" disabled={busy !== null} onPress={() => void openReviews()} />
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
      {request ? (
        <PcRequest request={request} onRetry={askAgain} onCancel={cancel} />
      ) : canLink && askable && !hints && current !== undefined && (!current || current.stale || !isHumanTranslation(current)) ? (
        <FilledButton label="Translate on the PC" variant="outline" disabled={busy !== null} onPress={askAgain} />
      ) : null}
      <FilledButton label="Open a PC file" variant="outline" disabled={busy !== null} onPress={openPcFile} />
      {hints ? <FilledButton label="Remove PC English" variant="outline" disabled={busy !== null} onPress={removePc} /> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flexGrow: 0,
  },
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
  request: {
    minHeight: 44,
  },
  status: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: Spacing.xs,
  },
  statusText: {
    ...TextStyles.rowDetail,
    flexShrink: 1,
    fontVariant: ['tabular-nums'],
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
