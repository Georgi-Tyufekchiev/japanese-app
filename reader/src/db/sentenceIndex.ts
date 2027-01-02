import type { Database } from '@sqlite.org/sqlite-wasm';

import { extractBracketReadings } from '@/utils/readingHints';

/** A sentence as its breakdown has it, so a line saved with readings in brackets (運命[さだめ]) is found by its plain text. */
export const sentenceText = (text: string) => extractBracketReadings(text.normalize('NFC')).text;

/** Connection-local so the phone schema and backups stay untouched. Trigger changes roll back with the write. */
export function indexSavedText(db: Database): void {
  db.createFunction('reader_normalize', (_ctx, value) => typeof value === 'string' ? sentenceText(value) : '');
  db.exec(`
    CREATE TEMP TABLE reader_saved_text (key TEXT PRIMARY KEY, normalized TEXT NOT NULL) WITHOUT ROWID;
    INSERT INTO reader_saved_text SELECT key, reader_normalize(text) FROM main.mined_sentences;
    CREATE INDEX temp.reader_by_text ON reader_saved_text(normalized);
    CREATE TEMP TRIGGER reader_insert AFTER INSERT ON main.mined_sentences BEGIN
      INSERT INTO reader_saved_text VALUES (NEW.key, reader_normalize(NEW.text))
        ON CONFLICT(key) DO UPDATE SET normalized = excluded.normalized;
    END;
    CREATE TEMP TRIGGER reader_update AFTER UPDATE OF key, text ON main.mined_sentences BEGIN
      DELETE FROM reader_saved_text WHERE key = OLD.key;
      INSERT INTO reader_saved_text VALUES (NEW.key, reader_normalize(NEW.text));
    END;
    CREATE TEMP TRIGGER reader_delete AFTER DELETE ON main.mined_sentences BEGIN
      DELETE FROM reader_saved_text WHERE key = OLD.key;
    END;
  `);
}
