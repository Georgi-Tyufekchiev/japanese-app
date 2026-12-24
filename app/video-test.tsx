import * as Clipboard from 'expo-clipboard';
import { ClipboardPaste, Pause, Play, Volume2, VolumeX } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { FilterChip } from '@/components/FilterSheet';
import { ListRow } from '@/components/ListRow';
import { SectionTitle } from '@/components/SectionTitle';
import { DEFAULT_EMBED_STRATEGY, YouTubePlayer, type EmbedStrategy, type YouTubePlayerHandle } from '@/components/songs/YouTubePlayer';
import { EmptyView } from '@/components/StateView';
import { Radius, Spacing, TextStyles, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { getVideoStrategy, setVideoStrategy } from '@/services/db/deviceState';
import { formatTrial, judgeTrial, TRIAL_MS, TRIAL_SEEK_SEC, type TrialResult } from '@/utils/videoTrial';
import { availableStrategies } from '@/utils/youtubeBridge';
import { parseYouTubeId } from '@/utils/youtubeId';

const SEEK_SEC = 10;

/** Where a video plays or doesn't, to find which embed strategy works on this phone (docs/songs.md 11.4, R3). */
export default function VideoTestScreen() {
  const { colors } = useTheme();
  const player = useRef<YouTubePlayerHandle>(null);
  const [text, setText] = useState('');
  const [focused, setFocused] = useState(false);
  const [strategy, setStrategy] = useState<EmbedStrategy>(DEFAULT_EMBED_STRATEGY);
  const [muted, setMuted] = useState(false);
  const [state, setState] = useState('none');
  const [timeMs, setTimeMs] = useState(0);
  const [duration, setDuration] = useState<number | null>(null);
  const [error, setError] = useState<{ code: number; text?: string } | null>(null);
  const [readyMs, setReadyMs] = useState<number | null>(null);
  const [page, setPage] = useState('–');
  const [stored, setStored] = useState<EmbedStrategy | null>(null);
  // Try all: the strategy being tried (an index into the list), and what the finished ones did.
  const [trying, setTrying] = useState<number | null>(null);
  const [run, setRun] = useState(0);
  const [results, setResults] = useState<TrialResult[]>([]);
  const loadedAt = useRef(0); // when the page was last (re)loaded; set by reset()
  const trial = useRef<{ samples: number[]; error: { code: number; text?: string } | null; ready: boolean }>({
    samples: [],
    error: null,
    ready: false,
  });
  const all = availableStrategies();
  const shown: EmbedStrategy = trying === null ? strategy : all[trying];

  useEffect(() => {
    let alive = true;
    Promise.resolve()
      .then(() => getVideoStrategy())
      .then(
        (found) => alive && setStored(found),
        () => undefined,
      );
    return () => {
      alive = false;
    };
  }, []);

  const videoId = parseYouTubeId(text);

  // A new video or strategy loads a new page: the readout starts over.
  const reset = useCallback(() => {
    setState('none');
    setTimeMs(0);
    setDuration(null);
    setError(null);
    setReadyMs(null);
    setPage('–');
    setMuted(false);
    loadedAt.current = Date.now();
  }, []);

  // Each strategy of Try all: seek, play, wait, judge, next.
  useEffect(() => {
    if (trying === null) return;
    trial.current = { samples: [], error: null, ready: false };
    player.current?.seek(TRIAL_SEEK_SEC);
    player.current?.play();
    const timer = setTimeout(() => {
      const result = judgeTrial({ strategy: all[trying], ...trial.current });
      setResults((done) => [...done, result]);
      reset();
      setTrying(trying + 1 < all.length ? trying + 1 : null);
    }, TRIAL_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trying, reset]);

  const tryAll = () => {
    setResults([]);
    reset();
    setRun((n) => n + 1); // a fresh page for the first one too
    setTrying(0);
  };

  const saveChoice = async () => {
    await setVideoStrategy(strategy).catch(() => undefined);
    setStored(strategy);
  };

  const changeText = useCallback(
    (next: string) => {
      setText(next);
      reset();
    },
    [reset],
  );

  const paste = useCallback(async () => {
    const clip = await Clipboard.getStringAsync();
    changeText(clip.trim());
  }, [changeText]);

  const readout: [string, string][] = [
    ['Ready', readyMs == null ? 'no' : `yes, ${readyMs.toLocaleString()} ms after load`],
    ['State', state],
    ['Time', `${timeMs.toLocaleString()} ms`],
    ['Duration', duration == null ? '–' : `${duration.toLocaleString()} s`],
    ['Last error', error == null ? 'none' : `${error.code}${error.text ? ` ${error.text}` : ''}`],
    ['Page', page],
  ];

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.group}>
        <SectionTitle>Link</SectionTitle>
        <View style={styles.linkRow}>
          <TextInput
            value={text}
            onChangeText={changeText}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder="YouTube link"
            placeholderTextColor={colors.textSecondary}
            style={[
              styles.input,
              { color: colors.text, backgroundColor: colors.surface, borderColor: colors.textSecondary },
              focused && [styles.focused, { borderColor: colors.indigo }],
            ]}
            autoCapitalize="none"
            autoCorrect={false}
            clearButtonMode="while-editing"
            accessibilityLabel="YouTube link"
          />
          <FilledButton label="Paste" icon={ClipboardPaste} variant="outline" size="small" onPress={() => void paste()} />
        </View>
        {videoId ? <Text style={[styles.note, { color: colors.textSecondary }]}>{videoId}</Text> : null}
      </View>

      <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Embed strategy">
        {all.map((key) => (
          <FilterChip
            key={key}
            label={key}
            accessibilityLabel={key}
            selected={key === shown}
            disabled={trying !== null}
            onPress={() => {
              setStrategy(key);
              reset();
            }}
          />
        ))}
      </View>

      <View style={styles.stage}>
        {videoId ? (
          <YouTubePlayer
            key={`${shown}-${run}`}
            ref={player}
            videoId={videoId}
            strategy={shown}
            style={styles.player}
            onReady={() => {
              setState('ready');
              setReadyMs(Date.now() - loadedAt.current);
              trial.current.ready = true;
            }}
            onTime={(ms) => {
              setTimeMs(ms);
              trial.current.samples.push(ms);
            }}
            onState={setState}
            onError={(code, text) => {
              setError({ code, text });
              trial.current.error = { code, text };
            }}
            onDuration={setDuration}
            onPage={setPage}
          />
        ) : (
          <EmptyView text={text.trim() === '' ? 'No video' : 'Not a YouTube link'} />
        )}
      </View>

      <View style={styles.buttons}>
        <FilledButton label="Play" icon={Play} disabled={!videoId} onPress={() => player.current?.play()} style={styles.button} />
        <FilledButton
          label="Pause"
          icon={Pause}
          variant="outline"
          disabled={!videoId}
          onPress={() => player.current?.pause()}
          style={styles.button}
        />
      </View>
      <View style={styles.buttons}>
        <FilledButton
          label={`−${SEEK_SEC} s`}
          variant="outline"
          disabled={!videoId}
          onPress={() => player.current?.seek(Math.max(0, timeMs / 1000 - SEEK_SEC))}
          style={styles.button}
        />
        <FilledButton
          label={`+${SEEK_SEC} s`}
          variant="outline"
          disabled={!videoId}
          onPress={() => player.current?.seek(timeMs / 1000 + SEEK_SEC)}
          style={styles.button}
        />
        <FilledButton
          label={muted ? 'Unmute' : 'Mute'}
          icon={muted ? Volume2 : VolumeX}
          variant="outline"
          disabled={!videoId}
          onPress={() => {
            if (muted) player.current?.unmute();
            else player.current?.mute();
            setMuted(!muted);
          }}
          style={styles.button}
        />
      </View>

      <View style={styles.buttons}>
        <FilledButton label="Try all" variant="outline" disabled={!videoId || trying !== null} onPress={tryAll} style={styles.button} />
        <FilledButton
          label="Use this one"
          variant="outline"
          disabled={trying !== null || stored === strategy}
          onPress={() => void saveChoice()}
          style={styles.button}
        />
      </View>
      <Text style={[styles.note, { color: colors.textSecondary }]}>
        {`Reels and the gap game use: ${stored ?? DEFAULT_EMBED_STRATEGY}`}
      </Text>

      {trying !== null || results.length > 0 ? (
        <View>
          <SectionTitle>Results</SectionTitle>
          {results.map((r) => (
            <ListRow
              key={r.strategy}
              title={formatTrial(r)}
              titleNode={<Text style={[styles.result, { color: r.ok ? colors.sageText : colors.text }]}>{formatTrial(r)}</Text>}
            />
          ))}
          {trying !== null ? (
            <Text style={[styles.note, styles.trying, { color: colors.textSecondary }]}>{`${all[trying]}: trying…`}</Text>
          ) : null}
        </View>
      ) : null}

      <View>
        <SectionTitle>Readout</SectionTitle>
        {readout.map(([label, value], n) => (
          <ListRow key={label} title={label} detail={value} last={n === readout.length - 1} />
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: Spacing.md,
    gap: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  group: {
    gap: Spacing.sm,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: 1,
    ...TextStyles.body,
    fontSize: Type.body,
  },
  focused: {
    borderWidth: 2,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  result: {
    ...TextStyles.rowTitle,
    fontVariant: ['tabular-nums'],
  },
  note: {
    ...TextStyles.rowDetail,
  },
  trying: {
    paddingTop: Spacing.sm,
  },
  stage: {
    aspectRatio: 16 / 9,
    borderRadius: Radius.md,
    overflow: 'hidden',
  },
  player: {
    flex: 1,
  },
  buttons: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  button: {
    flex: 1,
    paddingHorizontal: Spacing.sm,
  },
});
