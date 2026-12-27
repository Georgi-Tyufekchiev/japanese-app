import { translationCredit } from '@/utils/dailyLines';
import { isHumanTranslation } from '@/utils/learningEvidence';
import { songPhrases } from '@/utils/reelsPhrases';
import type { FeedLine } from '@/utils/reelsFeed';
import { cardEnglish } from '@/utils/songEnglish';
import { otherGroups, reviewBasis, reviewFingerprint, reviewReferences, reviewRuns, type ReviewTarget } from '@/utils/translationReview';

import { getSongHints } from './db/songHints';
import { loadReelSong, type ReelSong } from './db/songImport';
import { getSong, songListName } from './db/songs';
import { getSongTranslation } from './db/songTranslations';
import { getTranslationDecisions, type TranslationDecision } from './db/translationDecisions';
import { getNoVerdicts, getTranslationReviews, hasReviewAnswers } from './reviewCache';

export interface SongReviewData {
  songId: number;
  key: string;
  basis: string;
  i: number;
  text: string;
  title: string;
  startMs: number;
  before: string[];
  after: string[];
  original: string | null;
  sourceCredit?: string | null;
  sourceUrl?: string | null;
  english: string | null;
  decision: TranslationDecision | null;
  /** Wordings made for these lines when they were grouped otherwise: offered, never applied. */
  earlier?: { i: number; text: string; wording: string }[];
  target: ReviewTarget | null;
}

/** The learner's wordings by the lyric each was made for, however the lines are grouped now. */
export async function getSongWordings(songId: number, loaded?: ReelSong) {
  const song = loaded ?? await loadReelSong(songId);
  const stored = song ? await getSong(songId) : null;
  if (!song || !stored?.lrc) return [];
  const runs = reviewRuns(stored.lrclibId, stored.lrc, song.lines);
  const decisions = await getTranslationDecisions(runs.map((run) => run.key));
  return runs.flatMap((run) => {
    const decision = decisions.get(run.key);
    return decision?.text && decision.kind !== 'reset' ? [{ ...run, decision }] : [];
  });
}

/** Resolve by span before collapsing repeats. Neither explanations nor learner edits affect phrase grouping. */
export async function getSongReviewData(songId: number, loaded?: ReelSong): Promise<SongReviewData[]> {
  const song = loaded ?? await loadReelSong(songId);
  if (!song) return [];
  const stored = await getSong(songId);
  if (!stored?.lrc) return [];
  const own = await getSongTranslation(songId);
  const hints = await getSongHints(songId);
  const title = songListName(song);
  const phrases = songPhrases(song.lines, isHumanTranslation(own) ? own?.lines : undefined);
  const refs = reviewReferences(stored.lrclibId, stored.lrc, phrases);
  const decisions = await getTranslationDecisions(refs.map((ref) => ref.key));
  const wordings = await getSongWordings(songId, song);
  const rows = refs.map(({ key, group, line, before, after }): SongReviewData => {
    const base = cardEnglish(line, own, hints?.lines);
    const original = base?.text ?? null;
    const sourceCredit = base?.by === 'human' && own ? translationCredit(own.source)
      : base?.by === 'pc' ? 'Onigi Reader' : base?.by === 'apple' ? 'Apple' : null;
    const sourceUrl = base?.by === 'human' ? own?.url ?? null : null;
    const basis = reviewBasis(group, base?.by ?? null, original);
    const decision = decisions.get(key) ?? null;
    const choice = decision && decision.kind !== 'reset' ? decision : null;
    const english = choice?.text ?? original;
    const source = choice && choice.kind !== 'reset' ? choice.kind : base?.by;
    const active = choice ? reviewBasis(group, source ?? null, english) : basis;
    const target = english && source ? {
      key, basis: active, fingerprint: reviewFingerprint(active), title, text: line.text, english, source, before, after,
    } : null;
    const earlier = decision ? [] : wordings
      .filter((w) => w.key !== key && w.i <= (line.until ?? line.i) && w.until >= line.i)
      .map((w) => ({ i: w.i, text: w.text, wording: w.decision.text! }));
    return { ...(earlier.length ? { earlier } : {}), songId, key, basis, before, after, sourceCredit, sourceUrl, i: line.i, text: line.text, title, startMs: line.tMs ?? 0, original, english, decision, target };
  });
  await keepPaidReviews(rows, stored.lrclibId, stored.lrc, song, phrases);
  return rows;
}

/** A target with no answer of its own takes the identity of one paid for when the lines around it were grouped otherwise. */
async function keepPaidReviews(rows: SongReviewData[], lrclibId: number, lrc: string, song: ReelSong, phrases: readonly FeedLine[]): Promise<void> {
  const answered = async (fingerprints: string[]) => new Set([...(await getTranslationReviews(fingerprints)).keys(), ...(await getNoVerdicts(fingerprints))]);
  const known = await answered(rows.flatMap((row) => (row.target ? [row.target.fingerprint] : [])));
  const orphans = rows.filter((row) => row.target && !known.has(row.target.fingerprint));
  if (!orphans.length || !(await hasReviewAnswers())) return;
  const others = orphans.map((row) => {
    const phrase = phrases.find((p) => p.i === row.i)!;
    const id = `${lrclibId} ${row.i} ${row.target!.basis}`;
    let found = alternatives.get(id);
    if (!found) {
      found = otherGroups(lrclibId, lrc, song.lines, phrase).map((group) => {
        const basis = reviewBasis(group, row.target!.source, row.target!.english);
        return { basis, fingerprint: reviewFingerprint(basis) };
      });
      if (alternatives.size > 2000) alternatives.clear();
      alternatives.set(id, found);
    }
    return { row, found };
  });
  const paid = await answered(others.flatMap((o) => o.found.map((f) => f.fingerprint)));
  for (const { row, found } of others) {
    const same = found.find((f) => paid.has(f.fingerprint));
    if (same) row.target = { ...row.target!, ...same };
  }
}

/** Hashing every grouping again on each read of a song is wasted: the same lyric and English give the same ones. */
const alternatives = new Map<string, { basis: string; fingerprint: string }[]>();
