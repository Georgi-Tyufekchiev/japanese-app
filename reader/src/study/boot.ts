import { rebuildFlashcardMemory } from '@/services/db/flashcards';
import { rebuildWritingMemory } from '@/services/db/writing';

import { saveDailySafetyCopy } from '../data/safetyCopies';
import { loadSpeechSettings } from '../speech';
import { takeSnapshot, todayKey } from '../stats/collect';
import { recordSnapshot } from '../stats/store';
import { startDatabase } from '../db/client';
import type { WorkerStatus } from '../db/protocol';

/**
 * Opens the database, then prepares it as KanjiApp's startup does (services/db/startup.ts): cards and kanji
 * without an FSRS memory get one from their review history, never blocking the start. Then speech and today's safety copy.
 */
export async function boot(): Promise<WorkerStatus> {
  const status = await startDatabase();
  if (status.kind !== 'ready') return status;
  await rebuildFlashcardMemory().catch(() => undefined);
  await rebuildWritingMemory().catch(() => undefined);
  await loadSpeechSettings().catch(() => undefined);
  void saveDailySafetyCopy();
  // Today's known-words snapshot (docs/pc-reader.md 4.10), so the history grows without opening Stats.
  void takeSnapshot().then((snapshot) => recordSnapshot(todayKey(), snapshot)).catch(() => undefined);
  return status;
}
