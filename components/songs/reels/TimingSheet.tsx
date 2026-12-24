import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { SegmentedControl } from '@/components/SegmentedControl';
import { Fonts, PRESSED_OPACITY, Radius, Spacing, TextStyles, Type } from '@/constants/theme';
import { lineAt, type TimedLine } from '@/utils/reelsFeed';
import { formatOffset, nudgeOffsetMs, offsetForLineNow, TIMING_STEP_MS } from '@/utils/reelsPlay';
import { editOffset, lyricAt, offsetAt, type SongOffset, type TimingScope } from '@/utils/songTiming';

import { R } from './palette';
import { Sheet } from './Sheet';

const ROW = 44;
const ROWS_SHOWN = 5.5;
/** The lines follow the video this often. */
const FOLLOW_MS = 200;
/** After the learner scrolls, the list stays where they put it for this long. */
const SCROLL_REST_MS = 4000;

const SCOPES: readonly { key: TimingScope; label: string }[] = [
  { key: 'song', label: 'Whole song' },
  { key: 'here', label: 'From this line' },
];

interface TimingSheetProps {
  songTitle: string;
  /** The song has a video to time against. */
  hasVideo: boolean;
  lines: readonly (TimedLine & { text: string })[];
  /** The line the learner came from: the buttons change its timing until they tap another. */
  startLine: number;
  offset: SongOffset;
  /** The learner has set the timing before: it can be reset, and a change is for one part unless they say otherwise. */
  isSet: boolean;
  /** Where the video is now, ms; null: not known. */
  videoNow: () => number | null;
  /** `fromMs`: the line it was changed at; `hear`: play from there, to check it. */
  onChange: (next: SongOffset, scope: TimingScope, fromMs: number, hear: boolean) => void;
  onReset: () => void;
  /** Given while the timing is only a guess: "Timing is right" keeps it. */
  onConfirm?: () => void;
  onClose: () => void;
  bottomInset: number;
  reduceMotion: boolean;
}

/**
 * Puts the lyrics in time with the video. The song plays on and the line it should be at is lit; the learner taps the
 * line they really hear, for the whole song or from that line on. The buttons move it by half a second.
 */
export function TimingSheet(props: TimingSheetProps) {
  const { songTitle, hasVideo, lines, onClose, bottomInset, reduceMotion } = props;
  const timed = lines.some((l) => l.tMs != null);
  return (
    <Sheet title={`Timing · ${songTitle}`} onClose={onClose} bottomInset={bottomInset} reduceMotion={reduceMotion}>
      {hasVideo && timed ? <TimingBody {...props} /> : <Text style={styles.none}>{hasVideo ? 'No times in these lyrics' : 'No video'}</Text>}
    </Sheet>
  );
}

function TimingBody({ lines, startLine, offset, isSet, videoNow, onChange, onReset, onConfirm, reduceMotion }: TimingSheetProps) {
  const [scope, setScope] = useState<TimingScope>(isSet ? 'here' : 'song');
  const [anchor, setAnchor] = useState(startLine);
  const [current, setCurrent] = useState(startLine);
  const list = useRef<ScrollViewInstance>(null);
  const touchedAt = useRef(0);

  // The lit line follows the video with the timing as it is.
  useEffect(() => {
    const follow = () => {
      const ms = videoNow();
      if (ms !== null) setCurrent(lineAt(lines, lyricAt(offset, ms)));
    };
    const timer = setInterval(follow, FOLLOW_MS);
    return () => clearInterval(timer);
  }, [lines, offset, videoNow]);
  useEffect(() => {
    if (current < 0 || Date.now() - touchedAt.current < SCROLL_REST_MS) return;
    list.current?.scrollTo({ y: Math.max(0, (current - 2) * ROW), animated: !reduceMotion });
  }, [current, reduceMotion]);
  const touched = () => {
    touchedAt.current = Date.now();
  };

  const anchorMs = lines[anchor]?.tMs ?? 0;
  const offsetMs = offsetAt(offset, anchorMs);
  const nudge = (by: number) => onChange(editOffset(offset, scope, anchorMs, nudgeOffsetMs(offsetMs, by)), scope, anchorMs, true);
  const tapLine = (i: number) => {
    const tMs = lines[i].tMs;
    const ms = videoNow();
    if (tMs == null || ms === null) return;
    touchedAt.current = 0;
    setAnchor(i);
    onChange(editOffset(offset, scope, tMs, offsetForLineNow(ms, tMs)), scope, tMs, false);
  };

  return (
    <>
      <Text style={styles.heading}>Tap the line you hear</Text>
      <ScrollView
        ref={list}
        style={styles.list}
        contentOffset={{ x: 0, y: Math.max(0, (startLine - 2) * ROW) }}
        onScrollBeginDrag={touched}
        onMomentumScrollEnd={touched}
        showsVerticalScrollIndicator={false}
      >
        {lines.map((line, i) => {
          const lit = i === current;
          return (
            <Pressable
              key={i}
              disabled={line.tMs == null}
              onPress={() => tapLine(i)}
              accessibilityRole="button"
              accessibilityLabel={`Sung now: ${line.text}`}
              accessibilityState={{ selected: lit }}
              style={({ pressed }) => [styles.line, lit && styles.lineLit, pressed && styles.pressed]}
            >
              <Text style={[styles.lineText, lit && styles.lineTextLit]} numberOfLines={1}>
                {line.text}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <SegmentedControl segments={SCOPES} selected={scope} onSelect={setScope} accessibilityLabel="Change" style={styles.scopes} />
      <View style={styles.row}>
        <FilledButton label="−0.5 s" variant="outline" accessibilityLabel="Earlier by half a second" onPress={() => nudge(-TIMING_STEP_MS)} style={styles.step} />
        <Text style={styles.offset} accessibilityLabel={`Timing ${formatOffset(offsetMs)}`}>
          {formatOffset(offsetMs)}
        </Text>
        <FilledButton label="+0.5 s" variant="outline" accessibilityLabel="Later by half a second" onPress={() => nudge(TIMING_STEP_MS)} style={styles.step} />
      </View>
      {onConfirm ? <FilledButton label="Timing is right" onPress={onConfirm} style={styles.confirm} /> : null}
      {isSet ? <FilledButton label="Reset timing" variant="plain" onPress={onReset} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  heading: {
    ...TextStyles.meta,
    color: R.textSecondary,
    marginBottom: Spacing.xs,
  },
  list: {
    height: ROW * ROWS_SHOWN,
    flexGrow: 0,
    flexShrink: 1,
    marginHorizontal: -Spacing.sm,
  },
  line: {
    height: ROW,
    justifyContent: 'center',
    paddingHorizontal: Spacing.sm,
    borderRadius: Radius.md,
  },
  lineLit: {
    backgroundColor: R.indigoSoft,
  },
  lineText: {
    fontFamily: Fonts.kanji,
    fontSize: Type.body,
    color: R.textSecondary,
  },
  lineTextLit: {
    fontFamily: Fonts.kanjiBold,
    color: R.text,
  },
  scopes: {
    marginTop: Spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: Spacing.sm,
  },
  offset: {
    flex: 1,
    textAlign: 'center',
    ...TextStyles.sectionTitle,
    fontSize: Type.lg,
    color: R.text,
    fontVariant: ['tabular-nums'],
  },
  step: {
    flex: 1,
  },
  confirm: {
    marginTop: Spacing.sm,
  },
  none: {
    ...TextStyles.body,
    color: R.textSecondary,
    paddingVertical: Spacing.md,
  },
  pressed: {
    opacity: PRESSED_OPACITY,
  },
});
