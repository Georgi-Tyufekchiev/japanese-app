/**
 * Word lists exported from dictionary apps (Shirabe Jisho: TSV or CSV), one word per line:
 * "spelling" <tab> "readings" <tab> "meanings". A word usually written in kana has an empty spelling
 * (トイレ); several readings are separated by commas (かばん, カバン). The meanings are not used: each row
 * is matched to a dictionary word, which brings its own.
 */

export interface ImportRow {
  /** Line number in the file, from 1. */
  line: number;
  /** As written in the export; empty for a word written in kana. */
  spelling: string;
  readings: string[];
  meaning: string;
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
      const [spelling = '', readingText = '', meaning = ''] = splitFields(raw, raw.includes('\t') ? '\t' : ',');
      const readings = readingText
        .split(/[,、，]/)
        .map((r) => r.trim())
        .filter(Boolean);
      if (!spelling && readings.length === 0) return;
      rows.push({ line: index + 1, spelling: spelling.normalize('NFC'), readings, meaning });
    });
  return rows;
}

/** A list name from the exported file's name: without its extension. */
export function listNameFromFile(fileName: string): string {
  return fileName.replace(/\.(tsv|csv|txt)$/i, '').trim() || 'Imported words';
}
