import { useEffect, useState, type MutableRefObject } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';

import { Fonts, Radius, Spacing, Type } from '@/constants/theme';
import { shortGlossMax, wrapUnits } from '@/utils/gapGame';
import { echoCandidates, lineOpen, modeOf, type RoundState } from '@/utils/gapRound';
import { asSung } from '@/utils/lineBreakdown';
import type { SongPiece } from '@/utils/reelsFeed';
import { pieceWindows, SWEEP_DIM } from '@/utils/reelsView';

import { Game, LYRIC_SHADOW, R } from './palette';
import { Ruby, readingRowHeight, rubyParts } from './Ruby';

/** What a gap slot lends the screen for the burst: a node to measure. */
export interface SlotNode {
  measureInWindow?: (callback: (x: number, y: number, width: number, height: number) => void) => void;
}
export type SlotRefs = MutableRefObject<Map<string, SlotNode | null>>;

export type LineRole = 'prev' | 'cur' | 'next';

interface GapLineProps {
  round: RoundState;
  li: number;
  role: LineRole;
  furigana: boolean;
  /** The size of the letters of this line. */
  fontSize: number;
  /** 0 → 1 over the line while it is sung; null: every piece fully bright. Only the current line has one. */
  sweep: Animated.Value | null;
  slotRefs?: SlotRefs;
  /** A miss was just shown on this gap (`key` is 'li:pi'): it shakes once per `n`. */
  shake: { key: string; n: number } | null;
  reduceMotion: boolean;
  fever: boolean;
}

const glyphs = (text: string): number => Array.from(text).length;

type SlotKind = 'open' | 'bar' | 'active' | 'right' | 'miss' | 'late';

interface SlotProps {
  kind: SlotKind;
  width?: number;
  height: number;
  top: number;
  fever: boolean;
  reduceMotion: boolean;
  shakeN: number;
  onNode?: (node: SlotNode | null) => void;
  children?: React.ReactNode;
}

/** A gap: a soft light box (the active one brighter, and it pulses), filled with the answer after it was given (sage right, vermilion miss). */
function GapSlot({ kind, width, height, top, fever, reduceMotion, shakeN, onNode, children }: SlotProps) {
  const [pulse] = useState(() => new Animated.Value(1));
  const [scale] = useState(() => new Animated.Value(1));
  const [shift] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (kind !== 'active' || reduceMotion) {
      pulse.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.62, duration: 750, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 750, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [kind, reduceMotion, pulse]);

  useEffect(() => {
    if (kind !== 'right' || reduceMotion) return;
    scale.setValue(1.18);
    Animated.timing(scale, { toValue: 1, duration: 200, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  }, [kind, reduceMotion, scale]);

  useEffect(() => {
    if (shakeN === 0 || reduceMotion) return;
    Animated.sequence([
      Animated.timing(shift, { toValue: -6, duration: 60, useNativeDriver: true }),
      Animated.timing(shift, { toValue: 6, duration: 90, useNativeDriver: true }),
      Animated.timing(shift, { toValue: -4, duration: 80, useNativeDriver: true }),
      Animated.timing(shift, { toValue: 0, duration: 70, useNativeDriver: true }),
    ]).start();
  }, [shakeN, reduceMotion, shift]);

  const active = kind === 'active';
  return (
    <Animated.View
      ref={(node) => onNode?.(node as unknown as SlotNode | null)}
      style={[
        styles.slot,
        { height, marginTop: top, opacity: active ? pulse : 1, transform: [{ scale }, { translateX: shift }] },
        width !== undefined && { width },
        kind === 'open' && styles.slotOpen,
        kind === 'bar' && styles.slotBar,
        active && [styles.slotActive, fever && styles.slotFever],
        kind === 'right' && styles.slotRight,
        kind === 'miss' && styles.slotMiss,
        kind === 'late' && styles.slotLate,
      ]}
    >
      {children}
    </Animated.View>
  );
}

/**
 * One line of the song as the game shows it: the pieces in wrap units (a word with its particle), furigana per the
 * setting, the gaps as slots (Meaning: with the gloss as the clue; Listen: the line is hidden until its gaps are
 * answered), the sweep brightening the current line while it is sung, the echo words underlined sage, and a tiny gloss
 * under every piece of a finished line.
 */
export function GapLine({ round, li, role, furigana, fontSize, sweep, slotRefs, shake, reduceMotion, fever }: GapLineProps) {
  const line = round.song.lines[li];
  if (!line) return null;
  const rec = round.lines[li];
  const plain = line.jp === false || !line.pieces || line.pieces.length === 0;
  if (plain) {
    return (
      <Text maxFontSizeMultiplier={1.2} style={[styles.plain, { fontSize, lineHeight: Math.round(fontSize * 1.5) }]}>
        {line.text}
      </Text>
    );
  }
  const pieces = line.pieces;
  const gapAt = new Map((rec?.gaps ?? []).map((g) => [g.pi, g]));
  const mode = modeOf(round, li);
  const open = !!rec && lineOpen(round, li);
  const complete = role === 'cur' && !!rec && !open;
  const building = rec?.task?.kind === 'order' && open ? rec.task : null;
  // A line still to be built is not given away while the one before it is sung.
  const hide = open && role !== 'prev' && ((round.hasVideo && mode === 'listen') || !!building);
  const activeGap = role === 'cur' && round.phase === 'running' && round.active && round.active.li === li ? round.active.pi : -1;
  const echoes = role === 'cur' && round.phase === 'running' && !hide ? echoCandidates(round, li) : [];
  const reserve = furigana && pieces.some((p) => p.furigana.some((part) => part.reading));
  const top = reserve ? readingRowHeight(fontSize) : 0;
  const boxHeight = Math.round(fontSize * 1.3);
  const windows = sweep && role === 'cur' ? pieceWindows(pieces) : null;
  // the current line keeps a row under every piece for its gloss, so the line does not jump when the glosses appear
  const glossRow = role === 'cur';

  const body = (p: SongPiece, pi: number) => {
    const g = gapAt.get(pi);
    if (g && g.status) {
      const kind: SlotKind = g.status === 'right' ? 'right' : g.status === 'miss' ? 'miss' : 'late';
      const color = kind === 'right' ? R.sageText : kind === 'miss' ? R.vermilionText : R.textSecondary;
      return (
        <GapSlot
          kind={kind}
          height={top + boxHeight}
          top={0}
          fever={fever}
          reduceMotion={reduceMotion}
          shakeN={kind === 'miss' && shake && shake.key === `${li}:${pi}` ? shake.n : 0}
          onNode={(node) => slotRefs?.current.set(`${li}:${pi}`, node)}
        >
          <Ruby parts={rubyParts(p)} size={fontSize} readings={furigana} reserve={reserve} color={color} />
        </GapSlot>
      );
    }
    if (g && role !== 'prev') {
      const clue = mode === 'meaning' && role === 'cur' && p.gloss ? shortGlossMax(asSung(p), 18) : '';
      const width = Math.max(glyphs(p.surface) * fontSize + 8, clue ? glyphs(clue) * Type.xs * 0.62 + 14 : 0);
      const kind: SlotKind = pi === activeGap ? 'active' : hide ? 'bar' : 'open';
      return (
        <GapSlot
          kind={kind}
          width={width}
          height={boxHeight}
          top={top}
          fever={fever}
          reduceMotion={reduceMotion}
          shakeN={0}
          onNode={(node) => slotRefs?.current.set(`${li}:${pi}`, node)}
        >
          {clue ? (
            <Text maxFontSizeMultiplier={1.2} numberOfLines={1} style={styles.clue}>
              {clue}
            </Text>
          ) : null}
        </GapSlot>
      );
    }
    if (hide) {
      if (p.kind === 'word' && p.wordId != null) {
        return <View style={[styles.soft, { width: Math.max(fontSize, glyphs(p.surface) * fontSize - 4), height: Math.round(fontSize * 0.6), marginTop: top + Math.round(fontSize * 0.35) }]} />;
      }
      return (
        <Text maxFontSizeMultiplier={1.2} style={[styles.faint, { fontSize: Type.md, marginTop: top }]}>
          •
        </Text>
      );
    }
    const word = <Ruby parts={rubyParts(p)} size={fontSize} readings={furigana} reserve={reserve} bold={role === 'cur'} style={role === 'cur' ? LYRIC_SHADOW : undefined} color={role === 'cur' ? R.text : R.textSecondary} />;
    return echoes.includes(pi) ? <View style={styles.echo}>{word}</View> : word;
  };

  if (building && role === 'cur') {
    return (
      <View style={styles.chunks}>
        {building.chunks.map((chunk, n) =>
          n < building.used.length ? (
            <View key={n} style={styles.unit}>
              {chunk.map((pi) => (
                <Ruby key={pi} parts={rubyParts(pieces[pi])} size={fontSize} readings={furigana} reserve={reserve} style={LYRIC_SHADOW} />
              ))}
            </View>
          ) : (
            <View
              key={n}
              style={[
                styles.slot,
                n === building.used.length ? styles.slotActive : styles.slotOpen,
                { width: chunk.reduce((sum, pi) => sum + glyphs(pieces[pi].surface), 0) * fontSize, height: boxHeight, marginTop: top },
              ]}
            />
          ),
        )}
      </View>
    );
  }

  return (
    <View style={styles.line}>
      {wrapUnits(pieces).map((unit, un) => (
        <View key={un} style={styles.unit}>
          {unit.map((pi) => {
            const p = pieces[pi];
            const inGap = gapAt.has(pi) && role !== 'prev';
            const w = windows ? windows[pi] : null;
            const opacity =
              sweep && w && !inGap
                ? sweep.interpolate({ inputRange: [w.start, Math.max(w.end, w.start + 0.0001)], outputRange: [SWEEP_DIM, 1], extrapolate: 'clamp' })
                : 1;
            const gloss = complete && p.kind === 'word' && p.gloss ? shortGlossMax(asSung(p), 16) : '';
            return (
              <Animated.View key={pi} style={[styles.piece, { opacity }]}>
                {body(p, pi)}
                {glossRow ? (
                  // In the piece's own column, so a gloss wider than its word makes the column wider instead of drawing over the next one.
                  <Text maxFontSizeMultiplier={1.2} numberOfLines={1} style={styles.gloss}>
                    {gloss || ' '}
                  </Text>
                ) : null}
              </Animated.View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  line: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'flex-start',
    rowGap: 2,
  },
  unit: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  piece: {
    alignItems: 'center',
  },
  plain: {
    textAlign: 'center',
    fontFamily: Fonts.ui,
    color: R.textSecondary,
  },
  slot: {
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginHorizontal: 2,
    borderRadius: Radius.sm,
  },
  slotOpen: {
    backgroundColor: Game.slot,
  },
  slotBar: {
    backgroundColor: Game.slotBar,
  },
  slotActive: {
    backgroundColor: Game.slotActive,
  },
  slotFever: {
    backgroundColor: Game.slotFever,
  },
  slotRight: {},
  slotMiss: {
    backgroundColor: Game.missSlot,
  },
  slotLate: {
    backgroundColor: Game.slot,
  },
  chunks: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'flex-end',
    rowGap: Spacing.sm,
  },
  clue: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.xs,
    color: R.amberText,
  },
  soft: {
    marginHorizontal: 2,
    borderRadius: Radius.sm,
    backgroundColor: Game.soft,
  },
  faint: {
    fontFamily: Fonts.ui,
    color: R.textSecondary,
    marginHorizontal: 2,
  },
  echo: {
    borderBottomWidth: 3,
    borderBottomColor: R.sage,
  },
  gloss: {
    maxWidth: 120,
    marginTop: 2,
    paddingHorizontal: 2,
    lineHeight: Type.xs + 4,
    textAlign: 'center',
    fontFamily: Fonts.ui,
    fontSize: Type.xs,
    color: R.textSecondary,
  },
});
