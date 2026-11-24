import { rebuildFlashcardMemory } from '@/services/db/flashcards';
import { getLastBackupAt } from '@/services/db/deviceState';
import { applyMemoryRuleOnce } from '@/services/db/memoryRule';
import { addListWordsToMyWordsOnce } from '@/services/db/myWords';
import { normalizeTimestampsOnce } from '@/services/db/timestamps';
import { pruneTombstones } from '@/services/db/tombstonePruning';
import { rebuildWritingMemory } from '@/services/db/writing';

import { runDailyFolderCopy } from '../data/backupFolder';
import { saveDailySafetyCopy } from '../data/safetyCopies';
import { loadSpeechSettings } from '../speech';
import { takeSnapshot, todayKey } from '../stats/collect';
import { recordSnapshot } from '../stats/store';
import { startDatabase } from '../db/client';
import type { WorkerStatus } from '../db/protocol';

/**
 * Opens the database, then prepares it as KanjiApp's startup does (services/db/startup.ts): cards and kanji
 * without an FSRS memory get one from their review history, never blocking the start. Then speech, today's safety copy and the daily copy to the backup folder.
 */
export async function boot(): Promise<WorkerStatus> {
  const status = await startDatabase();
  if (status.kind !== 'ready') return status;
  await normalizeTimestampsOnce().catch(() => undefined);
  await rebuildFlashcardMemory().catch(() => undefined);
  await rebuildWritingMemory().catch(() => undefined);
  await applyMemoryRuleOnce().catch(() => undefined);
  await addListWordsToMyWordsOnce().catch(() => undefined);
  await getLastBackupAt().catch(() => undefined);
  // Deletions older than a year are forgotten (docs/sync.md, "Deletions").
  await pruneTombstones().catch(() => undefined);
  await loadSpeechSettings().catch(() => undefined);
  void saveDailySafetyCopy();
  // And the chosen folder's: today's two files, if Chrome lets the folder be written (otherwise Data and Today ask for a click).
  void runDailyFolderCopy();
  // Today's known-words snapshot (docs/pc-reader.md 4.10), so the history grows without opening Stats.
  void takeSnapshot().then((snapshot) => recordSnapshot(todayKey(), snapshot)).catch(() => undefined);
  return status;
}
