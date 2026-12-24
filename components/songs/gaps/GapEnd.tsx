import { Check, X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { Stamp } from '@/components/Celebrate';
import { FilledButton } from '@/components/FilledButton';
import { ListRow } from '@/components/ListRow';
import { SectionTitle } from '@/components/SectionTitle';
import { IconSize, Spacing, TextStyles, Type } from '@/constants/theme';
import { copyText } from '@/components/songs/reels/copy';
import { getSongSaveTo } from '@/services/db/deviceState';
import { myWordIdsAmong } from '@/services/db/myWords';
import { bumpMeet, getBests, recordBest, saveSongWord, undoSongWord, type SongWordReceipt } from '@/services/db/songs';
import { shortGlossMax, readableShare } from '@/utils/gapGame';
import { bestResult, gapLineOf, retryPlan, type RoundState, type RoundStep, type WordResult } from '@/utils/gapRound';
import { asSung } from '@/utils/lineBreakdown';
import { knowledgeOf, type WordKnowledge } from '@/utils/reelsFeed';

import { CountUp } from './GapFx';
import { GapReview } from './GapReview';
import { R } from './palette';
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
const SHARE_MS = 900;

/**
 * The review (phase 'review'), then the end screen (phase 'ended'), laid out as a drill's end (`DrillSummary`): the
 * stamp, the score, the round's words as rows, and the next step at the foot (Retry my misses first when there is one).
 */
export function GapEnd(props: EndProps) {
  if (props.round.phase === 'review') return <GapReview round={props.round} onStep={props.onStep} translation={props.translation ?? null} />;
  if (props.round.phase === 'ended' && props.round.end) return <EndScreen {...props} />;
  return null;
}

function EndScreen({ round, songId, knowledge, refreshKnowledge, reduceMotion, spanOf, showToast, onAgain, onRetry, onBack }: EndProps) {
  const end = round.end;
  const window = useWindowDimensions();
  const [know, setKnow] = useState<Knowledge>(knowledge);
  const [kept, setKept] = useState<ReadonlySet<number>>(() => new Set());
  const [newBest, setNewBest] = useState(false);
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

  // Once per round: the best share right, a meet for the saved words answered right, what the learner knows now. No review is logged.
  useEffect(() => {
    alive.current = true;
    if (done.current || !end) return;
    done.current = true;
    void (async () => {
      let previous: number | null = null;
      if (!end.retry) {
        try {
          previous = (await getBests([songId])).get(songId) ?? null;
        } catch {
          previous = null;
        }
      }
      const result = bestResult(end, previous);
      if (result.save) await recordBest(songId, round.level, result.percent).catch(() => false);
      if (alive.current) setNewBest(result.isNew);
      try {
        const mine = await myWordIdsAmong(end.rightWordIds);
        for (const id of end.rightWordIds) if (mine.has(id)) await bumpMeet(id);
      } catch {
        // a meet is a nicety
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
  const retry = !end.perfectRun && retryPlan(round) !== null;
  const stamp = !(window.height < SHORT_SCREEN);

  return (
    <View style={styles.page}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {stamp ? <Stamp phrase={end.perfectRun ? { ja: 'よくできました', en: 'Well done' } : { ja: 'がんばりました', en: 'Good effort' }} /> : null}

        <View style={styles.result}>
          <Text style={styles.score} accessibilityRole="header" accessibilityLabel={`${end.right} of ${end.asked} right`}>
            {end.right}
            <Text style={styles.of}>{` of ${end.asked} right`}</Text>
          </Text>
          {newBest ? <Text style={styles.newBest}>New best</Text> : null}
          <View style={styles.share} accessible accessibilityLabel={`Readable ${end.shareBefore}% to ${share.to}%`}>
            <Text style={styles.shareLabel}>Readable</Text>
            <Text style={styles.shareValue}>{`${end.shareBefore}%`}</Text>
            <Text style={styles.shareLabel} accessibilityElementsHidden>
              {'\u2192'}
            </Text>
            <CountUp from={share.from} to={share.to} ms={SHARE_MS} reduceMotion={reduceMotion} style={styles.shareValue} label={`${share.to}%`} />
          </View>
        </View>

        {words.length > 0 ? (
          <View>
            <View style={styles.wordsHead}>
              <SectionTitle style={styles.wordsTitle}>Words from this song</SectionTitle>
              <FilledButton label="Keep all" variant="plain" size="small" disabled={keepable.length === 0} onPress={() => void keep(keepable)} />
            </View>
            {words.map((word, n) => (
              <WordRow
                key={word.wordId}
                word={word}
                status={statusOf(word.wordId)}
                last={n === words.length - 1}
                onKeep={() => void keep([word])}
                onCopy={() => void copyText(word.piece.surface, showToast)}
              />
            ))}
          </View>
        ) : null}
      </ScrollView>

      <View style={styles.actions}>
        {retry ? <FilledButton label="Retry my misses" onPress={onRetry} /> : <FilledButton label="Play again" onPress={onAgain} />}
        <View style={styles.links}>
          {retry ? <FilledButton label="Play again" variant="plain" size="small" onPress={onAgain} /> : null}
          <FilledButton label="Back to songs" variant="plain" size="small" onPress={onBack} />
        </View>
      </View>
    </View>
  );
}

/** A word of the round: got or missed, the word over its English, and Keep (or what it already is). */
function WordRow({ word, status, last, onKeep, onCopy }: { word: WordResult; status: WordKnowledge; last: boolean; onKeep: () => void; onCopy: () => void }) {
  const piece = word.piece;
  const gloss = shortGlossMax(asSung(piece), 40);
  const markLabel = word.got ? 'Got it' : 'Missed';
  const have = status === 'learning' ? 'Saved' : 'Known';
  return (
    <ListRow
      title={piece.surface}
      titleNode={
        <View style={styles.wordText}>
          <Ruby parts={rubyParts(piece)} size={Type.xl} readings />
          <View style={styles.glossLine}>
            {gloss ? <Text style={styles.gloss}>{gloss}</Text> : null}
            {word.reviewed ? (
              <View accessible accessibilityLabel="Right in the review">
                <Check size={IconSize.sm} color={R.sageText} />
              </View>
            ) : null}
          </View>
        </View>
      }
      // a mark beside the colour
      leading={word.got ? <Check size={IconSize.sm} color={R.sageText} /> : <X size={IconSize.sm} color={R.vermilionText} />}
      accessory={
        status === 'new' ? (
          <FilledButton label="Keep" variant="outline" size="small" accessibilityLabel={`Keep ${piece.surface}`} onPress={onKeep} />
        ) : (
          <Text style={[styles.have, status === 'learning' && styles.saved]} accessibilityLabel={`${piece.surface}: ${have}`}>
            {have}
          </Text>
        )
      }
      onLongPress={onCopy}
      accessibilityHint="Hold to copy"
      accessibilityLabel={[markLabel, piece.surface, piece.reading, gloss].filter(Boolean).join(', ')}
      chevron={false}
      last={last}
    />
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  content: {
    gap: Spacing.lg,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.md,
  },
  result: {
    alignItems: 'center',
    gap: Spacing.xs,
  },
  score: {
    ...TextStyles.numeral,
    color: R.text,
  },
  of: {
    ...TextStyles.body,
    fontFamily: TextStyles.numeral.fontFamily,
    fontSize: Type.lg,
    color: R.textSecondary,
  },
  newBest: {
    ...TextStyles.sectionTitle,
    color: R.amberText,
  },
  share: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  shareLabel: {
    ...TextStyles.rowDetail,
    color: R.textSecondary,
  },
  shareValue: {
    ...TextStyles.sectionTitle,
    color: R.text,
    fontVariant: ['tabular-nums'],
  },
  wordsHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  wordsTitle: {
    flex: 1,
  },
  // on the row's left edge, not centred as a choice's word is
  wordText: {
    alignItems: 'flex-start',
  },
  glossLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  gloss: {
    ...TextStyles.rowDetail,
    flexShrink: 1,
    color: R.textSecondary,
  },
  have: {
    ...TextStyles.rowDetail,
    minWidth: 64,
    textAlign: 'center',
    color: R.textSecondary,
  },
  saved: {
    color: R.sageText,
  },
  actions: {
    paddingTop: Spacing.ms,
    gap: Spacing.sm,
  },
  links: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    columnGap: Spacing.md,
  },
});
