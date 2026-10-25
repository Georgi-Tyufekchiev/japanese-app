import type { Sense } from '@/types/kanji';
import { isAdverb } from '@/utils/adverbs';

/**
 * Word lists exported from dictionary apps (Shirabe Jisho: TSV or CSV), one word per line:
 * "spelling" <tab> "readings" <tab> "meanings". A word usually written in kana has an empty spelling
 * (トイレ); several readings are separated by commas (かばん, カバン). The meanings are not used: each row
 * is matched to a dictionary word, which brings its own. An optional fourth column names the row's kind
 * (verbs, adjectives, adverbs, nouns, expressions); otherwise the dictionary word decides (`wordKind`).
 */

/** The lists an import is split into. */
export type ImportKind = 'verbs' | 'adjectives' | 'adverbs' | 'nouns' | 'expressions';

export const IMPORT_KINDS: readonly ImportKind[] = ['verbs', 'adjectives', 'adverbs', 'nouns', 'expressions'];

export interface ImportRow {
  /** Line number in the file, from 1. */
  line: number;
  /** As written in the export; empty for a word written in kana. */
  spelling: string;
  readings: string[];
  meaning: string;
  /** From the optional fourth column. */
  kind?: ImportKind;
}

/** A fourth-column value as a kind: "verbs", "Verb", "Nouns & other words" ... */
function kindFromColumn(value: string | undefined): ImportKind | undefined {
  const text = (value ?? '').trim().toLowerCase();
  return IMPORT_KINDS.find((kind) => text.startsWith(kind.slice(0, -1)));
}

/**
 * Which list a dictionary word goes into: verbs and adjectives by how they conjugate (nouns + する stay
 * nouns), adverbs (ゆっくり), set phrases and interjections as expressions (ありがとう), the rest nouns.
 */
export function wordKind(word: { conjugation: string | null; senses: Sense[] }): ImportKind {
  const code = word.conjugation ?? '';
  if (code.startsWith('v') && code !== 'vs') return 'verbs';
  if (code.startsWith('adj')) return 'adjectives';
  if (isAdverb(word.senses)) return 'adverbs';
  const pos = word.senses[0]?.pos ?? [];
  if (pos.includes('exp') || pos.includes('int')) return 'expressions';
  return 'nouns';
}

/** Splits one line into fields: quoted fields may hold the separator and doubled quotes (""). */
function splitFields(line: string, separator: string): string[] {
  const fields: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"' && field.length === 0) quoted = true;
    else if (ch === separator) {
      fields.push(field);
      field = '';
    } else field += ch;
  }
  fields.push(field);
  return fields.map((f) => f.trim());
}

/** Rows of a TSV or CSV export (tabs win when a line has any). Lines without a spelling or reading are skipped. */
export function parseWordExport(text: string): ImportRow[] {
  const rows: ImportRow[] = [];
  text
    .replace(/^﻿/, '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .forEach((raw, index) => {
      if (!raw.trim()) return;
      const [spelling = '', readingText = '', meaning = '', kindText] = splitFields(raw, raw.includes('\t') ? '\t' : ',');
      const readings = readingText
        .split(/[,、，]/)
        .map((r) => r.trim())
        .filter(Boolean);
      if (!spelling && readings.length === 0) return;
      const kind = kindFromColumn(kindText);
      rows.push({ line: index + 1, spelling: spelling.normalize('NFC'), readings, meaning, ...(kind ? { kind } : {}) });
    });
  return rows;
}

/** A list name from the exported file's name: without its extension. */
export function listNameFromFile(fileName: string): string {
  return fileName.replace(/\.(tsv|csv|txt)$/i, '').trim() || 'Imported words';
}
