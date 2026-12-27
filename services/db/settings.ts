import { PRACTICE_ROUND, PRACTICE_ROUND_MAX, writingSourceSetting, type WritingSourceSetting } from '@/types/review';
import { DEFAULT_SPEECH_OPTIONS, SPEECH_PITCH_RANGE, SPEECH_RATE_RANGE, type SpeechOptions } from '@/types/speech';

import { getDatabase } from './connection';
import type { Database } from './dbTypes';
import { markMemoriesToReplay, SCHEDULING_SETTINGS } from './memoryReplay';
import { runInTransactionAsync } from './transaction';

/** A stored settings object (user.db `settings`, JSON values); empty when missing or unreadable. */
export async function readSettingObject(key: string): Promise<Record<string, unknown>> {
  const row = await getDatabase().getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', key);
  return parseSettingObject(row?.value ?? null);
}

/** A stored setting's value as an object: {} when there is none or it isn't one. */
export function parseSettingObject(value: string | null): Record<string, unknown> {
  try {
    const parsed: unknown = value !== null ? JSON.parse(value) : {};
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export async function writeSettingObject(key: string, value: object): Promise<void> {
  // Queued: a write that joined an open sync or restore would be lost with its rollback or overwritten by it.
  await runInTransactionAsync(getDatabase(), (txn) => writeSettingObjectIn(txn, key, value));
}

/** `writeSettingObject` inside a transaction the caller runs. */
export async function writeSettingObjectIn(db: Database, key: string, value: object): Promise<void> {
  // When it changed: a sync keeps the newer of the two devices' settings, area by area.
  await db.runAsync(
    `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    key,
    JSON.stringify(value),
    new Date().toISOString(),
  );
  // A retention or parameters changed: memories already worked out are not what their reviews now replay to.
  if (SCHEDULING_SETTINGS.includes(key)) await markMemoriesToReplay(db);
}

/** An integer setting within [min, max], else the fallback. */
export function intSetting(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max ? value : fallback;
}

export function boolSetting(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

export function numberSetting(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max ? value : fallback;
}

const SPEECH_KEY = 'speech';

export async function getSpeechSettings(): Promise<SpeechOptions> {
  const stored = await readSettingObject(SPEECH_KEY);
  return {
    rate: numberSetting(stored.rate, ...SPEECH_RATE_RANGE, DEFAULT_SPEECH_OPTIONS.rate),
    pitch: numberSetting(stored.pitch, ...SPEECH_PITCH_RANGE, DEFAULT_SPEECH_OPTIONS.pitch),
    voice: typeof stored.voice === 'string' && stored.voice ? stored.voice : null,
    autoPlay: typeof stored.autoPlay === 'boolean' ? stored.autoPlay : DEFAULT_SPEECH_OPTIONS.autoPlay,
    answerAloud: boolSetting(stored.answerAloud, DEFAULT_SPEECH_OPTIONS.answerAloud),
  };
}

export async function updateSpeechSettings(changes: Partial<SpeechOptions>): Promise<SpeechOptions> {
  const next = { ...(await getSpeechSettings()), ...changes };
  await writeSettingObject(SPEECH_KEY, next);
  return next;
}

const UI_KEY = 'ui';

/**
 * One-off interface state, e.g. which introductions the learner has dismissed. Synced as one area (the newer device's
 * wins), so nothing per device goes here: when the last backup was made is in `device_state` (`getLastBackupAt`).
 */
export interface UiSettings {
  reviewIntroDismissed: boolean;
  /**
   * Where the Today tab's kanji of the day comes from (a list by name: `usableWritingSource`); independent of the
   * writing review's source. JLPT N5 until the learner picks one.
   */
  kanjiOfTheDaySource: WritingSourceSetting;
  /** Items in a practice round: the learner's last pick, offered again next time. */
  practiceCount: number;
  /** Verbs shown in the polite ます form in reviews and flashcards, until the learner has met the dictionary form. */
  politeVerbs: boolean;
  /** Furigana over the words in a list's Meanings review, until the learner can read the kanji. */
  listFurigana: boolean;
  /** Flashcard fronts show the reading from the start (furigana over a word, a kanji's readings). */
  cardFrontReading: boolean;
  /** The leg of the newest postcard the learner has opened: once it is seen, Tama naps again (docs/journey.md). */
  postcardSeenLeg: number;
}

export async function getUiSettings(): Promise<UiSettings> {
  const stored = await readSettingObject(UI_KEY);
  return {
    reviewIntroDismissed: boolSetting(stored.reviewIntroDismissed, false),
    kanjiOfTheDaySource: writingSourceSetting(stored.kanjiOfTheDaySource) ?? { kind: 'jlpt', level: 5 },
    practiceCount: intSetting(stored.practiceCount, 1, PRACTICE_ROUND_MAX, PRACTICE_ROUND),
    politeVerbs: boolSetting(stored.politeVerbs, true),
    listFurigana: boolSetting(stored.listFurigana, true),
    cardFrontReading: boolSetting(stored.cardFrontReading, false),
    postcardSeenLeg: intSetting(stored.postcardSeenLeg, 0, Number.MAX_SAFE_INTEGER, 0),
  };
}

export async function updateUiSettings(changes: Partial<UiSettings>): Promise<UiSettings> {
  const stored = await readSettingObject(UI_KEY);
  const next = { ...(await getUiSettings()), ...changes };
  // The default source is never stored as though the learner had picked it: saving another setting leaves it unset.
  const chosen = changes.kanjiOfTheDaySource ?? writingSourceSetting(stored.kanjiOfTheDaySource);
  const { kanjiOfTheDaySource: _default, ...others } = next;
  await writeSettingObject(UI_KEY, chosen ? next : others);
  return next;
}
