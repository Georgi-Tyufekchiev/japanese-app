import * as Haptics from 'expo-haptics';
import { Eraser, Eye, EyeOff, Grid2x2, PencilLine, Undo2, type LucideIcon } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { Circle, G, Path } from 'react-native-svg';

import { Fonts, IconSize, MaxScale, Radius, Spacing, Type } from '@/constants/theme';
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
  /**
   * The board's height without the canvas (its controls above, the lines under it), whenever it changes, so the
   * screen can size the canvas for the text size (`useCanvasFit`). It never depends on `size`.
   */
  onChromeHeight?: (height: number) => void;
  /**
   * Keep room under the canvas for the stroke feedback shown after Reveal, so the canvas does not shrink when it
   * appears. Only while stroke feedback is on.
   */
  reserveFeedback?: boolean;
}

/** A usual stroke feedback line, holding its room before Reveal (invisible, never read out); a longer one shrinks the canvas once. */
const FEEDBACK_PLACEHOLDER = 'Stroke 3 looks backwards: it starts at the dot.';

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
  onChromeHeight,
  reserveFeedback = false,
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
  // VoiceOver ignores accessibilityLiveRegion (Android only), so a new line is announced.
  const feedbackText = feedbackLine?.text;
  useEffect(() => {
    if (feedbackText) AccessibilityInfo.announceForAccessibility(feedbackText);
  }, [feedbackText]);
  const flagged = feedback ? [...new Set(feedback.issues.map((issue) => issue.reference))] : [];

  const expected = strokePaths.length;
  const drawn = strokes.length;
  const hudState = drawn === expected ? 'done' : drawn > expected || revealed ? 'off' : 'writing';
  const hudBorder = hudState === 'done' ? colors.sage : hudState === 'off' ? colors.amber : colors.textSecondary;
  const hudText = hudState === 'done' ? colors.sageText : hudState === 'off' ? colors.amberText : colors.textSecondary;

  // The parts above and below the canvas, measured on their own so the sum never includes the canvas.
  const [above, setAbove] = useState<number | null>(null);
  const [below, setBelow] = useState(0);
  const placeholder = reserveFeedback && strokeFeedback && !feedbackLine;
  const hasBelow = feedbackLine !== null || placeholder || pencilMode;
  useEffect(() => {
    if (above === null || !onChromeHeight) return;
    onChromeHeight(above + Spacing.sm + (hasBelow ? Spacing.sm + below : 0));
  }, [above, below, hasBelow, onChromeHeight]);
  const measureAbove = (event: LayoutChangeEvent) => setAbove(event.nativeEvent.layout.height);
  const measureBelow = (event: LayoutChangeEvent) => setBelow(event.nativeEvent.layout.height);

  return (
    <View style={styles.board}>
      <View style={styles.above} onLayout={measureAbove}>
        <View style={styles.toolbar}>
          <Tool
            icon={Undo2}
            label="Undo"
            disabled={drawn === 0 || locked}
            onPress={() => changeStrokes(strokes.slice(0, -1))}
          />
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
      </View>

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
          style={[styles.hud, { backgroundColor: colors.background, borderColor: hudBorder }]}
          accessible
          accessibilityLabel={`Drawn ${drawn} of ${expected} strokes`}
        >
          <Text style={[styles.hudText, { color: hudText }]} maxFontSizeMultiplier={MaxScale.label}>
            Drawn: {drawn} / Expected: {expected}
          </Text>
        </View>
      </KanjiCanvas>

      {hasBelow ? (
        <View style={styles.below} onLayout={measureBelow}>
          {feedbackLine ? (
            <Text
              style={[styles.feedback, { color: feedbackLine.ok ? colors.sageText : colors.amberText }]}
              maxFontSizeMultiplier={MaxScale.label}
              accessibilityLiveRegion="polite"
            >
              {feedbackLine.text}
            </Text>
          ) : placeholder ? (
            <Text
              style={[styles.feedback, styles.hidden]}
              maxFontSizeMultiplier={MaxScale.label}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              {FEEDBACK_PLACEHOLDER}
            </Text>
          ) : null}

          {pencilMode ? (
            <Text style={[styles.note, { color: colors.textSecondary }]} maxFontSizeMultiplier={MaxScale.label}>
              {hasNativeInput
                ? 'Rest your hand; once used, only the Pencil draws'
                : 'Rest your hand; a still touch is ignored'}
            </Text>
          ) : null}
        </View>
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

/**
 * A labelled toolbar button above a writing surface (also used by the practice sheet). A switch that is on shows
 * it by shape as well as colour: a soft indigo fill behind it and a heavier stroke, as the tab bar does.
 */
export function Tool({ icon: Icon, label, onPress, toggle = false, active = false, disabled = false }: ToolProps) {
  const { colors } = useTheme();
  const on = toggle && active;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={4}
      style={({ pressed }) => [
        styles.tool,
        on ? { backgroundColor: colors.indigoSoft } : null,
        { opacity: disabled ? 0.45 : pressed ? 0.5 : 1 },
      ]}
      accessibilityRole={toggle ? 'switch' : 'button'}
      accessibilityState={toggle ? { checked: active, disabled } : { disabled }}
      accessibilityLabel={label}
    >
      <Icon color={on ? colors.indigo : colors.textSecondary} size={IconSize.lg} strokeWidth={on ? 2.25 : 1.5} />
      <Text
        style={[styles.toolLabel, { color: on ? colors.indigoText : colors.textSecondary }]}
        maxFontSizeMultiplier={MaxScale.label}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  board: {
    alignItems: 'center',
    gap: Spacing.sm,
  },
  above: {
    alignSelf: 'stretch',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  below: {
    alignSelf: 'stretch',
    gap: Spacing.sm,
  },
  hidden: {
    opacity: 0,
  },
  toolbar: {
    flexDirection: 'row',
    alignSelf: 'stretch',
    justifyContent: 'space-around',
  },
  tool: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    minWidth: 60,
    minHeight: 44,
    paddingHorizontal: Spacing.xs,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.pill,
  },
  toolLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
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
    fontSize: Type.xs,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  feedback: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    fontWeight: '500',
    textAlign: 'center',
    paddingHorizontal: Spacing.md,
  },
  note: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    textAlign: 'center',
    paddingHorizontal: Spacing.md,
  },
});
