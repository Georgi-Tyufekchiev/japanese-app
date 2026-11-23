import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Volume2, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FilledButton } from '@/components/FilledButton';
import { RubyText } from '@/components/RubyText';
import { RubyWord } from '@/components/RubyWord';
import { SectionTitle } from '@/components/SectionTitle';
import { VoiceButton } from '@/components/VoiceButton';
import { Fonts, IconSize, MaxScale, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';
import { useRepeatAfterMe, type RepeatAfterMe, type RepeatPhase } from '@/hooks/useRepeatAfterMe';
import { useTheme } from '@/hooks/useTheme';
import { getRepeatSet } from '@/services/db/speak';
import { voiceAvailability } from '@/services/voice';
import { parseSpeakSetKey, repeatProgress, type RepeatItem, type RepeatTake } from '@/utils/repeatAfterMe';

/**
 * Repeat after me (docs/speaking.md 4.1), a full screen like a session: hands-free through a set, one word (then its
 * example line) or saved line at a time; the model, your take, your take played back, the next. Pause, Skip and End;
 * at the end every take can be played again. Nothing is kept after leaving, nothing is graded or logged.
 */

const CAN_RECORD = voiceAvailability().record;
const KEEP_AWAKE_TAG = 'repeat-after-me';

const STATUS: Partial<Record<RepeatPhase, string>> = {
  model: 'Listen',
  listening: 'Your turn',
  mine: 'Yours',
  paused: 'Paused',
};

export default function RepeatAfterMeScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { set: setKey } = useLocalSearchParams<{ set?: string }>();
  const [set, setSet] = useState<{ title: string; items: RepeatItem[] } | null | undefined>(undefined);

  useEffect(() => {
    const ref = parseSpeakSetKey(setKey);
    if (!ref) return;
    let active = true;
    getRepeatSet(ref)
      .then((found) => {
        if (active) setSet(found);
      })
      .catch(() => {
        if (active) setSet(null);
      });
    return () => {
      active = false;
    };
  }, [setKey]);

  const close = () => router.back();
  const frame = [styles.screen, { backgroundColor: colors.background, paddingTop: insets.top, paddingBottom: insets.bottom + Spacing.sm }];

  if (set === undefined && parseSpeakSetKey(setKey) !== null) {
    return (
      <View style={[frame, styles.centred]}>
        <Stack.Screen options={{ headerShown: false }} />
        <ActivityIndicator color={colors.indigo} />
      </View>
    );
  }
  if (!set || set.items.length === 0 || !CAN_RECORD) {
    return (
      <View style={frame}>
        <Stack.Screen options={{ headerShown: false }} />
        <Header title={set?.title ?? ''} progress={null} onEnd={close} endLabel="Close" />
        <View style={styles.centred}>
          <Text style={[styles.empty, { color: colors.textSecondary }]}>
            {!CAN_RECORD ? 'Recording needs the installed app.' : !set ? 'This set is gone.' : 'Nothing to say in this set yet.'}
          </Text>
        </View>
      </View>
    );
  }
  return <Repeat title={set.title} items={set.items} frame={frame} onClose={close} />;
}

function Repeat({ title, items, frame, onClose }: { title: string; items: RepeatItem[]; frame: StyleProp<ViewStyle>; onClose: () => void }) {
  const repeat = useRepeatAfterMe(items);
  const running = repeat.phase !== 'done' && repeat.phase !== 'paused';

  // Hands-free: the screen stays on while the set plays (no background audio).
  useEffect(() => {
    if (!running) return;
    void activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => undefined);
    return () => {
      void deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => undefined);
    };
  }, [running]);

  if (repeat.phase === 'done') return <End title={title} repeat={repeat} frame={frame} onClose={onClose} />;
  return (
    <View style={frame}>
      <Stack.Screen options={{ headerShown: false }} />
      <Header
        title={title}
        progress={repeatProgress(repeat.cursor.index, items.length)}
        // With no take yet there is nothing to play back: End just leaves.
        onEnd={repeat.takes.length > 0 ? repeat.finish : onClose}
        endLabel="End"
      />
      <Prompt item={items[repeat.cursor.index]} repeat={repeat} />
      <Controls repeat={repeat} />
    </View>
  );
}

function Header({ title, progress, onEnd, endLabel }: { title: string; progress: string | null; onEnd: () => void; endLabel: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.header}>
      <Pressable
        onPress={onEnd}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel={endLabel}
        style={({ pressed }) => [styles.headerButton, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
      >
        <X color={colors.textSecondary} size={IconSize.lg} />
      </Pressable>
      <Text numberOfLines={1} maxFontSizeMultiplier={MaxScale.label} style={[styles.headerTitle, { color: colors.textSecondary }]}>
        {progress ? `${title} · ${progress}` : title}
      </Text>
      <View style={styles.headerButton} />
    </View>
  );
}

/** The word, then its line on the line's turn; or the saved line. */
function Prompt({ item, repeat }: { item: RepeatItem; repeat: RepeatAfterMe }) {
  const { colors } = useTheme();
  const line = repeat.cursor.part === 'line' ? repeat.line : null;
  return (
    <ScrollView contentContainerStyle={styles.prompt} showsVerticalScrollIndicator={false}>
      {item.kind === 'word' ? (
        <View style={styles.word} accessible accessibilityLabel={`${item.spoken}, ${item.meaning}`}>
          <RubyWord segments={item.segments} conjugation={item.conjugation} fontSize={Type.display} maxFontSizeMultiplier={MaxScale.display} />
          <Text style={[styles.meaning, { color: colors.textSecondary }]} numberOfLines={2}>
            {item.meaning}
          </Text>
        </View>
      ) : null}
      {/* Below the word, which stays where it is when its line appears. */}
      {line ? (
        <View style={styles.line} accessible accessibilityLabel={line.text}>
          <RubyText segments={line.segments} fontSize={item.kind === 'word' ? Type.lg : Type.xl} />
        </View>
      ) : null}
    </ScrollView>
  );
}

function Controls({ repeat }: { repeat: RepeatAfterMe }) {
  const { colors } = useTheme();
  const paused = repeat.phase === 'paused';
  const status = repeat.note ?? STATUS[repeat.phase] ?? ' ';
  return (
    <View style={styles.controls}>
      {/* One line kept for the status, so nothing moves when it changes. */}
      <Text
        accessibilityLiveRegion="polite"
        maxFontSizeMultiplier={MaxScale.label}
        style={[styles.status, { color: colors.textSecondary }]}
      >
        {status}
      </Text>
      <View style={styles.bar}>
        <View style={[styles.side, styles.left]}>
          <TextAction label={paused ? 'Resume' : 'Pause'} disabled={repeat.phase === 'working'} onPress={paused ? repeat.resume : repeat.pause} />
        </View>
        <VoiceButton state={repeat.voice} onStart={repeat.record} onStop={repeat.stop} result={repeat.note} />
        <View style={styles.side}>
          <TextAction label="Skip" disabled={repeat.phase === 'working'} onPress={repeat.skip} />
        </View>
      </View>
    </View>
  );
}

/** The end: every take, to play again. */
function End({ title, repeat, frame, onClose }: { title: string; repeat: RepeatAfterMe; frame: StyleProp<ViewStyle>; onClose: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={frame}>
      <Stack.Screen options={{ headerShown: false }} />
      <Header title={title} progress={null} onEnd={onClose} endLabel="Close" />
      <ScrollView contentContainerStyle={styles.endContent}>
        {repeat.takes.length === 0 ? (
          <Text style={[styles.empty, { color: colors.textSecondary }]}>No takes this time.</Text>
        ) : (
          <>
            <SectionTitle>Your takes</SectionTitle>
            <View style={[styles.group, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              {repeat.takes.map((take, index) => (
                <TakeRow key={take.key} take={take} first={index === 0} repeat={repeat} />
              ))}
            </View>
          </>
        )}
      </ScrollView>
      <View style={styles.endBar}>
        <FilledButton label="Done" onPress={onClose} />
      </View>
    </View>
  );
}

function TakeRow({ take, first, repeat }: { take: RepeatTake; first: boolean; repeat: RepeatAfterMe }) {
  const { colors } = useTheme();
  const text = take.text;
  const playing = repeat.playing === take.key;
  return (
    <Pressable
      onPress={() => repeat.playTake(take)}
      accessibilityRole="button"
      accessibilityLabel={`Play your take, ${text}`}
      accessibilityState={{ busy: playing }}
      style={({ pressed }) => [
        styles.takeRow,
        !first && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
        { opacity: pressed ? PRESSED_OPACITY : 1 },
      ]}
    >
      <Volume2 color={playing ? colors.indigo : colors.textSecondary} size={IconSize.md} />
      <Text numberOfLines={2} style={[take.part === 'word' ? styles.takeWord : styles.takeLine, { color: colors.text }]}>
        {text}
      </Text>
    </Pressable>
  );
}

function TextAction({ label, disabled, onPress }: { label: string; disabled: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [styles.action, { opacity: disabled ? 0.45 : pressed ? PRESSED_OPACITY : 1 }]}
    >
      <Text style={[styles.actionLabel, { color: colors.indigoText }]} maxFontSizeMultiplier={MaxScale.label}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  centred: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.md,
  },
  empty: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    lineHeight: 21,
    textAlign: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    minHeight: 44,
  },
  headerButton: {
    width: 44,
    height: 44,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 18,
    fontVariant: ['tabular-nums'],
  },
  prompt: {
    alignItems: 'center',
    padding: Spacing.md,
    paddingTop: Spacing.xl,
    gap: Spacing.xl,
  },
  word: {
    alignItems: 'center',
    gap: Spacing.sm,
  },
  meaning: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    lineHeight: 21,
    textAlign: 'center',
  },
  // About 70 characters a line on the iPad.
  line: {
    alignSelf: 'stretch',
    alignItems: 'center',
    maxWidth: 560,
  },
  controls: {
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
  },
  status: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 18,
    textAlign: 'center',
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  side: {
    flex: 1,
    alignItems: 'flex-start',
  },
  left: {
    alignItems: 'flex-end',
  },
  action: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: Spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    lineHeight: 21,
  },
  endContent: {
    padding: Spacing.md,
    gap: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  group: {
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  takeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    minHeight: 56,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
  },
  takeWord: {
    flex: 1,
    fontFamily: Fonts.kanji,
    fontSize: Type.lg,
    lineHeight: 25,
  },
  takeLine: {
    flex: 1,
    fontFamily: Fonts.ui,
    fontSize: Type.md,
    lineHeight: 21,
  },
  endBar: {
    paddingHorizontal: Spacing.md,
  },
});
