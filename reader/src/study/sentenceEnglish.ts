import { useEffect, useState } from 'react';

import { getDatabase } from '@/services/db/connection';
import { notAiSql } from '@/utils/exampleRanking';
import { isAiTranslation, type SavedLine } from '@/utils/savedLines';

import type { LineContext } from '../ai/context';
import { keptInContext } from '../ai/kept';
import { sentenceText } from '../db/sentenceIndex';
import { sourceTitle } from './mined/sources';

/** English already held for a sentence. `translationBy` as on a saved line: null is a person's. */
export interface KnownEnglish {
  translation: string;
  translationBy: string | null;
  /** Said with English that is not the line's own: whose it is. A line's own has none. */
  from?: string;
}

export const DICTIONARY_EXAMPLE = 'Dictionary example';

/** A person's English before the AI's: a saved line's own, then the corpus's, then a saved line's AI one. */
export function pickEnglish(saved: readonly KnownEnglish[], corpus: string | null): KnownEnglish | null {
  const translated = saved.filter((l) => l.translation.trim());
  const human = translated.find((l) => !isAiTranslation(l.translationBy));
  if (human) return human;
  if (corpus) return { translation: corpus, translationBy: null };
  return translated[0] ?? null;
}

interface Match extends KnownEnglish, Pick<SavedLine, 'sourceKind' | 'sourceRef' | 'sourceTitle'> { key: string; normalized: string }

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
      `SELECT s.key, x.normalized, s.translation, s.translation_by AS translationBy,
         s.source_kind AS sourceKind, s.source_ref AS sourceRef, s.source_title AS sourceTitle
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
    const lines = matches.map((line) => ({ ...line, from: `From ${sourceTitle(line)}` }));
    const found = pickEnglish(lines, corpus.get(text) ?? null);
    // What is no saved line's is the dictionary's.
    const at = lines.findIndex((line) => line === found);
    if (found) english.set(input.trim(), { translation: found.translation, translationBy: found.translationBy, from: at < 0 ? DICTIONARY_EXAMPLE : lines[at].from });
    const target = matches[at] ?? matches[0];
    if (target) saved.set(input.trim(), target.key);
  }
  return { english, saved };
}

/**
 * The other English held for a text, to set beside the one shown: a kept ✦ translation beside a person's, a person's
 * beside the AI's. Only what is stored is read, for this text in the context its card would show; nothing is asked of
 * the AI. With the AI off (`ai`), its kept answers are not shown here either.
 */
export async function otherEnglish(text: string, context: LineContext | null, shown: KnownEnglish, ai: boolean, get?: Parameters<typeof keptInContext>[2]): Promise<KnownEnglish | null> {
  try {
    if (isAiTranslation(shown.translationBy)) {
      const person = (await sentenceRecords([text])).english.get(text.trim());
      return person && !isAiTranslation(person.translationBy) ? person : null;
    }
    if (!ai) return null;
    const kept = await keptInContext(text, context, get);
    return kept && kept.translation !== shown.translation ? { translation: kept.translation, translationBy: kept.by, from: 'AI translation' } : null;
  } catch {
    return null;
  }
}

type Loaded = { key: string; records: SentenceRecords; failed?: true };

/** A read that failed leaves what was already read of the same texts; with nothing read, it is no answer. */
export const afterFailure = (before: Loaded | null, key: string): Loaded => (before?.key === key ? before : { key, records: NONE, failed: true });

/** `ready`: read, so what is not in the records is not held. `failed`: nobody knows; never to be taken for that. */
export function recordsState(loaded: Loaded | null, key: string): SentenceRecords & { ready: boolean; failed: boolean } {
  const held = loaded?.key === key ? loaded : null;
  return { ...(held?.records ?? NONE), ready: held !== null && !held.failed, failed: held?.failed === true };
}

/** `sentenceRecords` of what is on screen; bump `version` to read again. Keyed as the texts were given, trimmed. */
export function useSentenceRecords(texts: readonly string[], version = 0): SentenceRecords & { ready: boolean; failed: boolean } {
  const key = JSON.stringify(texts);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  useEffect(() => {
    let active = true;
    sentenceRecords(JSON.parse(key) as string[]).then(
      (records) => active && setLoaded({ key, records }),
      () => active && setLoaded((before) => afterFailure(before, key)),
    );
    return () => {
      active = false;
    };
  }, [key, version]);
  return recordsState(loaded, key);
}
