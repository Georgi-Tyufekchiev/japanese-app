import { Mic } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { BottomSheet } from '@/components/BottomSheet';
import { RubyText } from '@/components/RubyText';
import { VoiceButton } from '@/components/VoiceButton';
import { VoiceLines } from '@/components/VoiceLines';
import { Fonts, IconSize, MaxScale, PRESSED_OPACITY, Spacing, Type } from '@/constants/theme';
import { useSayIt } from '@/hooks/useSayIt';
import { useTheme } from '@/hooks/useTheme';
import { voiceAvailability } from '@/services/voice';
import type { FuriganaSegment } from '@/types/kanji';
import { voiceLinesLabel } from '@/utils/voiceLines';

/**
 * Say it (docs/speaking.md 4.1, 5.3): shadowing without a score. A quiet mic beside a speaker opens a sheet where the
 * model plays, the learner speaks, and the two loudness lines show the rhythm side by side; ▷ Model, ▷ Mine, Again,
 * Slower. Nothing is graded, logged or kept. Without recording (tests, builds without the native module) the mic is
 * not there at all.
 */

const CAN_RECORD = voiceAvailability().record;

interface SayItTarget {
  /** What the voice says (kana for a word, the text for a line). */
  spoken: string;
  /** The headword or line as shown, with furigana. */
  segments: FuriganaSegment[];
  /** A line rather than a word: a smaller headword that wraps. */
  line?: boolean;
}

interface SayItButtonProps extends SayItTarget {
  /** The mic's size, matching the speaker beside it. */
  size?: number;
  /** A square button of this size (44 in rows of buttons), as `AudioButton`'s `box`. */
  box?: number;
  /** VoiceOver label; defaults to "Say it". */
  label?: string;
}

/** The mic that opens Say it; renders nothing when this build can't record. */
export function SayItButton({ spoken, segments, line = false, size = IconSize.md, box, label }: SayItButtonProps) {
  const { colors } = useTheme();
  // The sheet stays mounted while it slides away, then goes (and its files with it).
  const [mounted, setMounted] = useState(false);
  const [visible, setVisible] = useState(false);
  if (!CAN_RECORD || !spoken.trim()) return null;
  return (
    <>
      <Pressable
        onPress={() => {
          setMounted(true);
          setVisible(true);
        }}
        hitSlop={box ? 0 : 10}
        accessibilityRole="button"
        accessibilityLabel={label ?? 'Say it'}
        style={({ pressed }) => [
          styles.mic,
          box ? { width: box, height: box, padding: 0, alignItems: 'center', justifyContent: 'center' } : null,
          { opacity: pressed ? PRESSED_OPACITY : 1 },
        ]}
      >
        <Mic color={colors.indigo} size={size} />
      </Pressable>
      {mounted ? (
        <SayItSheet
          spoken={spoken}
          segments={segments}
          line={line}
          visible={visible}
          onClose={() => setVisible(false)}
          onDismiss={() => setMounted(false)}
        />
      ) : null}
    </>
  );
}

interface SayItSheetProps extends SayItTarget {
  visible: boolean;
  onClose: () => void;
  onDismiss: () => void;
}

/** The Say it sheet itself; mount it only while it is open, since the model plays when it mounts. */
export function SayItSheet({ spoken, segments, line = false, visible, onClose, onDismiss }: SayItSheetProps) {
  const { colors } = useTheme();
  const sayIt = useSayIt(spoken);
  const busy = sayIt.phase === 'listening' || sayIt.phase === 'working';
  const modelMs = sayIt.model?.loudness?.durationMs ?? null;
  const mineMs = sayIt.mine?.loudness?.durationMs ?? null;

  const close = () => {
    // Silence at once; the files go when the sheet has gone.
    sayIt.end();
    onClose();
  };

  return (
    <BottomSheet visible={visible} title="Say it" onClose={close} onDismiss={onDismiss}>
      <View style={styles.body}>
        <RubyText segments={segments} fontSize={line ? Type.xl : Type.xxl} style={line ? null : styles.word} />
        <VoiceLines model={sayIt.model} mine={sayIt.mine} background={colors.surface} />
        <View style={styles.controls}>
          <View style={[styles.side, styles.left]}>
            <AudioButton text={spoken} caption="Model" size={IconSize.md} disabled={busy} onPress={() => void sayIt.playModel(false)} />
          </View>
          <VoiceButton
            state={sayIt.voice}
            onStart={() => void sayIt.record()}
            onStop={sayIt.stop}
            result={sayIt.note ?? (sayIt.mine ? voiceLinesLabel(modelMs, mineMs) : null)}
          />
          <View style={styles.side}>
            <AudioButton
              text={spoken}
              caption="Mine"
              size={IconSize.md}
              disabled={busy || !sayIt.mine}
              onPress={() => void sayIt.playMine()}
            />
          </View>
        </View>
        <View style={styles.more}>
          <TextAction label="Again" disabled={busy} onPress={sayIt.again} />
          <Text style={[styles.dot, { color: colors.textSecondary }]} importantForAccessibility="no" accessibilityElementsHidden>
            ·
          </Text>
          <TextAction label="Slower" accessibilityLabel="Model, slower" disabled={busy} onPress={() => void sayIt.playModel(true)} />
        </View>
        {/* One line kept for the note, so nothing moves when it appears. */}
        <Text style={[styles.note, { color: colors.textSecondary }]} importantForAccessibility="no" accessibilityElementsHidden>
          {sayIt.note ?? ' '}
        </Text>
      </View>
    </BottomSheet>
  );
}

function TextAction({ label, accessibilityLabel, disabled, onPress }: { label: string; accessibilityLabel?: string; disabled: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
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
  mic: {
    padding: Spacing.xs,
  },
  body: {
    paddingHorizontal: Spacing.lg,
    gap: Spacing.md,
  },
  word: {
    alignSelf: 'center',
  },
  controls: {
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
  more: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  action: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: Spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    lineHeight: 21,
  },
  dot: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    lineHeight: 21,
  },
  note: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 18,
    textAlign: 'center',
  },
});
