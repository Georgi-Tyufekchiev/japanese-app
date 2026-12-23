# Example words: the word score, reading binding and word JLPT levels

Built 19 November 2026 (fixes 1–5 of the example-word review; the score and levels in dictionary schema 9). Status and
open items: section 6 here and `docs/work-plan.md` item 3a. The measurements were made on `assets/dict.db` with the
JMdict priority tags re-read from `.etl-cache/JMdict_e.gz`, the archived tanos lists, and wordfreq's `large_ja` (spike
scripts, not kept).

## 1. The check set

139 kanji with the words a beginner's textbook teaches first for them (N5–N4, many kanji, verbs, adjectives and
compounds): `services/db/__tests__/fixtures/example-words-check.txt`. Any listed word counts as a hit. It is a test
fixture of words, never shown to the learner.

Four measures, each out of 139:
- **row first**: a listed word is first in its own reading row (the kanji page).
- **row top 3**: a listed word is shown in its row (3 per reading).
- **cue**: the writing cue (first word of 2+ characters with a reading binding) is a listed word.
- **back top 3**: a listed word is among the first three words of 2+ characters (the kanji card back).

| Ordering | Row first | Row top 3 | Cue | Back top 3 |
|---|---|---|---|---|
| Before: `rank, jlpt DESC, len, id`, LIMIT 60 | 75 | 114 | 47 | 70 |
| Penalties, then `usage DESC, rank` | 124 | 136 | 112 | 135 |
| **usage + `ichi1` + Waller level (built)** | **135** | **139** | **131** | **139** |
| the built score + wordfreq | 134 | 138 | 131 | 138 |

What the numbers say:
- The penalties and usage do most of the work.
- The newspaper tags make it worse (食事 over 食べる, 教育 over 教える). They stay in `rank` for search and the
  breakdown, and out of the example score.
- wordfreq helps only without the Waller list. With it, it adds nothing, and it counts surface forms (MeCab splits
  食べ|る). Left out.
- The Waller level gives the largest gain, but it is partly circular: 195 of the 200 listed words are on its N5/N4
  lists. Read it as "textbook words rise".
- The level weights are not fragile (N5/N4 bonuses of 2/1, 3/2 and 5/3 give 130, 131 and 132 cues).

## 2. The score

### 2.1 Signals and order

Per word, independent of the kanji:

```
score = ln(1 + usage) + 1.5 × ichi1 + level bonus     (N5 3, N4 2, N3 1, otherwise 0)
```

- `usage`: the Tanaka count in `words.usage`. `ichi1`: the JMdict `ke_pri` of the spelling, or the `re_pri` of a
  kana-only word's reading. The level: `vocab_jlpt` (section 4).
- `learn_rank` is the position in this order, 1 first: (1) words usually written in kana (`uk`) last; (2) spellings
  with digits or Latin letters; (3) words with `sens`, `derog`, `vulg`, `arch`, `obs` or `hist` in the first sense;
  (4) within a tier, `score DESC`, then `rank`, then length, then `id`.
- Every word gets a `learn_rank`, less common words too. Queries still filter `common = 1` where they did before.

### 2.2 Where it lives

- `scripts/etl/wordScore.js` (pure): `wordScore(word)` and `learnRanks(words)`; the weights are one exported constant,
  `WORD_SCORE`.
- `scripts/etl/jmdict.js` keeps the priority tags on each word record; `priorityRank` and `rank` are unchanged.
- `words.learn_rank INTEGER NOT NULL` (indexed, `idx_words_learn`) and `words.vocab_jlpt INTEGER` (section 4), in
  `scripts/etl/database.js`. Schema 9, shared with the sentence score (`docs/example-sentences.md` 3.4).

### 2.3 How the queries use it

- **`getWordsForKanji`** (`services/db/queries.ts`) orders by `learn_rank`. The entry and per-reading windows stay. The
  learner-first ordering of the cue and card back (`utils/exampleWords.ts`) reads the query's order.
- **New word cards** used to order by `learn_rank` with one spelling per entry (the `includeWords` block of
  `services/db/flashcards.ts`). Since November 2026 the app makes no word cards by itself: new word cards come only
  from My words, in the order they were added.
- **Left as they are**: search and the breakdown (`rank`, `usage`); drills (`WORD_POOL`, the kanji estimate `jlpt`); the
  Words tab's `BEGINNER_ORDER` (pinned in `queries.integration.test.js`); the daily games; `core_rank` (by usage, used by
  course presets and game levels, pinned by `coursePresets.integration.test.js`).

### 2.4 Shared approach with the sentence score

Both scores are computed in the ETL in one pure module with the weights in one exported constant, stored as an integer
order column (a plain `ORDER BY` on the phone), and measured by a hand-made fixture with floors, not exact pins. Neither
trains on the breakdown eval's held-out sentences (`EVAL_EVERY`).

## 3. `matchReading` fixes

`matchReading(kanji, rt, following, atStart)` (`scripts/etl/furigana.js`) picks the kun'yomi a kanji takes in a word.
The scoring is below; the highest wins, and on a tie the first in KANJIDIC order wins.

### 3.1 The faults that were fixed

- **Empty prefix**: a one-kana okurigana (け of わ.け) had an empty "all but the last kana" prefix, so any hiragana after
  the kanji scored 2. 分かり tied わ.け with わ.かる.
- **Ties**: 出来る (来 + る) gave き.たす, き.たる and き score 0; the first won.
- **Affix markers were ignored**: 出かける bound to で.る only through the empty prefix.

### 3.2 The rule

With `k` the okurigana length minus one:

| Case | Score |
|---|---|
| The okurigana appears in full | 3 + length |
| `k > 0`: the first `k` kana appear, then hiragana, or the okurigana ends in る (煮え立つ, 駆け回る) | 2 + 0.1·k |
| `k = 0`: the next kana conjugates the okurigana (む → み, う → わ, っ after う/つ/る, ん after ぬ/ぶ/む, い after く/ぐ/る, any kana after い or る) | 2 |
| No okurigana, nothing follows or a kanji follows | 1 |
| No okurigana, hiragana follows (出来る: き before る) | 0.5 |
| `k = 0`, hiragana follows but doesn't conjugate (last resort) | 0.2 |
| Otherwise | 0 |

The affix rule: a reading with a leading `-` (a suffix) loses 1 when the kanji starts the word; one with a trailing `-`
(a prefix) loses 1 when nothing follows. `words.js` passes `atStart` (`position === 0`).

### 3.3 Effect

473 of 61,951 bindings changed, 200 of them in common words. All were checked and are corrections (分かり, 分かれ目, 出来る,
下さい → くだ.さる, 出会い → で.る, 待ち合わせ → あ.わせる, 場合 → -あい, 居間 → い.る, 離れ → はな.れる, 駆け込む → か.ける,
お知らせ → し.らせる, and the 見せる compounds). The breakdown doesn't read `word_kanji`, so `breakdown:eval` is unchanged.

### 3.4 Tests

`scripts/etl/__tests__/etl.test.js` (the `matchReading` block) has the existing rows plus the 分, 来, 出, 下, 合 and 居
cases; `queries.integration.test.js` pins 出来る's 来 binding as き and 分かり's 分 binding as わ.かる.

### 3.5 Absorbed okurigana, on before kun, words without alignment (November 2026)

- **Absorbed okurigana**: when no kun'yomi's stem matches, the furigana may be the whole listed reading (引当 あて →
  あ.て, 0.6), the stem plus part of the okurigana with the rest following (詰らない つま → つ.まる, the rest's score),
  or a verb's 連用形 / an ichidan or adjective stem (売上 うり → う.る, 受付 うけ → う.ける, 0.4). Untyped bindings
  1217 → 575 (what is left is mostly jukujikun and irregular forms: お父さん とう, お腹 なか).
- **On before kun**: a matching on'yomi used to win outright (死ぬ → シ). Now a kun'yomi wins when its okurigana fits
  (score 2 and up), except a conjugated fit before a particle (死の灰) and after a kanji bound to its on'yomi unless the
  furigana is voiced (必死になって stays シ, 無駄死に is し.に-). KANJIDIC's X.する / X.じる kun entries count
  (煎じる → せん.じる). `onyomiWhereKunFits` 160 → 3.
- **Words JmdictFurigana has no line for** (`alignFurigana`): the spelling's kana anchor the reading (可愛[かわい]がる,
  真[ま]っ赤[か]); a kanji run is split per kanji only when exactly one split matches every kanji's readings
  (打[うち]合[あわ]せ), else it keeps one segment; such kanji are bound only to a reading they match. Digit spellings
  stay whole. `fallbackWholeWord` 211 → 45.

## 4. Word JLPT levels

### 4.1 The licence

tanos.co.uk (Jonathan Waller's JLPT Resources) does not resolve today. The Wayback Machine copy of its "Use my data!"
page (<https://web.archive.org/web/20210122121139/https://www.tanos.co.uk/jlpt/sharing/>, © Jonathan Waller) says
everything on the site that isn't sold is licensed Creative Commons "BY" (use it for anything, credit the site). The
statement names no CC version, so it is cited as "Creative Commons BY". The lists are Waller's estimates: the JLPT has
published no lists since 2010.

### 4.2 Import

- **Sources** (`scripts/etl/sources.js`): the five archived vocabulary pages, N5 to N1, cached as `.etl-cache/tanos-n<level>.html`
  (archive snapshot timestamps as the version).
- **Parse** (`scripts/etl/tanos.js`, pure): rows with 3 cells (kanji, kana, English); the link row is skipped; cells are
  split on the list separators and whitespace; the kanji cell may be empty.
- **Match** through the entries' forms: with kanji variants, the entries that have a kanji and a kana variant; kana only,
  the kana-only word of that reading, else the single entry with that form. Every word of a matched entry gets the level;
  a row on two lists takes the easier one. About 99% of the N5–N3 rows match. `vocab_jlpt` is null for words on no list;
  the kanji-based estimate stays in `jlpt`.
- **The meaning cell (23 December 2026):** a kana-only row goes to the entry whose meaning the third cell names, among every entry read
  so (かぎ "key" is 鍵, not かぎ "hook"; コート "coat, tennis court" is both). Without a match the older rule above holds.
- **Reviewed rows** (`scripts/etl/data/tanosReviewed.json`): the 64 rows the meaning rule changed, and five the lists misspell (uncle's
  kanji on おじいさん), were read one by one against the lists and JMdict; the file decides them, each with its reason. The list's
  English comes from an old dictionary that merged words spelt alike, so its second meanings are mostly rare look-alikes (ファン
  "fun", カード "curd"): those get no level, and stay searchable. A row that spells two words (いい / よい, より / ほう, キロ / キログラム)
  keeps both. と and し get none. `db:build` writes any other row the meaning changes to `.etl-cache/tanos-decisions.json`: read
  it, add it to the file, build again. `validate.js` prints `review:` lines for the everyday N5 words.
- **する verbs and rare words (23 December 2026):** a row like さんぽする takes the noun 散歩 (勉強, 掃除, 練習 and コピー were N3 for want of
  it). An entry that is not common and never used takes nothing from a row an everyday entry matches (妻 "gable", the novel 坊っちゃん).
- **Tests**: `scripts/etl/__tests__/tanos.test.js` (small HTML fixture: link row, `見る  観る`, `・する`, an empty kanji
  cell, a homograph matched to both entries).

### 4.3 Showing it

- `vocabJlpt` on the word types, mapped in `services/db/queries.ts`.
- `components/WordPage.tsx` shows `JLPT N${vocabJlpt}`, nothing when null, so 好き and 友達 say N5, not ≈ N3. The same in
  `components/WordListRow.tsx`, and in Onigi Reader's `WordPane.tsx` and `WordsView.tsx`.
- The Words tab filter and `BEGINNER_ORDER` keep the kanji estimate (section 6).
- **Credit**: `THIRD_PARTY_NOTICES.md` (a dictionary-table row), the Settings attribution in `app/settings.tsx`
  ("Word JLPT levels from Jonathan Waller's JLPT Resources (tanos.co.uk, CC BY)."), and the reader's `DataView.tsx`.

## 5. Tests and checks

- `services/db/__tests__/exampleWords.integration.test.js` runs section 1 on the built `dict.db` with floors (row first
  ≥ 132, row top 3 ≥ 137, cue ≥ 127, back top 3 ≥ 137) and checks 好き and 友達 have `vocab_jlpt` 5.
- `coursePresets.integration.test.js` and `open.integration.test.ts` (reader) follow the schema; `breakdown:eval` is
  unchanged.

## 6. Open for the learner

- **The Words tab JLPT filter and beginner order**: keep the kanji estimate, or move to the word's own level? With the
  word level, "N5" would list Waller's N5 words, and words on no list would go under "No level".
- **The N3 bonus**: kept (it helps the next level), or N5–N4 only? Not measured: the check set is N5–N4.
- **`core_rank` on the score**: course presets and game levels would follow the textbook order more closely, but their
  pinned tests would change. Not proposed now.
- **wordfreq**: left out; revisit only if the Waller list is dropped.
