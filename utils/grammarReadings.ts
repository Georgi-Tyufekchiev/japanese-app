import { parseRubyText } from './ruby';
import { COUNTERS, dayReading, hourReading, minuteReading, MONTHS, yenReading } from './numbers';

/**
 * The sourced rules behind the readings of the grammar text that the dictionary can't settle by itself
 * (`scripts/grammar-furigana.js` writes them, `utils/__tests__/grammarFurigana.test.ts` pins them). Nothing here is a
 * guess: 何 follows the app's own note (utils/questions.ts, backed by Minna no Nihongo lesson 6 §3), and the number +
 * counter readings come from the tested tables in utils/numbers.ts.
 */

/** The kana that make 何 read なん: the た, だ and な rows (たちつてと, だぢづでど, なにぬねの). */
const NAN_BEFORE = /^[たちつてとだぢづでどなにぬねの]/;
/** Counters and units after 何 (何時, 何人, 何本, 何曜日, 何時間): 何 is なん before each. */
const COUNTER_AFTER = /^[時分秒人本枚冊匹個回階杯台歳才月日年週間円番号曜度倍軒足着頭羽]/;

/**
 * How 何 reads in a text: なん before です / だ / の and every sound of the た, だ and な rows, and before a counter;
 * なに otherwise (何を, 何か, 何も, 何が). `before` and `after` are the plain text around it. Two places in the notes
 * talk about 何 without a word after it: "after 3 and 何" (the counter rule of utils/numbers.ts: 何 + ぼん) and
 * "何 + unit" (utils/questions.ts: Ask with 何 in front of the unit): both are the counter use, なん.
 */
export function nanReading(before: string, after: string): 'なん' | 'なに' {
  if (NAN_BEFORE.test(after) || COUNTER_AFTER.test(after)) return 'なん';
  if (/\d and $/.test(before)) return 'なん';
  if (/^ (?:\+ unit|in front of the unit)/.test(after)) return 'なん';
  return 'なに';
}

/** A string of digits (half or full width) as a number. */
function toNumber(digits: string): number {
  return Number(digits.replace(/[０-９]/g, (d) => String(d.charCodeAt(0) - 0xff10)));
}

/**
 * The reading of a number written in digits with a counter after it (4時, 7月, 3本, 10分, 500円), from utils/numbers.ts,
 * or null where that file has none (a count over ten, a length of time such as 3時間, a year). A counter that is not
 * in the file is not guessed.
 */
export function counterReading(digits: string, counter: string, next = ''): string | null {
  const n = toNumber(digits);
  if (!Number.isInteger(n) || n < 0 || next === '間') return null;
  try {
    switch (counter) {
      case '時':
        return n >= 1 && n <= 24 ? hourReading(n) : null;
      case '月':
        return n >= 1 && n <= 12 ? MONTHS[n - 1] : null;
      case '日':
        return n >= 1 && n <= 31 ? dayReading(n) : null;
      case '分':
        return n >= 1 && n <= 59 ? minuteReading(n) : null;
      case '円':
        return n >= 1 ? yenReading(n) : null;
      default: {
        const counted = COUNTERS.find((c) => c.symbol === counter);
        // つ is a kana counter, not a kanji after a digit.
        return counted && n >= 1 && n <= 10 ? counted.readings[n - 1][0] : null;
      }
    }
  } catch {
    return null;
  }
}

/** A run of Japanese text: kana, kanji, the long mark and the iteration marks (the unit the dictionary breakdown reads). */
export const JAPANESE_RUN = /[ぁ-ゖァ-ヺー々〆ヶ㐀-䶿一-鿿豈-﫿]+/gu;
const KANJI = /[㐀-䶿一-鿿豈-﫿々〆ヶ]/u;
/** Before a run: a note about the reading of a kanji ("the reading of 来 changes"). */
const READING_OF = /readings? of $/;
/** After a run: a note that says the reading itself ("何も is read なにも"). */
const IS_READ = /^[ぁ-ゖー]*\s+(?:is|are)\s+read\s+[ぁ-ゖー]+/;

/**
 * Why a run of Japanese is left without furigana though it has a kanji, or null: the note is about that kanji's reading
 * and says it, so a reading over it would only repeat the point. `before` and `after` are the plain text around the run.
 */
export function readingStatedReason(before: string, after: string): string | null {
  if (READING_OF.test(before)) return 'the note is about this kanji’s reading';
  if (IS_READ.test(after)) return 'the note states the reading itself';
  return null;
}

/**
 * The kanji of a text (ruby bracket syntax) that have no reading and no excuse: not under a ruby base, not in a run the
 * note itself is about (`readingStatedReason`), and not a counter after a digit that utils/numbers.ts has no reading for
 * (a year, 13月, 11本) or that the note reads beside it (4時 よじ).
 */
export function unreadKanji(text: string): string[] {
  const found: string[] = [];
  for (const segment of parseRubyText(text)) {
    if (segment.reading !== undefined) continue;
    for (const m of segment.text.matchAll(JAPANESE_RUN)) {
      const run = m[0];
      if (!KANJI.test(run)) continue;
      const at = m.index ?? 0;
      const before = segment.text.slice(0, at);
      const after = segment.text.slice(at + run.length);
      if (readingStatedReason(before, after)) continue;
      let excused = 0;
      const digits = /([0-9０-９]+)$/.exec(before)?.[1];
      if (digits) {
        const rest = run.slice(1);
        const reading = counterReading(digits, run[0], rest[0]);
        if (reading === null && rest[0] !== '間') {
          // Nothing in utils/numbers.ts for it: the counter (or unit, 時間) stays plain, up to the first kana.
          const lead = Array.from(run).findIndex((ch) => !KANJI.test(ch));
          excused = lead === -1 ? run.length : lead;
        } else if (reading !== null && new RegExp(`^\\s?${reading}`).test(rest + after)) excused = 1;
      }
      Array.from(run).forEach((ch, i) => {
        // ヶ itself is read が or か by the note beside it, so it stays plain; the kanji around it (霞ヶ関) are read.
        if (i >= excused && ch !== 'ヶ' && KANJI.test(ch)) found.push(ch);
      });
    }
  }
  return found;
}
