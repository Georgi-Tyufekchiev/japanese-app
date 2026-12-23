import { Check, X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { SquishPressable } from '@/components/Motion';
import { Fonts, IconSize, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';
import { copyText } from '@/components/songs/reels/copy';
import { getSongSaveTo } from '@/services/db/deviceState';
import { myWordIdsAmong } from '@/services/db/myWords';
import { bumpMeet, getBest, recordBest, saveSongWord, undoSongWord, type SongWordReceipt } from '@/services/db/songs';
import { shortGlossMax, readableShare } from '@/utils/gapGame';
import { bestResult, gapLineOf, retryPlan, type RoundState, type RoundStep, type WordResult } from '@/utils/gapRound';
import { asSung } from '@/utils/lineBreakdown';
import { knowledgeOf, type WordKnowledge } from '@/utils/reelsFeed';

import { CountUp } from './GapFx';
import { GapReview } from './GapReview';
import { Game, R } from './palette';
import { Ruby, rubyParts } from './Ruby';

type Knowledge = ReadonlyMap<number, WordKnowledge>;

interface EndProps {
  round: RoundState;
  /** The song's id in the database (the round only has its slug). */
  songId: number;
  /** The song's line translations by line index (`SongLine.i`); null: none. */
  translation?: Readonly<Record<number, string>> | null;
  /** What the learner knew when the round started; the end reads it again. */
  knowledge: Knowledge;
  refreshKnowledge: () => Promise<Knowledge>;
  reduceMotion: boolean;
  /** The times a word's line is kept with (the clip for a song with a video, else the lyric's own). */
  spanOf: (li: number) => { startMs: number; endMs: number };
  /** The screen's toast; with `undo` it has an Undo button. */
  showToast: (text: string, undo?: () => void) => void;
  /** Applies a step of the round (review answers). */
  onStep: (step: RoundStep) => void;
  onAgain: () => void;
  onRetry: () => void;
  onBack: () => void;
}

/** Under this height the stamp is left out, so the numbers stay in sight (the prototype's short-screen rule). */
const SHORT_SCREEN = 720;
const SEAL_SIZE = 100;
const STAMP_DELAY_MS = 200;
const STAMP_MS = 320;
const RANK_DELAY_MS = 520;
const RANK_MS = 420;
const SCORE_MS = 1000;
const SHARE_MS = 900;

/** The review (phase 'review'), then the end screen (phase 'ended'). */
export function GapEnd(props: EndProps) {
  if (props.round.phase === 'review') return <GapReview round={props.round} onStep={props.onStep} translation={props.translation ?? null} />;
  if (props.round.phase === 'ended' && props.round.end) return <EndScreen {...props} />;
  return null;
}

const RANK_COLOR = { S: R.amberText, A: R.sageText, B: R.indigoText, C: R.textSecondary } as const;

function EndScreen({ round, songId, knowledge, refreshKnowledge, reduceMotion, spanOf, showToast, onAgain, onRetry, onBack }: EndProps) {
  const end = round.end;
  const window = useWindowDimensions();
  const [know, setKnow] = useState<Knowledge>(knowledge);
  const [kept, setKept] = useState<ReadonlySet<number>>(() => new Set());
  const [best, setBest] = useState<{ isBest: boolean; best: number } | null>(null);
  const [share, setShare] = useState({ from: end?.shareBefore ?? 0, to: end?.shareBefore ?? 0 });
  const alive = useRef(true);
  const done = useRef(false);
  const saving = useRef(new Set<number>());
  const receipts = useRef(new Map<number, SongWordReceipt>());
  const latest = useRef({ refreshKnowledge, round });
  useEffect(() => {
    latest.current = { refreshKnowledge, round };
  });

  const reread = async () => {
    try {
      const next = await latest.current.refreshKnowledge();
      if (!alive.current) return;
      setKnow(next);
      const after = readableShare(latest.current.round.song, next);
      setShare((s) => (s.to === after ? s : { from: s.to, to: after }));
    } catch {
      // the lists stay as they were
    }
  };

  // Once per round: the best score, the pips of the saved words answered right, what the learner knows now. No review is logged.
  useEffect(() => {
    alive.current = true;
    if (done.current || !end) return;
    done.current = true;
    void (async () => {
      let previous: number | null = null;
      if (!end.retry) {
        try {
          previous = (await getBest(songId, round.level, round.mode))?.score ?? null;
        } catch {
          previous = null;
        }
      }
      const result = bestResult(end, previous);
      if (result.isBest) await recordBest(songId, round.level, round.mode, end.score, end.rank).catch(() => false);
      if (alive.current) setBest(result);
      try {
        const mine = await myWordIdsAmong(end.rightWordIds);
        for (const id of end.rightWordIds) if (mine.has(id)) await bumpMeet(id);
      } catch {
        // pips are a nicety
      }
      await reread();
    })();
    return () => {
      alive.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const statusOf = (id: number): WordKnowledge => (kept.has(id) ? 'learning' : knowledgeOf(know, id));
  const keepable = (end?.words ?? []).filter((w) => statusOf(w.wordId) === 'new');

  const takeBack = async (list: readonly SongWordReceipt[]) => {
    for (const receipt of [...list].reverse()) await undoSongWord(receipt).catch(() => undefined);
    for (const receipt of list) receipts.current.delete(receipt.wordId);
    if (alive.current) {
      setKept((set) => {
        const next = new Set(set);
        for (const receipt of list) next.delete(receipt.wordId);
        return next;
      });
    }
    await reread();
    showToast('Taken back');
  };

  const keep = async (words: readonly WordResult[]) => {
    const saved: SongWordReceipt[] = [];
    let failed = false;
    // Where Reels' Save puts words too, so they don't land in two places.
    const to = await getSongSaveTo().catch(() => 'song' as const);
    for (const word of words) {
      const id = word.wordId;
      const li = gapLineOf(round, id);
      if (li === null || saving.current.has(id) || kept.has(id)) continue;
      saving.current.add(id);
      try {
        const span = spanOf(li);
        const receipt = await saveSongWord({ songId, wordId: id, lineText: round.song.lines[li].text, startMs: Math.round(span.startMs), endMs: Math.round(span.endMs), to });
        receipts.current.set(id, receipt);
        saved.push(receipt);
        if (alive.current) setKept((set) => new Set(set).add(id));
      } catch {
        failed = true;
      } finally {
        saving.current.delete(id);
      }
    }
    if (failed) showToast('Could not save');
    if (saved.length === 0) return;
    showToast(saved.length === 1 ? 'Saved' : `Saved ${saved.length} words`, () => void takeBack(saved));
    await reread();
  };

  if (!end) return null;
  const words = end.words;
  const retry = end.miss > 0 && retryPlan(round) !== null;
  const phrase = end.perfectRun ? 'よくできました' : 'がんばりました';
  const half = Math.ceil(phrase.length / 2);
  const stamp = !(window.height < SHORT_SCREEN);

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.hero}>
        {stamp ? <Seal top={phrase.slice(0, half)} bottom={phrase.slice(half)} label={end.perfectRun ? 'Stamp: Well done' : 'Stamp: Good effort'} reduceMotion={reduceMotion} /> : null}
        <Rank rank={end.rank} reduceMotion={reduceMotion} />
      </View>

      <View style={styles.scoreRow}>
        <CountUp from={0} to={end.score} ms={SCORE_MS} reduceMotion={reduceMotion} style={styles.score} label={`Score ${end.score}`} />
        {best?.isBest ? (
          <View style={styles.newBest} accessible accessibilityLabel="New best">
            <Text style={styles.newBestLabel}>New best</Text>
          </View>
        ) : best && !end.retry && best.best > 0 ? (
          <Text style={styles.bestOld}>{`Best ${best.best.toLocaleString('en-US')}`}</Text>
        ) : null}
      </View>

      <View style={styles.stats}>
        <Stat label="Max combo" value={`x${end.maxCombo}`} />
        <Stat label="Accuracy" value={`${end.accuracy}%`} />
        <View style={[styles.stat, styles.statWide]} accessible accessibilityLabel={`Readable ${end.shareBefore}% to ${share.to}%`}>
          <View style={styles.shareRow}>
            <Text style={styles.statValue}>{`${end.shareBefore}%`}</Text>
            <Text style={styles.arrow} accessibilityElementsHidden>
              {' \u2192 '}
            </Text>
            <CountUp from={share.from} to={share.to} ms={SHARE_MS} reduceMotion={reduceMotion} suffix="%" style={styles.statValue} label={`${share.to}%`} />
          </View>
          <Text style={styles.statLabel}>Readable</Text>
        </View>
      </View>

      <View
        style={styles.counts}
        accessible
        accessibilityLabel={`Perfect ${end.perfect}, Great ${end.great}, Good ${end.good}, Miss ${end.miss}${end.echo ? `, Echo ${end.echo}` : ''}`}
      >
        <Text style={[styles.count, styles.cPerfect]}>{`Perfect ${end.perfect}`}</Text>
        <Text style={[styles.count, styles.cGreat]}>{`Great ${end.great}`}</Text>
        <Text style={[styles.count, styles.cGood]}>{`Good ${end.good}`}</Text>
        <Text style={[styles.count, styles.cMiss]}>{`Miss ${end.miss}`}</Text>
        {end.echo ? <Text style={[styles.count, styles.cGreat]}>{`Echo ${end.echo}`}</Text> : null}
      </View>

      <View style={styles.actions}>
        <SquishPressable onPress={onAgain} accessibilityRole="button" style={[styles.button, styles.primary]}>
          <Text style={styles.primaryLabel}>Play again</Text>
        </SquishPressable>
        {retry ? (
          <SquishPressable onPress={onRetry} accessibilityRole="button" style={styles.button}>
            <Text style={styles.label}>Retry my misses</Text>
          </SquishPressable>
        ) : null}
        <Pressable onPress={onBack} accessibilityRole="button" style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
          <Text style={styles.linkLabel}>Back to songs</Text>
        </Pressable>
      </View>

      {words.length > 0 ? (
        <View style={styles.words}>
          <View style={styles.wordsHead}>
            <Text style={styles.wordsTitle} accessibilityRole="header">
              Words from this song
            </Text>
            <SquishPressable
              onPress={() => void keep(keepable)}
              disabled={keepable.length === 0}
              accessibilityRole="button"
              accessibilityLabel="Keep all"
              accessibilityState={{ disabled: keepable.length === 0 }}
              style={[styles.small, keepable.length === 0 && styles.off]}
            >
              <Text style={styles.smallLabel}>Keep all</Text>
            </SquishPressable>
          </View>
          {words.map((word) => (
            <WordRow key={word.wordId} word={word} status={statusOf(word.wordId)} onKeep={() => void keep([word])} onCopy={() => void copyText(word.piece.surface, showToast)} />
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${label} ${value}`}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

/** The round red stamp: it lands (a quick scale and fade), or just stands there with Reduce Motion. */
function Seal({ top, bottom, label, reduceMotion }: { top: string; bottom: string; label: string; reduceMotion: boolean }) {
  const [t] = useState(() => new Animated.Value(reduceMotion ? 1 : 0));
  useEffect(() => {
    if (reduceMotion) {
      t.setValue(1);
      return;
    }
    const run = Animated.timing(t, { toValue: 1, duration: STAMP_MS, delay: STAMP_DELAY_MS, easing: Easing.in(Easing.quad), useNativeDriver: true });
    run.start();
    return () => run.stop();
  }, [reduceMotion, t]);
  const motion = reduceMotion ? undefined : { opacity: t, transform: [{ rotate: '-8deg' }, { scale: t.interpolate({ inputRange: [0, 1], outputRange: [3.2, 1] }) }] };
  return (
    <Animated.View style={[styles.seal, !motion && styles.sealStill, motion]} accessible accessibilityRole="image" accessibilityLabel={label}>
      <View style={styles.sealIn}>
        <Text style={styles.sealText}>{top}</Text>
        <Text style={styles.sealText}>{bottom}</Text>
      </View>
    </Animated.View>
  );
}

/** The rank letter pops in after the stamp. */
function Rank({ rank, reduceMotion }: { rank: keyof typeof RANK_COLOR; reduceMotion: boolean }) {
  const [t] = useState(() => new Animated.Value(reduceMotion ? 1 : 0));
  useEffect(() => {
    if (reduceMotion) {
      t.setValue(1);
      return;
    }
    const run = Animated.timing(t, { toValue: 1, duration: RANK_MS, delay: RANK_DELAY_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    run.start();
    return () => run.stop();
  }, [reduceMotion, t]);
  const motion = reduceMotion ? undefined : { opacity: t.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }), transform: [{ scale: t.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }] };
  return (
    <Animated.View style={motion} accessible accessibilityLabel={`Rank ${rank}`}>
      <Text maxFontSizeMultiplier={1.2} style={[styles.rank, { color: RANK_COLOR[rank] }]}>
        {rank}
      </Text>
    </Animated.View>
  );
}

function WordRow({ word, status, onKeep, onCopy }: { word: WordResult; status: WordKnowledge; onKeep: () => void; onCopy: () => void }) {
  const piece = word.piece;
  const gloss = shortGlossMax(asSung(piece), 40);
  const markLabel = word.got ? 'Got it' : 'Missed';
  return (
    <View style={[styles.row, word.got ? styles.rowGot : styles.rowLost]}>
      <View accessible accessibilityLabel={markLabel} style={styles.mark}>
        {word.got ? <Check size={IconSize.sm} color={R.sageText} /> : <X size={IconSize.sm} color={R.vermilionText} />}
      </View>
      <Pressable onLongPress={onCopy} accessibilityHint="Hold to copy" style={styles.rowWord}>
        <Ruby parts={rubyParts(piece)} size={Type.xl} readings />
      </Pressable>
      <View style={styles.rowMeta}>
        {piece.reading ? <Text style={styles.rowReading}>{piece.reading}</Text> : null}
        <View style={styles.rowGlossLine}>
          {gloss ? <Text style={styles.rowGloss}>{gloss}</Text> : null}
          {word.reviewed ? (
            <View accessible accessibilityLabel="Right in the review">
              <Check size={IconSize.sm} color={R.sageText} />
            </View>
          ) : null}
        </View>
      </View>
      {status === 'new' ? (
        <SquishPressable onPress={onKeep} accessibilityRole="button" accessibilityLabel={`Keep ${piece.surface}`} style={styles.small}>
          <Text style={styles.smallLabel}>Keep</Text>
        </SquishPressable>
      ) : (
        <Text style={status === 'learning' ? styles.saved : styles.known} accessibilityLabel={`${piece.surface}: ${status === 'learning' ? 'Saved' : 'Known'}`}>
          {status === 'learning' ? 'Saved' : 'Known'}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
  },
  content: {
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.xs,
  },
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.lg,
  },
  seal: {
    width: SEAL_SIZE,
    height: SEAL_SIZE,
    padding: Spacing.xs + 1, // the gap between the two borders of the stamp
    borderWidth: 4,
    borderColor: R.vermilion,
    borderRadius: Radius.lg,
  },
  sealStill: {
    transform: [{ rotate: '-8deg' }],
  },
  sealIn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: R.vermilion,
    // Concentric: the outer 16, less its 4 border and 5 padding, is about 7: the nearest token.
    borderRadius: Radius.sm,
  },
  sealText: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.lg,
    lineHeight: Math.round(Type.lg * 1.3),
    color: R.vermilionText,
  },
  rank: {
    fontFamily: Fonts.uiBold,
    fontSize: 92,
    lineHeight: 104,
  },
  scoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  score: {
    fontSize: Type.display,
    lineHeight: Math.round(Type.display * 1.2),
  },
  newBest: {
    paddingHorizontal: Spacing.sm + Spacing.xs,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.pill,
    backgroundColor: R.amberFill,
  },
  newBestLabel: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.sm,
    color: R.onAmberFill,
  },
  bestOld: {
    fontFamily: Fonts.ui,
    fontSize: Type.md,
    color: R.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  stats: {
    flexDirection: 'row',
    alignSelf: 'stretch',
    gap: Spacing.sm,
  },
  stat: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.md,
    backgroundColor: Game.stage,
  },
  statWide: {
    flex: 1.6,
  },
  shareRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  statValue: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.xl,
    color: R.text,
    fontVariant: ['tabular-nums'],
  },
  statLabel: {
    fontFamily: Fonts.ui,
    fontSize: Type.xs,
    color: R.textSecondary,
  },
  arrow: {
    fontFamily: Fonts.ui,
    fontSize: Type.md,
    color: R.textSecondary,
  },
  counts: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    columnGap: Spacing.md,
  },
  count: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.md,
    lineHeight: Math.round(Type.md * 1.4),
    fontVariant: ['tabular-nums'],
  },
  cPerfect: { color: R.amberText },
  cGreat: { color: R.sageText },
  cGood: { color: R.textSecondary },
  cMiss: { color: R.vermilionText },
  actions: {
    alignSelf: 'stretch',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  button: {
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Game.choiceBorder,
    backgroundColor: Game.choice,
  },
  primary: {
    backgroundColor: R.indigoFill,
    borderColor: R.indigoFill,
  },
  label: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.lg,
    color: R.text,
  },
  primaryLabel: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.lg,
    color: R.onSolid,
  },
  link: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkLabel: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.md,
    color: R.textSecondary,
  },
  words: {
    alignSelf: 'stretch',
    gap: Spacing.sm,
    marginTop: Spacing.sm,
  },
  wordsHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  wordsTitle: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.md,
    color: R.text,
  },
  small: {
    minHeight: 44,
    minWidth: 64,
    paddingHorizontal: Spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Game.choiceBorder,
    backgroundColor: Game.choice,
  },
  smallLabel: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.sm,
    color: R.text,
  },
  off: {
    opacity: 0.4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.xs,
    paddingLeft: Spacing.sm,
    paddingRight: Spacing.xs,
    borderRadius: Radius.md,
    borderLeftWidth: 4,
    backgroundColor: Game.stage,
  },
  rowGot: {
    borderLeftColor: R.sage,
  },
  rowLost: {
    borderLeftColor: R.vermilion,
  },
  mark: {
    width: IconSize.sm,
    alignItems: 'center',
  },
  rowWord: {
    minWidth: 56,
  },
  rowMeta: {
    flex: 1,
    minWidth: 0,
  },
  rowReading: {
    fontFamily: Fonts.ui,
    fontSize: Type.xs,
    color: R.textSecondary,
  },
  rowGlossLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  rowGloss: {
    flexShrink: 1,
    fontFamily: Fonts.ui,
    fontSize: Type.sm,
    color: R.text,
  },
  saved: {
    minWidth: 64,
    textAlign: 'center',
    fontFamily: Fonts.uiBold,
    fontSize: Type.sm,
    color: R.sageText,
  },
  known: {
    minWidth: 64,
    textAlign: 'center',
    fontFamily: Fonts.uiBold,
    fontSize: Type.sm,
    color: R.textSecondary,
  },
  pressed: {
    opacity: PRESSED_OPACITY,
  },
});
