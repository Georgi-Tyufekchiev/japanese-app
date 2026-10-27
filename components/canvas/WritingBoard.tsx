import * as Haptics from 'expo-haptics';
import { Eraser, Eye, EyeOff, Grid2x2, PencilLine, Undo2, type LucideIcon } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Circle, G, Path } from 'react-native-svg';

import { Fonts, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { hasNativeInput } from '@/services/nativeInput';
import { useCanvasStore } from '@/store/canvasStore';
import { analyseStrokes, describeFeedback } from '@/utils/strokeFeedback';
import { samplePath, type Point } from '@/utils/strokeLabels';

import { KanjiCanvas } from './KanjiCanvas';
import { ReferenceLayer, StrokeAnimationLayer, StrokePlayerControls, useStrokePlayer } from './StrokePlayer';

export type HintKind = 'outline' | 'replay';

interface WritingBoardProps {
  strokePaths: string[];
  size: number;
  /** Overlay the correct strokes on the drawing for self-checking. */
  revealed: boolean;
  /** Stop accepting ink, e.g. once a review has been revealed. */
  locked?: boolean;
  /** Called whenever the ghost outline or stroke replay is used. */
  onHint?: (kind: HintKind) => void;
  onDrawnCountChange?: (count: number) => void;
  /** Meeting a new kanji: the outline is on and the stroke order plays once, to trace over. */
  introduce?: boolean;
}

/**
 * Canvas with its tools: undo, clear, grid, ghost outline, Pencil Mode, stroke counter and the stroke
 * order replay. All controls sit above the canvas so the space below it is free for the writing hand.
 * Remount (change `key`) to start a new kanji.
 */
export function WritingBoard({
  strokePaths,
  size,
  revealed,
  locked = false,
  onHint,
  onDrawnCountChange,
  introduce = false,
}: WritingBoardProps) {
  const { colors } = useTheme();
  const { pencilMode, showGrid, strokeFeedback, togglePencilMode, toggleGrid } = useCanvasStore();
  const [strokes, setStrokes] = useState<Point[][]>([]);
  const [ghost, setGhost] = useState(introduce);
  const player = useStrokePlayer(strokePaths, { autoPlay: introduce });

  const changeStrokes = (next: Point[][]) => {
    setStrokes(next);
    onDrawnCountChange?.(next.length);
  };

  // Only once revealed: feedback while writing would interrupt, and the answer is hidden until then.
  const feedback = useMemo(
    () => (revealed && strokeFeedback && strokes.length > 0 ? analyseStrokes(strokes, strokePaths) : null),
    [revealed, strokeFeedback, strokes, strokePaths],
  );
  const feedbackLine = feedback ? describeFeedback(feedback) : null;
  const flagged = feedback ? [...new Set(feedback.issues.map((issue) => issue.reference))] : [];

  const expected = strokePaths.length;
  const drawn = strokes.length;
  const hudColor =
    drawn === expected ? colors.sage : drawn > expected || revealed ? colors.amber : colors.textSecondary;

  return (
    <View style={styles.board}>
      <View style={styles.toolbar}>
        <Tool icon={Undo2} label="Undo" disabled={drawn === 0 || locked} onPress={() => changeStrokes(strokes.slice(0, -1))} />
        <Tool
          icon={Eraser}
          label="Clear"
          disabled={(drawn === 0 && !player.fractions) || locked}
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            player.stop(); // also wipes a stroke-order replay
            changeStrokes([]);
          }}
        />
        <Tool icon={Grid2x2} label="Grid" toggle active={showGrid} onPress={toggleGrid} />
        <Tool
          icon={ghost ? Eye : EyeOff}
          label="Outline"
          toggle
          active={ghost}
          onPress={() => {
            if (!ghost) onHint?.('outline');
            setGhost(!ghost);
          }}
        />
        <Tool icon={PencilLine} label="Pencil" toggle active={pencilMode} onPress={togglePencilMode} />
      </View>

      <StrokePlayerControls player={player} onUse={() => onHint?.('replay')} />

      <KanjiCanvas
        size={size}
        strokes={strokes}
        onStrokeEnd={(stroke) => {
          void Haptics.selectionAsync();
          changeStrokes([...strokes, stroke]);
        }}
        showGrid={showGrid}
        palmGuard={pencilMode}
        disabled={locked}
        underlay={ghost ? <ReferenceLayer strokePaths={strokePaths} color={colors.border} /> : null}
        overlay={
          <>
            {revealed ? <ReferenceLayer strokePaths={strokePaths} color={colors.sage} opacity={0.55} /> : null}
            {flagged.map((index) => (
              <FlaggedStroke key={index} d={strokePaths[index]} color={colors.amber} />
            ))}
            {player.fractions ? (
              <StrokeAnimationLayer strokePaths={strokePaths} fractions={player.fractions} color={colors.indigo} />
            ) : null}
          </>
        }
      >
        <View
          pointerEvents="none"
          style={[styles.hud, { backgroundColor: colors.background, borderColor: hudColor }]}
          accessibilityLabel={`Drawn ${drawn} of ${expected} strokes`}
        >
          <Text style={[styles.hudText, { color: hudColor }]}>
            Drawn: {drawn} / Expected: {expected}
          </Text>
        </View>
      </KanjiCanvas>

      {feedbackLine ? (
        <Text
          style={[styles.feedback, { color: feedbackLine.ok ? colors.sage : colors.amber }]}
          accessibilityLiveRegion="polite"
        >
          {feedbackLine.text}
        </Text>
      ) : null}

      {pencilMode ? (
        <Text style={[styles.note, { color: colors.textSecondary }]}>
          {hasNativeInput
            ? 'Pencil Mode: rest your hand on the screen. Once you write with Apple Pencil, only the Pencil draws.'
            : 'Pencil Mode: rest your hand on the screen. A touch that stays still is ignored and the newest touch draws.'}
        </Text>
      ) : null}
    </View>
  );
}

/** A reference stroke the learner should look at again, with a dot where it starts. */
function FlaggedStroke({ d, color }: { d: string; color: string }) {
  const start = samplePath(d)[0];
  return (
    <G>
      <Path d={d} stroke={color} strokeWidth={4.5} strokeLinecap="round" strokeLinejoin="round" fill="none" opacity={0.9} />
      {start ? <Circle cx={start[0]} cy={start[1]} r={3.6} fill={color} /> : null}
    </G>
  );
}

interface ToolProps {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  /** An on/off switch rather than a one-shot action. */
  toggle?: boolean;
  active?: boolean;
  disabled?: boolean;
}

/** A labelled toolbar button above a writing surface (also used by the practice sheet). */
export function Tool({ icon: Icon, label, onPress, toggle = false, active = false, disabled = false }: ToolProps) {
  const { colors } = useTheme();
  const color = disabled ? colors.border : active ? colors.indigo : colors.textSecondary;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={4}
      style={({ pressed }) => [styles.tool, { opacity: pressed ? 0.5 : 1 }]}
      accessibilityRole={toggle ? 'switch' : 'button'}
      accessibilityState={toggle ? { checked: active, disabled } : { disabled }}
      accessibilityLabel={label}
    >
      <Icon color={color} size={22} />
      <Text style={[styles.toolLabel, { color }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  board: {
    alignItems: 'center',
    gap: Spacing.sm,
  },
  toolbar: {
    flexDirection: 'row',
    alignSelf: 'stretch',
    justifyContent: 'space-around',
  },
  tool: {
    alignItems: 'center',
    gap: 2,
    minWidth: 56,
    paddingVertical: Spacing.xs,
  },
  toolLabel: {
    fontFamily: Fonts.latin,
    fontSize: 11,
    fontWeight: '500',
  },
  hud: {
    position: 'absolute',
    top: Spacing.sm,
    right: Spacing.sm,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: Radius.sm,
    borderWidth: 1,
    opacity: 0.92,
  },
  hudText: {
    fontFamily: Fonts.latin,
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  feedback: {
    fontFamily: Fonts.latin,
    fontSize: 13,
    fontWeight: '500',
    textAlign: 'center',
    paddingHorizontal: Spacing.md,
  },
  note: {
    fontFamily: Fonts.latin,
    fontSize: 12,
    textAlign: 'center',
    paddingHorizontal: Spacing.md,
  },
});
