import { kanjiIdFromLiteral } from '@/types/kanji';

import type { BackupSnapshot } from './backupFormat';
import type { Database } from './dbTypes';
import type { RefResolver } from './userTables';

/**
 * Which of the kanji and words some snapshots refer to are in this dictionary, asked in one statement for just those
 * ids (a restore reads every id of the dictionary). Records of the others are skipped, as a restore skips them.
 */
export class DictionaryRefs implements RefResolver {
  private readonly known = { kanji: new Set<number>(), words: new Set<number>() };
  private readonly asked = { kanji: new Set<number>(), words: new Set<number>() };

  async check(db: Pick<Database, 'getAllAsync'>, snapshots: readonly BackupSnapshot[]): Promise<void> {
    const kanji = new Set<number>();
    const words = new Set<number>();
    const ref = (literal: string | null, wordId: number | null) => {
      if (literal !== null) kanji.add(kanjiIdFromLiteral(literal));
      else if (wordId !== null) words.add(wordId);
    };
    for (const s of snapshots) {
      for (const r of s.leitner) ref(r.literal, null);
      for (const c of s.srsCards) ref(c.literal, c.wordId);
      for (const r of s.reviewLog) ref(r.literal, r.wordId);
      for (const r of s.customSentences) ref(r.literal, null);
      for (const l of s.customLists) {
        for (const k of l.kanji) ref(k, null);
        for (const w of l.words) ref(null, w);
      }
      for (const n of s.kanjiNotes) ref(n.literal, null);
      for (const n of s.wordNotes) ref(null, n.wordId);
      for (const w of s.myWords) ref(null, w.wordId);
      for (const w of s.wordStates) ref(null, w.wordId);
    }
    const newKanji = [...kanji].filter((id) => !this.asked.kanji.has(id));
    const newWords = [...words].filter((id) => !this.asked.words.has(id));
    if (newKanji.length === 0 && newWords.length === 0) return;
    const rows = await db.getAllAsync<{ word: number; id: number }>(
      `SELECT 0 AS word, id FROM kanji WHERE id IN (SELECT value FROM json_each(?))
       UNION ALL SELECT 1 AS word, id FROM words WHERE id IN (SELECT value FROM json_each(?))`,
      JSON.stringify(newKanji),
      JSON.stringify(newWords),
    );
    for (const id of newKanji) this.asked.kanji.add(id);
    for (const id of newWords) this.asked.words.add(id);
    for (const row of rows) (row.word === 0 ? this.known.kanji : this.known.words).add(row.id);
  }

  kanji(literal: string): number | null {
    const id = kanjiIdFromLiteral(literal);
    return this.known.kanji.has(id) ? id : null;
  }

  word(wordId: number): number | null {
    return this.known.words.has(wordId) ? wordId : null;
  }
}
