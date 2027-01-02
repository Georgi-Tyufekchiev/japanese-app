import { useEffect, useState } from 'react';

import { getDatabase } from '@/services/db/connection';
import { sentenceText } from '../db/sentenceIndex';
import { notAiSql } from '@/utils/exampleRanking';
import { isAiTranslation } from '@/utils/savedLines';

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

interface Match extends KnownEnglish { key: string; normalized: string }

export interface SentenceRecords {
  english: ReadonlyMap<string, KnownEnglish>;
  /** Trimmed input to the line supplying its English, or the newest match. */
  saved: ReadonlyMap<string, string>;
}

const NONE: SentenceRecords = { english: new Map(), saved: new Map() };

/** What is already held about these sentences: their saved lines and, for the dictionary's own examples, their English. */
export async function sentenceRecords(texts: readonly string[]): Promise<SentenceRecords> {
  if (!texts.length) return NONE;
  const wanted = JSON.stringify([...new Set(texts.map(sentenceText))]);
  const [lines, rows] = await Promise.all([
    getDatabase().getAllAsync<Match>(
      `SELECT s.key, x.normalized, s.translation, s.translation_by AS translationBy
       FROM reader_saved_text x JOIN mined_sentences s ON s.key = x.key
       WHERE x.normalized IN (SELECT value FROM json_each(?))
       ORDER BY s.created_at DESC, s.key`,
      wanted,
    ),
    getDatabase().getAllAsync<{ japanese: string; english: string }>(
      `SELECT japanese, english FROM sentences WHERE japanese IN (SELECT value FROM json_each(?)) AND ${notAiSql()}`,
      wanted,
    ),
  ]);
  const corpus = new Map<string, string>();
  for (const row of rows) if (!corpus.has(row.japanese)) corpus.set(row.japanese, row.english);
  const byText = new Map<string, Match[]>();
  for (const line of lines) {
    const group = byText.get(line.normalized);
    if (group) group.push(line);
    else byText.set(line.normalized, [line]);
  }
  const english = new Map<string, KnownEnglish>();
  const saved = new Map<string, string>();
  for (const input of texts) {
    const text = sentenceText(input);
    const matches = byText.get(text) ?? [];
    const found = pickEnglish(matches, corpus.get(text) ?? null);
    if (found) english.set(input.trim(), { translation: found.translation, translationBy: found.translationBy });
    const target = matches.find((line) => line === found) ?? matches[0];
    if (target) saved.set(input.trim(), target.key);
  }
  return { english, saved };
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
