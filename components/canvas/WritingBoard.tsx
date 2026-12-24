import * as Haptics from 'expo-haptics';
import {
  Ellipsis,
  Eraser,
  Eye,
  EyeOff,
  Grid2x2,
  Pause,
  PencilLine,
  Play,
  RotateCcw,
  Undo2,
  type LucideIcon,
} from 'lucide-react-native';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type TextStyle,
} from 'react-native';
import { Circle, G, Path } from 'react-native-svg';

import { BottomSheet } from '@/components/BottomSheet';
import { SettingRow } from '@/components/SettingRow';
import { IconSize, MaxScale, PRESSED_OPACITY, Radius, Spacing, SWITCH_ON, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { hasNativeInput } from '@/services/nativeInput';
import { useCanvasStore } from '@/store/canvasStore';
import { analyseStrokes, describeFeedback } from '@/utils/strokeFeedback';
import { samplePath, type Point } from '@/utils/strokeLabels';

import { KanjiCanvas } from './KanjiCanvas';
import { ReferenceLayer, StrokeAnimationLayer, useStrokePlayer } from './StrokePlayer';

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
  /** The "3 of 5 strokes" count under the canvas; false where the screen has no room for it. */
  showCount?: boolean;
  /**
   * The screen's own line under the canvas, in place of the count and the feedback (it is handed the feedback). It
   * must keep one height, so the canvas never moves.
   */
  status?: (feedback: { text: string; ok: boolean } | null) => ReactNode;
}

/** Window width from which all eight tools fit the row (8 × 44 pt, 8 apart, 8 from each edge). */
const WIDE_TOOLBAR = 424;
/** And 16 apart. */
const ROOMY_TOOLBAR = 480;

/** A usual stroke feedback line, holding its room before Reveal (invisible, never read out); a longer one shrinks the canvas once. */
const FEEDBACK_PLACEHOLDER = 'Stroke 3 looks backwards: it starts at the dot.';

/**
 * Canvas with its tools in one row above it, outside the drawing area: ghost outline, undo, clear, stroke order
 * play and replay, then grid, Pencil Mode and replay speed (behind "…" where the row is too narrow). Under it, the
 * stroke count and the feedback after Reveal. Remount (change `key`) to start a new kanji.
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
  status,
  showCount = true,
}: WritingBoardProps) {
  const { colors, isDark } = useTheme();
  const { pencilMode, showGrid, strokeFeedback, togglePencilMode, toggleGrid } = useCanvasStore();
  const [strokes, setStrokes] = useState<Point[][]>([]);
  const [ghost, setGhost] = useState(introduce);
  const [options, setOptions] = useState(false);
  const { width } = useWindowDimensions();
  const wide = width >= WIDE_TOOLBAR;
  const cycleSpeed = () => {
    void Haptics.selectionAsync();
    player.cycleSpeed();
  };
  const flipGrid = () => {
    void Haptics.selectionAsync();
    toggleGrid();
  };
  const flipPencil = () => {
    void Haptics.selectionAsync();
    togglePencilMode();
  };
  const player = useStrokePlayer(strokePaths, { autoPlay: introduce });

  const speedLabel = `Playback speed ${player.speed}x. Change speed`;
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
  /** A tool that shows part of the answer counts as a hint. */
  const replay = (action: () => void) => () => {
    onHint?.('replay');
    action();
  };

  // The parts above and below the canvas, measured on their own so the sum never includes the canvas.
  const [above, setAbove] = useState<number | null>(null);
  const [below, setBelow] = useState(0);
  const placeholder = reserveFeedback && strokeFeedback && !feedbackLine;
  const hasBelow = Boolean(status) || showCount || feedbackLine !== null || placeholder || pencilMode;
  useEffect(() => {
    if (above === null || !onChromeHeight) return;
    onChromeHeight(above + Spacing.sm + (hasBelow ? Spacing.sm + below : 0));
  }, [above, below, hasBelow, onChromeHeight]);
  const measureAbove = (event: LayoutChangeEvent) => setAbove(event.nativeEvent.layout.height);
  const measureBelow = (event: LayoutChangeEvent) => setBelow(event.nativeEvent.layout.height);

  return (
    <View style={styles.board}>
      <View style={[styles.toolbar, wide && styles.wideToolbar, width >= ROOMY_TOOLBAR && styles.roomyToolbar]} onLayout={measureAbove}>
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
        <Tool
          icon={player.playing ? Pause : Play}
          label={player.playing ? 'Pause stroke order' : 'Play stroke order'}
          onPress={replay(player.toggle)}
        />
        <Tool icon={RotateCcw} label="Replay from the first stroke" onPress={replay(player.restart)} />
        {wide ? (
          <>
            <Tool icon={Grid2x2} label="Grid" toggle active={showGrid} onPress={flipGrid} />
            <Tool icon={PencilLine} label="Pencil" toggle active={pencilMode} onPress={flipPencil} />
            <Pressable
              onPress={cycleSpeed}
              style={({ pressed }) => [styles.tool, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
              accessibilityRole="button"
              accessibilityLabel={speedLabel}
            >
              <Text style={[styles.value, { color: colors.textSecondary }]} maxFontSizeMultiplier={MaxScale.label}>
                {player.speed}×
              </Text>
            </Pressable>
          </>
        ) : (
          <Tool icon={Ellipsis} label="Canvas options" onPress={() => setOptions(true)} />
        )}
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
        // About 3:1 on the canvas in both modes: seen clearly, still well under the learner's own ink.
        underlay={ghost ? <ReferenceLayer strokePaths={strokePaths} color={colors.textSecondary} opacity={isDark ? 0.5 : 0.75} /> : null}
        overlay={
          <>
            {revealed ? <ReferenceLayer strokePaths={strokePaths} color={colors.sage} opacity={0.55} /> : null}
            {flagged.map((index) => (
              <FlaggedStroke key={index} d={strokePaths[index]} color={colors.vermilion} />
            ))}
            {player.fractions ? (
              <StrokeAnimationLayer strokePaths={strokePaths} fractions={player.fractions} color={colors.indigo} />
            ) : null}
          </>
        }
      />

      {hasBelow ? (
        <View style={styles.below} onLayout={measureBelow}>
          {status ? (
            status(feedbackLine)
          ) : feedbackLine ? (
            <Text
              style={[styles.feedback, { color: feedbackLine.ok ? colors.sageText : colors.vermilionText }]}
              maxFontSizeMultiplier={MaxScale.label}
              accessibilityLiveRegion="polite"
            >
              {showCount && drawn !== expected ? (
                <Text style={{ color: colors.amberText }}>{`${drawn} of ${expected} strokes. `}</Text>
              ) : null}
              {feedbackLine.text}
            </Text>
          ) : placeholder ? (
            // The count stands in the feedback's held room until Reveal.
            <View>
              <Text
                style={[styles.feedback, styles.hidden]}
                maxFontSizeMultiplier={MaxScale.label}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              >
                {FEEDBACK_PLACEHOLDER}
              </Text>
              {showCount ? (
                <View style={styles.held}>
                  <StrokeCount drawn={drawn} expected={expected} revealed={revealed} style={styles.center} />
                </View>
              ) : null}
            </View>
          ) : showCount ? (
            <StrokeCount drawn={drawn} expected={expected} revealed={revealed} style={styles.center} />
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

      <BottomSheet visible={options && !wide} title="Canvas" onClose={() => setOptions(false)}>
        <View style={styles.options}>
          <SettingRow name="Grid" divider>
            <Switch
              value={showGrid}
              onValueChange={flipGrid}
              trackColor={{ true: SWITCH_ON }}
              accessibilityLabel="Grid"
            />
          </SettingRow>
          <SettingRow name="Pencil Mode" divider>
            <Switch
              value={pencilMode}
              onValueChange={flipPencil}
              trackColor={{ true: SWITCH_ON }}
              accessibilityLabel="Pencil Mode"
            />
          </SettingRow>
          <SettingRow name="Replay speed" onPress={cycleSpeed} accessibilityLabel={speedLabel}>
            <Text style={[styles.value, { color: colors.indigoText }]}>{player.speed}×</Text>
          </SettingRow>
        </View>
      </BottomSheet>
    </View>
  );
}

interface StrokeCountProps {
  drawn: number;
  expected: number;
  /** Once revealed, a wrong count is pointed out. */
  revealed: boolean;
  /** Said before the count, e.g. the kanji's stage. */
  lead?: string;
  style?: StyleProp<TextStyle>;
}

/** "3 of 5 strokes": green when the count is right, amber when it is over, or short once revealed. */
export function StrokeCount({ drawn, expected, revealed, lead, style }: StrokeCountProps) {
  const { colors } = useTheme();
  const color =
    drawn === expected ? colors.sageText : drawn > expected || revealed ? colors.amberText : colors.textSecondary;
  const count = `${drawn} of ${expected} strokes`;
  return (
    <Text
      style={[styles.count, { color: colors.textSecondary }, style]}
      maxFontSizeMultiplier={MaxScale.label}
      accessibilityLabel={`${lead ? `${lead}. ` : ''}Drawn ${count}`}
    >
      {lead ? `${lead} · ` : ''}
      <Text style={{ color }}>{count}</Text>
    </Text>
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
 * An icon button of the toolbar above a writing surface (also used by the practice sheet), 44 pt square. A switch
 * that is on shows it by shape as well as colour: a soft indigo fill behind it and a heavier stroke, as the tab bar
 * does.
 */
export function Tool({ icon: Icon, label, onPress, toggle = false, active = false, disabled = false }: ToolProps) {
  const { colors } = useTheme();
  const on = toggle && active;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.tool,
        on ? { backgroundColor: colors.indigoSoft } : null,
        { opacity: disabled ? 0.45 : pressed ? PRESSED_OPACITY : 1 },
      ]}
      accessibilityRole={toggle ? 'switch' : 'button'}
      accessibilityState={toggle ? { checked: active, disabled } : { disabled }}
      accessibilityLabel={label}
    >
      <Icon color={on ? colors.indigo : colors.textSecondary} size={IconSize.lg} strokeWidth={on ? 2.25 : 1.5} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  board: {
    alignItems: 'center',
    gap: Spacing.sm,
  },
  below: {
    alignSelf: 'stretch',
    gap: Spacing.xs,
  },
  hidden: {
    opacity: 0,
  },
  // Six 44 pt targets, 8 apart, need 304 pt: the row reaches 8 pt into each page margin to fit a 320 pt screen.
  toolbar: {
    flexDirection: 'row',
    alignSelf: 'stretch',
    justifyContent: 'space-between',
    marginHorizontal: -Spacing.sm,
  },
  // All eight: a cluster over the canvas's middle rather than spread across an iPad.
  wideToolbar: {
    justifyContent: 'center',
    columnGap: Spacing.sm,
  },
  roomyToolbar: {
    columnGap: Spacing.md,
  },
  tool: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 44,
    height: 44,
    borderRadius: Radius.pill,
  },
  center: {
    textAlign: 'center',
  },
  held: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
  },
  count: {
    ...TextStyles.meta,
    fontVariant: ['tabular-nums'],
  },
  feedback: {
    ...TextStyles.meta,
    textAlign: 'center',
    paddingHorizontal: Spacing.md,
  },
  note: {
    ...TextStyles.meta,
    textAlign: 'center',
    paddingHorizontal: Spacing.md,
  },
  options: {
    paddingHorizontal: Spacing.md,
  },
  value: {
    ...TextStyles.rowTitle,
    fontVariant: ['tabular-nums'],
  },
});
