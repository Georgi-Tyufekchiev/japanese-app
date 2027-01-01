import { useEffect, useState } from 'react';

import { getDatabase } from '@/services/db/connection';
import { getSavedLines } from '@/services/db/savedLines';
import { notAiSql } from '@/utils/exampleRanking';
import { isAiTranslation, type SavedLine } from '@/utils/savedLines';

/** English already held for a sentence. `translationBy` as on a saved line: null is a person's. */
export interface KnownEnglish {
  translation: string;
  translationBy: string | null;
}

/** A person's English before the AI's: a saved line's own, then the corpus's, then a saved line's AI one. */
export function pickEnglish(saved: readonly KnownEnglish[], corpus: string | null): KnownEnglish | null {
  const translated = saved.filter((l) => l.translation.trim());
  const human = translated.find((l) => !isAiTranslation(l.translationBy));
  if (human) return human;
  if (corpus) return { translation: corpus, translationBy: null };
  return translated[0] ?? null;
}

const same = (text: string) => text.normalize('NFC').trim();

export interface SentenceRecords {
  english: ReadonlyMap<string, KnownEnglish>;
  /** The texts that are already saved lines. */
  saved: ReadonlySet<string>;
}

const NONE: SentenceRecords = { english: new Map(), saved: new Set() };

/** What is already held about these sentences: their saved lines and, for the dictionary's own examples, their English. */
export async function sentenceRecords(texts: readonly string[]): Promise<SentenceRecords> {
  const wanted = texts.map(same);
  const [lines, rows] = await Promise.all([
    getSavedLines(),
    getDatabase().getAllAsync<{ japanese: string; english: string }>(
      `SELECT japanese, english FROM sentences WHERE japanese IN (SELECT value FROM json_each(?)) AND ${notAiSql()}`,
      JSON.stringify(wanted),
    ),
  ]);
  const byText = new Map<string, SavedLine[]>();
  for (const line of lines) byText.set(same(line.text), [...(byText.get(same(line.text)) ?? []), line]);
  const english = new Map<string, KnownEnglish>();
  for (const text of wanted) {
    const found = pickEnglish(byText.get(text) ?? [], rows.find((r) => r.japanese === text)?.english ?? null);
    if (found) english.set(text, found);
  }
  return { english, saved: new Set(wanted.filter((t) => byText.has(t))) };
}

/** `sentenceRecords` of what is on screen; bump `version` to read again. Keyed as the texts were given, trimmed. */
export function useSentenceRecords(texts: readonly string[], version = 0): SentenceRecords & { ready: boolean } {
  const key = JSON.stringify(texts);
  const [loaded, setLoaded] = useState<{ key: string; records: SentenceRecords } | null>(null);
  useEffect(() => {
    let active = true;
    sentenceRecords(JSON.parse(key) as string[]).then(
      (records) => active && setLoaded({ key, records }),
      () => active && setLoaded({ key, records: NONE }),
    );
    return () => {
      active = false;
    };
  }, [key, version]);
  const ready = loaded?.key === key;
  return { ...(ready ? loaded.records : NONE), ready };
}
