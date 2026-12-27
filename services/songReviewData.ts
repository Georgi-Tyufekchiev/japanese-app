import { translationCredit } from '@/utils/dailyLines';
import { isHumanTranslation } from '@/utils/learningEvidence';
import { songPhrases } from '@/utils/reelsPhrases';
import { cardEnglish } from '@/utils/songEnglish';
import { reviewBasis, reviewFingerprint, reviewReferences, type ReviewTarget } from '@/utils/translationReview';

import { getSongHints } from './db/songHints';
import { loadReelSong, type ReelSong } from './db/songImport';
import { getSong, songListName } from './db/songs';
import { getSongTranslation } from './db/songTranslations';
import { getTranslationDecisions, type TranslationDecision } from './db/translationDecisions';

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
  target: ReviewTarget | null;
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
  return refs.map(({ key, group, line, before, after }) => {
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
    return { songId, key, basis, before, after, sourceCredit, sourceUrl, i: line.i, text: line.text, title, startMs: line.tMs ?? 0, original, english, decision, target };
  });
}
