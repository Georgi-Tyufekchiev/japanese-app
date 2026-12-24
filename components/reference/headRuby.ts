import type { FuriganaSegment } from '@/types/kanji';

const KANA = 'ぁ-ゖァ-ヺー';
/** Kana runs, the marks a reading may leave out, and everything else (kanji, digits). */
const RUNS = new RegExp(`[${KANA}]+|[〜・、／\\s]+|[^${KANA}〜・、／\\s]+`, 'g');
const KANA_RUN = new RegExp(`^[${KANA}]`);
const MARK_RUN = /^[〜・、／\s]/;

/** The marks that join alternatives (何人・何時), kept by the split. */
const JOINS = /([・、／])/;

/**
 * A head or a form with its own reading over the kanji alone (前に, まえに → 前[まえ]に): the reading is split at the
 * head's kana, so nothing is read that the data doesn't hold. Alternatives (何人・何時) are read one by one. Where the
 * split isn't the only one possible (な|んにん・なんじ), or the two don't line up (は read わ), the reading goes over the
 * whole of it.
 */
export function headSegments(head: string, reading?: string): FuriganaSegment[] {
  if (!reading || reading === head) return [{ text: head }];
  const heads = head.split(JOINS);
  const readings = reading.split(JOINS);
  if (heads.length > 1 && heads.length === readings.length) {
    return heads.flatMap((part, i) => (i % 2 ? [{ text: part }] : headSegments(part, readings[i].trim())));
  }
  const runs = head.match(RUNS) ?? [];
  const source = (group: string) =>
    `^${runs.map((run) => (MARK_RUN.test(run) ? `[${run}\\s]*` : KANA_RUN.test(run) ? `\\s*${run}\\s*` : group)).join('')}$`;
  const found = new RegExp(source('(.+?)')).exec(reading);
  // The shortest and the longest split agree only when there is one.
  const only = found && found.length > 1 && found.join('|') === new RegExp(source('(.+)')).exec(reading)?.join('|');
  if (!only) return [{ text: head, reading }];
  let group = 1;
  return runs.map((run) => (KANA_RUN.test(run) || MARK_RUN.test(run) ? { text: run } : { text: run, reading: found[group++] }));
}
