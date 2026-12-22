import { Check, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts, IconSize, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';
import type { LineTask } from '@/utils/gapTasks';
import type { SongPiece } from '@/utils/reelsFeed';

import { Game, R } from './palette';
import { Ruby, rubyParts } from './Ruby';

/** The tile tapped last, when it was not the next one: it shakes once per `n`. */
export interface WrongTile {
  tile: number;
  n: number;
}

interface TaskProps {
  task: LineTask;
  pieces: readonly SongPiece[];
  wrong: WrongTile | null;
  reduceMotion: boolean;
  onTile: (n: number) => void;
  onSense: (n: number) => void;
}

const surfaceOf = (pieces: readonly SongPiece[], chunk: readonly number[]): string => chunk.map((p) => pieces[p]?.surface ?? '').join('');

function Tile({ chunk, pieces, used, shakeN, reduceMotion, onPress }: { chunk: readonly number[]; pieces: readonly SongPiece[]; used: boolean; shakeN: number; reduceMotion: boolean; onPress: () => void }) {
  const [shift] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (shakeN === 0 || reduceMotion) return;
    Animated.sequence([
      Animated.timing(shift, { toValue: -6, duration: 60, useNativeDriver: true }),
      Animated.timing(shift, { toValue: 6, duration: 90, useNativeDriver: true }),
      Animated.timing(shift, { toValue: 0, duration: 80, useNativeDriver: true }),
    ]).start();
  }, [shakeN, reduceMotion, shift]);
  return (
    <Animated.View style={{ transform: [{ translateX: shift }] }}>
      <Pressable
        onPress={onPress}
        disabled={used}
        accessibilityRole="button"
        accessibilityLabel={surfaceOf(pieces, chunk)}
        accessibilityState={{ disabled: used }}
        // A placed tile leaves its place empty, so the others stay where the finger expects them.
        style={({ pressed }) => [styles.tile, used && styles.used, pressed && styles.pressed]}
      >
        <View style={styles.row}>
          {chunk.map((p) => (
            <Ruby key={p} parts={rubyParts(pieces[p])} size={Type.xl} readings />
          ))}
        </View>
      </Pressable>
    </Animated.View>
  );
}

/** What a line task is answered with: the line's tiles, or three meanings. */
export function TaskPanel({ task, pieces, wrong, reduceMotion, onTile, onSense }: TaskProps) {
  if (task.kind === 'order') {
    return (
      <View style={styles.tiles}>
        {task.tiles.map((chunk, n) => (
          <Tile
            key={n}
            chunk={task.chunks[chunk]}
            pieces={pieces}
            used={task.used.includes(n)}
            shakeN={wrong?.tile === n ? wrong.n : 0}
            reduceMotion={reduceMotion}
            onPress={() => onTile(n)}
          />
        ))}
      </View>
    );
  }
  const done = task.picked !== null;
  return (
    <View style={styles.meanings}>
      {task.options.map((text, n) => {
        const right = done && n === task.correct;
        const missed = done && n === task.picked && !right;
        return (
          <Pressable
            key={n}
            onPress={() => onSense(n)}
            disabled={done}
            accessibilityRole="button"
            accessibilityLabel={text}
            accessibilityState={{ disabled: done }}
            style={({ pressed }) => [styles.meaning, right && styles.right, missed && styles.wrong, done && !right && !missed && styles.dim, pressed && styles.pressed]}
          >
            <Text style={styles.meaningText} numberOfLines={3} maxFontSizeMultiplier={1.3}>
              {text}
            </Text>
            {right ? <Check size={IconSize.sm} color={R.text} strokeWidth={2} /> : missed ? <X size={IconSize.sm} color={R.text} strokeWidth={2} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  tiles: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  tile: {
    minHeight: 60,
    minWidth: 56,
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Game.choiceBorder,
    backgroundColor: Game.choice,
  },
  used: {
    opacity: 0.15,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  meanings: {
    gap: Spacing.sm,
  },
  meaning: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 56,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Game.choiceBorder,
    backgroundColor: Game.choice,
  },
  meaningText: {
    flex: 1,
    fontFamily: Fonts.ui,
    fontSize: Type.md,
    lineHeight: 21,
    color: R.text,
  },
  right: {
    backgroundColor: Game.right,
    borderColor: R.sage,
  },
  wrong: {
    backgroundColor: Game.wrong,
    borderColor: R.vermilion,
  },
  dim: {
    opacity: 0.35,
  },
  pressed: {
    opacity: PRESSED_OPACITY,
  },
});
