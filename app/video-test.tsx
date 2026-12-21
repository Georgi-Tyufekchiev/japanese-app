import * as Clipboard from 'expo-clipboard';
import { ClipboardPaste, Pause, Play, Volume2, VolumeX } from 'lucide-react-native';
import { useCallback, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Card } from '@/components/Card';
import { FilledButton } from '@/components/FilledButton';
import { SegmentedControl, type Segment } from '@/components/SegmentedControl';
import { DEFAULT_EMBED_STRATEGY, YouTubePlayer, type EmbedStrategy, type YouTubePlayerHandle } from '@/components/songs/YouTubePlayer';
import { Fonts, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { parseYouTubeId } from '@/utils/youtubeId';

const STRATEGIES: readonly Segment<EmbedStrategy>[] = [
  { key: 'html-youtube', label: 'YouTube' },
  { key: 'html-local', label: 'Local' },
  { key: 'nocookie', label: 'Nocookie' },
];

const SEEK_SEC = 10;

/** Where a video plays or doesn't, to find which embed strategy works on this phone (docs/songs.md 11.4, R3). */
export default function VideoTestScreen() {
  const { colors } = useTheme();
  const player = useRef<YouTubePlayerHandle>(null);
  const [text, setText] = useState('');
  const [strategy, setStrategy] = useState<EmbedStrategy>(DEFAULT_EMBED_STRATEGY);
  const [muted, setMuted] = useState(false);
  const [state, setState] = useState('none');
  const [timeMs, setTimeMs] = useState(0);
  const [duration, setDuration] = useState<number | null>(null);
  const [errorCode, setErrorCode] = useState<number | null>(null);

  const videoId = parseYouTubeId(text);

  // A new video or strategy loads a new page: the readout starts over.
  const reset = useCallback(() => {
    setState('none');
    setTimeMs(0);
    setDuration(null);
    setErrorCode(null);
    setMuted(false);
  }, []);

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
    ['State', state],
    ['Time', `${timeMs.toLocaleString()} ms`],
    ['Duration', duration == null ? '–' : `${duration.toLocaleString()} s`],
    ['Last error', errorCode == null ? 'none' : String(errorCode)],
  ];

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <Card title="Link">
        <View style={styles.linkRow}>
          <TextInput
            value={text}
            onChangeText={changeText}
            placeholder="YouTube link"
            placeholderTextColor={colors.textSecondary}
            style={[styles.input, { color: colors.text, backgroundColor: colors.background, borderColor: colors.border }]}
            autoCapitalize="none"
            autoCorrect={false}
            clearButtonMode="while-editing"
            accessibilityLabel="YouTube link"
          />
          <FilledButton label="Paste" icon={ClipboardPaste} variant="outline" size="small" onPress={() => void paste()} />
        </View>
        <Text style={[styles.note, { color: colors.textSecondary }]}>
          {text.trim() === '' ? 'No video' : videoId ? videoId : 'Not a YouTube link'}
        </Text>
      </Card>

      <SegmentedControl
        segments={STRATEGIES}
        selected={strategy}
        onSelect={(next) => {
          setStrategy(next);
          reset();
        }}
        accessibilityLabel="Embed strategy"
      />

      <View style={[styles.stage, { borderColor: colors.border }]}>
        {videoId ? (
          <YouTubePlayer
            ref={player}
            videoId={videoId}
            strategy={strategy}
            style={styles.player}
            onReady={() => setState('ready')}
            onTime={setTimeMs}
            onState={setState}
            onError={setErrorCode}
            onDuration={setDuration}
          />
        ) : null}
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

      <Card title="Readout">
        {readout.map(([label, value]) => (
          <View key={label} style={styles.infoRow}>
            <Text style={[styles.infoLabel, { color: colors.textSecondary }]}>{label}</Text>
            <Text style={[styles.infoValue, { color: colors.text }]}>{value}</Text>
          </View>
        ))}
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: Spacing.md,
    gap: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  input: {
    flex: 1,
    minHeight: 44,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    fontFamily: Fonts.ui,
    fontSize: Type.md,
  },
  note: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
  },
  stage: {
    aspectRatio: 16 / 9,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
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
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  infoLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
  },
  infoValue: {
    flexShrink: 1,
    textAlign: 'right',
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontVariant: ['tabular-nums'],
  },
});
