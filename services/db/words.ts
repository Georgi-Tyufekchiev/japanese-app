import type { Word, WordRow } from '@/types/kanji';
import type { WordFilters, WordGroupFilter } from '@/types/words';

import { ADVERB_SQL } from '@/utils/adverbs';
import { usuallyKana } from '@/utils/grammarNotes';

import { getDatabase } from './connection';
import { toWord } from './queries';
import { knowledgeSql } from './wordStates';
import { escapeLike, ftsPrefixMatch, parseSearchQuery } from './search';

/**
 * The Words tab: verbs, adjectives and adverbs, one row per dictionary entry (its most common spelling).
 * Word groups come from words.conjugation (see utils/conjugation.ts).
 */

type SqlParam = string | number | null;

const GROUP_SQL: Record<WordGroupFilter, string> = {
  all: `((w.conjugation IS NOT NULL AND w.conjugation <> 'vs') OR (${ADVERB_SQL}))`,
  verb: "w.conjugation GLOB 'v*' AND w.conjugation <> 'vs'",
  adjective: "w.conjugation GLOB 'adj-*'",
  'u-verb': "w.conjugation GLOB 'v5*'",
  'ru-verb': "(w.conjugation GLOB 'v1*' OR w.conjugation = 'vz')",
  irregular: "w.conjugation = 'vk'",
  'suru-verb': "w.conjugation IN ('vs-i', 'vs-s')",
  'suru-noun': "w.conjugation = 'vs'",
  'i-adjective': "w.conjugation IN ('adj-i', 'adj-ix')",
  'na-adjective': "w.conjugation = 'adj-na'",
  'no-adjective': "w.conjugation = 'adj-no'",
  adverb: `(${ADVERB_SQL})`,
  // 勉強 (also a する verb) counts as a noun; a first sense of n, n-suf, n-adv...
  noun: "(w.conjugation IS NULL OR w.conjugation = 'vs') AND json_extract(w.senses, '$[0].pos[0]') LIKE 'n%'",
};

/**
 * Beginner order: the word's own level (`vocab_jlpt`, Waller's lists) from N5 down to N1, then words on no list.
 * Most common first within each.
 */
const BEGINNER_ORDER = `COALESCE(w.vocab_jlpt, 0) DESC, w.rank, w.id`;

function filterClauses(filters: WordFilters, anyKind: boolean): { where: string[]; params: SqlParam[] } {
  // A list can hold any word (a lesson's nouns too): with a list, "all" means all of its words. A search
  // with "all" looks through every word (nouns too); browsing shows verbs, adjectives and adverbs.
  const where = (filters.list !== 'all' || anyKind) && filters.group === 'all' ? [] : [GROUP_SQL[filters.group]];
  const params: SqlParam[] = [];
  if (filters.list === 'mine') where.push('w.id IN (SELECT word_id FROM my_words)');
  else if (filters.list !== 'all') {
    where.push('w.id IN (SELECT word_id FROM word_list_items WHERE list_id = ?)');
    params.push(filters.list);
  }
  if (filters.jlpt === 'none') where.push('w.vocab_jlpt IS NULL');
  else if (filters.jlpt !== 'all') {
    where.push('w.vocab_jlpt = ?');
    params.push(filters.jlpt);
  }
  if (filters.kanji === 'started') {
    where.push(`NOT EXISTS (
      SELECT 1 FROM word_kanji wk LEFT JOIN writing_progress wp ON wp.kanji_id = wk.kanji_id
       WHERE wk.word_id = w.id AND wp.kanji_id IS NULL)`);
  }
  if (filters.known === 'not-known') where.push(`${knowledgeSql('w.id')} <> 'known'`);
  else if (filters.known === 'met')
    where.push(`(${knowledgeSql('w.id')} <> 'new' OR EXISTS (SELECT 1 FROM word_list_items i WHERE i.word_id = w.id))`);
  else if (filters.known === 'known' || filters.known === 'learning' || filters.known === 'new') {
    where.push(`${knowledgeSql('w.id')} = ?`);
    params.push(filters.known);
  }
  return { where, params };
}

interface SqlPart {
  sql: string;
  params: SqlParam[];
}

interface QueryOptions {
  /**
   * A search: every kind of word with the "all" group (nouns too), and less common words too. A list always
   * shows all of its words.
   */
  everything?: boolean;
  /** Narrows the filters further (search). */
  where?: SqlPart;
  /** Sorts before the beginner order (exact matches first). */
  first?: SqlPart;
  limit: number;
  offset?: number;
}

/**
 * Matching words, one spelling per dictionary entry: the most common one that passes the filters
 * (分かる rather than 解る).
 */
async function queryWords(
  filters: WordFilters,
  { everything = false, where, first, limit, offset = 0 }: QueryOptions,
): Promise<Word[]> {
  const clauses = filterClauses(filters, everything);
  if (!everything && filters.list === 'all') clauses.where.push('w.common = 1');
  if (where) clauses.where.push(where.sql);
  const rows = await getDatabase().getAllAsync<WordRow>(
    `SELECT w.*, ${knowledgeSql('w.id')} AS knowledge FROM (
       SELECT w.*, ROW_NUMBER() OVER (PARTITION BY w.id / 100 ORDER BY w.rank, w.id) AS spelling
         FROM words w
        WHERE ${clauses.where.length > 0 ? clauses.where.join(' AND ') : '1'}
     ) w
     WHERE spelling = 1
     ORDER BY ${first ? `${first.sql}, ` : ''}${BEGINNER_ORDER}
     LIMIT ? OFFSET ?`,
    ...clauses.params,
    ...(where?.params ?? []),
    ...(first?.params ?? []),
    limit,
    offset,
  );
  return rows.map(toWord);
}

/** A page of verbs and adjectives in beginner order. */
export async function browseWords(filters: WordFilters, limit: number, offset: number): Promise<Word[]> {
  return queryWords(filters, { limit, offset });
}

/**
 * A page of every kind of word (nouns and less common words too, unlike the Words tab's browsing), one spelling
 * per entry, in beginner order: Onigi Reader's Words table, usually with `known: 'met'`.
 */
export async function browseAllWords(filters: WordFilters, limit: number, offset: number): Promise<Word[]> {
  return queryWords(filters, { everything: true, limit, offset });
}

/**
 * Searches within the filters (every word with the "all" group): kanji input matches spellings containing it,
 * kana and romaji match readings (prefix, exact match first), English matches meanings.
 */
export async function searchWordsInGroup(query: string, filters: WordFilters, limit: number): Promise<Word[]> {
  const text = query.normalize('NFC').trim();
  const { kanji, meaningTokens, readingTokens } = parseSearchQuery(text);

  if (kanji.length > 0) {
    return queryWords(filters, {
      everything: true,
      where: { sql: "w.word LIKE ? ESCAPE '\\'", params: [`%${escapeLike(text)}%`] },
      first: { sql: 'w.word = ? DESC', params: [text] },
      limit,
    });
  }

  const fts = (match: string | null, first?: SqlPart) =>
    match
      ? queryWords(filters, {
          everything: true,
          where: { sql: 'w.id IN (SELECT rowid FROM words_fts WHERE words_fts MATCH ?)', params: [match] },
          first,
          limit,
        })
      : Promise.resolve([]);
  const [byReading, byMeaning] = await Promise.all([
    fts(ftsPrefixMatch(['reading'], readingTokens), { sql: 'w.reading = ? DESC', params: [readingTokens.join('')] }),
    fts(ftsPrefixMatch(['meanings'], meaningTokens)),
  ]);
  const seen = new Set<number>();
  return [...byReading, ...byMeaning].filter((w) => !seen.has(w.id) && seen.add(w.id)).slice(0, limit);
}

/**
 * The dictionary word for each spelling (and reading, when a spelling has several: 私 わたし / わたくし),
 * keyed by `text` or `text|reading`. Kana spellings also match words usually written in kana
 * (これ -> 此れ). The most common word wins.
 */
export async function findWordsFor(entries: readonly { text: string; reading?: string }[]): Promise<Map<string, Word>> {
  const texts = JSON.stringify([...new Set(entries.map((e) => e.text))]);
  const rows = await getDatabase().getAllAsync<WordRow>(
    `SELECT * FROM words
      WHERE (word IN (SELECT value FROM json_each(?)) OR reading IN (SELECT value FROM json_each(?))) AND common = 1
      ORDER BY usage DESC, rank, id`,
    texts,
    texts,
  );
  const words = rows.map(toWord);
  const found = new Map<string, Word>();
  for (const { text, reading } of entries) {
    const match = words.find(
      (w) =>
        (w.word === text || (w.reading === text && (w.word === w.reading || usuallyKana(w.senses)))) &&
        (reading === undefined || w.reading === reading),
    );
    if (match) found.set(reading === undefined ? text : `${text}|${reading}`, match);
  }
  return found;
}

/**
 * Common words read the same as the word (another entry, not another spelling of it), most used first: what a
 * card that keeps slipping may be mixed up with.
 */
export async function getWordsSharingReading(wordId: number, limit = 4): Promise<Word[]> {
  const rows = await getDatabase().getAllAsync<WordRow>(
    `SELECT o.*, ${knowledgeSql('o.id')} AS knowledge
       FROM words w JOIN words o ON o.reading = w.reading AND o.id / 100 <> w.id / 100
      WHERE w.id = ? AND o.common = 1
      ORDER BY o.usage DESC, o.id
      LIMIT ?`,
    wordId,
    limit,
  );
  return rows.map(toWord);
}

/**
 * The learner's own verbs (in My words, on a flashcard, or marked known), the most recently studied first: the Verb
 * forms page's "Your verb". Verbs as the Words tab's verb group counts them (a noun + する is a noun).
 */
export async function getLearnerVerbs(limit = 200): Promise<Word[]> {
  const rows = await getDatabase().getAllAsync<WordRow>(
    `SELECT w.* FROM (
       SELECT word_id AS id, added_at AS at FROM my_words
       UNION ALL SELECT ref_id, COALESCE(last_reviewed_at, created_at) FROM srs_cards WHERE kind IN ('word', 'wordprod')
       UNION ALL SELECT word_id, updated_at FROM word_states WHERE state = 'known'
     ) a JOIN words w ON w.id = a.id
     WHERE ${GROUP_SQL.verb}
     GROUP BY w.id
     ORDER BY MAX(a.at) DESC, w.id
     LIMIT ?`,
    limit,
  );
  return rows.map(toWord);
}
