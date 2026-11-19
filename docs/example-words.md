# Example words: the word score, reading binding and word JLPT levels

Design (19 November 2026) for fixes 4 and 5 of the example-word review: an ETL score that orders a kanji's example
words and the automatic new word flashcards, the `matchReading` fixes in `scripts/etl/furigana.js`, and word-level
JLPT from Jonathan Waller's lists. Fixes 1–3 (the query-only order in `getWordsForKanji`, the cue and card back in
`utils/exampleWords.ts`, the reading rows) are built separately; this design replaces only their frequency part.

The measurements were made on `assets/dict.db` (dictionary schema 8) with the JMdict priority tags re-read from
`.etl-cache/JMdict_e.gz`, the archived tanos lists, and wordfreq's `large_ja` (spike scripts, not kept).

## 1. The check set

139 kanji with the words a beginner's textbook teaches first for them (N5–N4, many kanji, verbs, adjectives and
compounds). Any listed word counts as a hit. It is a test fixture of words, never shown to the learner.

行 行く|銀行|旅行 · 来 来る|来週|来年|来月 · 見 見る|見せる · 食 食べる|食べ物 · 飲 飲む|飲み物 · 書 書く · 読 読む ·
話 話す|電話 · 聞 聞く|新聞 · 言 言う · 買 買う|買い物 · 会 会う|会社 · 出 出る|出かける|出す · 入 入る|入れる ·
休 休む|休み · 待 待つ · 立 立つ · 売 売る · 使 使う · 作 作る · 思 思う · 知 知る · 持 持つ · 帰 帰る · 起 起きる ·
寝 寝る · 着 着る · 歩 歩く · 走 走る · 泳 泳ぐ · 教 教える|教室 · 習 習う · 始 始まる|始める · 終 終わる ·
開 開ける|開く · 閉 閉める · 洗 洗う · 送 送る · 貸 貸す · 借 借りる · 返 返す · 答 答える|答え · 降 降る|降りる ·
乗 乗る · 住 住む|住所 · 働 働く · 遊 遊ぶ · 急 急ぐ · 死 死ぬ · 生 先生|学生 · 高 高い · 安 安い · 新 新しい|新聞 ·
古 古い · 長 長い · 短 短い · 近 近い · 遠 遠い · 多 多い · 少 少ない|少し · 暑 暑い · 寒 寒い · 重 重い · 軽 軽い ·
明 明るい · 暗 暗い · 白 白い · 黒 黒い · 赤 赤い · 青 青い · 広 広い · 弱 弱い · 悪 悪い · 楽 楽しい|音楽 · 痛 痛い ·
忙 忙しい · 美 美しい · 難 難しい · 優 優しい · 大 大きい|大学|大切 · 小 小さい · 学 学校|学生|大学 · 校 学校 ·
電 電話|電車|電気 · 車 電車|自転車|自動車 · 銀 銀行 · 病 病気|病院 · 院 病院 · 天 天気 · 元 元気 · 社 会社 · 仕 仕事 ·
事 仕事|食事 · 時 時間|時計 · 間 時間 · 友 友達 · 族 家族 · 家 家族 · 子 子供 · 名 名前 · 午 午後|午前 · 後 午後 ·
毎 毎日|毎朝|毎週 · 朝 毎朝|朝ご飯 · 晩 今晩|晩ご飯 · 飯 ご飯 · 昼 昼ご飯|昼休み · 週 来週|先週|今週|毎週 ·
曜 日曜日|月曜日 · 語 日本語|英語 · 英 英語 · 外 外国|外国人 · 字 漢字 · 漢 漢字 · 勉 勉強 ·
物 買い物|食べ物|飲み物|動物|果物 · 料 料理 · 理 料理 · 映 映画 · 画 映画 · 音 音楽 · 旅 旅行 · 写 写真 · 真 写真 ·
部 部屋 · 屋 部屋 · 館 図書館 · 図 図書館|地図 · 地 地図|地下鉄 · 鉄 地下鉄 · 転 自転車 · 動 動物|自動車 · 意 意味 ·
味 意味 · 紙 手紙 · 番 番号|一番 · 号 番号 · 茶 お茶|茶色 · 港 空港

Four measures, each out of 139:
- **row first**: a listed word is first in its own reading row (the kanji page).
- **row top 3**: a listed word is shown in its row (3 per reading).
- **cue**: the writing cue (first word of 2+ characters with a reading binding) is a listed word.
- **back top 3**: a listed word is among the first three words of 2+ characters (the kanji card back).

| Ordering | Row first | Row top 3 | Cue | Back top 3 |
|---|---|---|---|---|
| Before fix 1: `rank, jlpt DESC, len, id`, LIMIT 60 | 75 | 114 | 47 | 70 |
| Fix 1: penalties, then `usage DESC, rank` | 124 | 136 | 112 | 135 |
| usage + `ichi1` | 127 | 136 | 114 | 135 |
| usage + `ichi1` + `news1`/`spec`/`nfXX` | 126 | 136 | 105 | 132 |
| usage + `ichi1` + wordfreq | 129 | 136 | 119 | 135 |
| wordfreq alone | 117 | 132 | 105 | 128 |
| **usage + `ichi1` + Waller level (chosen)** | **135** | **139** | **131** | **139** |
| the chosen score + wordfreq | 134 | 138 | 131 | 138 |

What the numbers say:
- The penalties and usage (fix 1) do most of the work.
- The newspaper tags make it worse (食事 over 食べる, 教育 over 教える). They stay in `rank` for search and the
  breakdown, and stay out of the example score.
- `ichi1` (the Ichimango basic vocabulary) helps a little.
- wordfreq helps only without the Waller list (+5 cues). With the list it adds nothing. It counts surface forms:
  MeCab splits 食べ|る, so a verb has to be summed over its stems. Leave it out.
- The Waller level gives the largest gain. **But it is partly circular**: 195 of the 200 listed words are on its N5/N4
  lists. Read its gain as "textbook words rise", not as an independent measure.
- The 8 cues the chosen score still misses are all fine words that the check set does not list: 着く, 近く, 説明,
  面白い, 大変, 昼食, 全部, 屋根.
- The level weights are not fragile. N5/N4 bonuses of 2/1, 3/2 and 5/3 give 130, 131 and 132 cues.

Against all N5 kanji (80), the cue with usage under 20 is 26 before fix 1, 5 with fix 1, and 11 with the chosen score.
The extra ones are low-count textbook words: 九つ, 八日, 七日, 木曜日, 万年筆, 漢字. One is poor: 円い (usage 0).

### The automatic new word flashcards

Today `ORDER BY w.rank, w.id` (`services/db/flashcards.ts`, the `settings.includeWords` block of the new-card
queue). The first 30 cards with every N5 kanji started:

- **Today**: 一つ 一月 外国 外国人 学校 学生 九月 五月 午後 午前 高校 今月 今後 三月 三人 四月 時間 七月 十一 十一月
  十九 十月 十五 十三 十二 十二月 十八 女子 人間 人気. Of the first 100, 7 have usage 0 and 33 are on Waller's
  N5/N4 lists.
- **Chosen score**: 行く 来る 見る 話す 聞く 今日 読む 学校 時間 書く 先生 出る 入る お金 食べる 電話 上げる 学生
  出かける 高い 長い 名前 一つ 二人 入れる 一人 出す 大学 女の子 毎日. Of the first 100, none have usage 0 and 89
  are on the lists.
- **With N5 and N4 kanji started**, the chosen score starts 行く 言う 来る 見る 仕事 自分 知る 会う 持つ 話す. Today
  it starts 以来 意見 意味 一つ 一月 一方 運動 映画 音楽 家族 会員 会見.

## 2. The score

### 2.1 Signals and weights

Per word, independent of the kanji:

```
score = ln(1 + usage) + 1.5 × ichi1 + level bonus     (N5 3, N4 2, N3 1, otherwise 0)
```

- `usage`: the Tanaka count already in `words.usage`.
- `ichi1`: the JMdict `ke_pri` of the spelling, or the `re_pri` of a kana-only word's reading.
- The level: `vocab_jlpt` (section 4).
- The N3 bonus was not measured, because the check set is N5–N4. It does not change the numbers above. It is there
  for the learner's next level.

Then `learn_rank` is the position of the word in this order, 1 first:
1. Words usually written in kana (`uk` in the first sense's misc) go last.
2. Then spellings with digits or Latin letters.
3. Then words with `sens`, `derog`, `vulg`, `arch`, `obs` or `hist` in the first sense.

   These are the same three tiers as fix 1's `exampleOrder`, moved into the ETL.
4. Within a tier: `score DESC`, then `rank`, then length, then `id`.

The expression penalty (`exp`) was measured and changed nothing, so it is left out. Every word gets a `learn_rank`,
less common words too. Queries still filter `common = 1` where they did before.

### 2.2 Where it lives

- `scripts/etl/wordScore.js` (new, pure): `wordScore(word)` and `learnRanks(words)` → `Map<id, rank>`. It also holds
  the weights as one exported constant `WORD_SCORE`.
- `scripts/etl/jmdict.js` keeps the priority tags on each word record (`priority: string[]`, the tags of the spelling
  or kana reading). Today it reduces them to `rank` and drops them. `priorityRank` and `rank` are unchanged.
- `words` gets two columns in `scripts/etl/database.js`:
  - `learn_rank INTEGER NOT NULL`: the order above, with an index `idx_words_learn` on it.
  - `vocab_jlpt INTEGER`: section 4.
- About 40,600 rows, so dict.db grows by about 0.2 MB (40.5 MB today).
- This is a schema bump: `DICTIONARY_SCHEMA_VERSION` in the ETL and `SUPPORTED_DICTIONARY_SCHEMA` in
  `services/db/prepare.ts`, 8 → 9. The reader's `open.integration.test.ts` follows the constant.
- If the sentence score (the example-sentences design) is built in the same rebuild, the two share the one bump.

### 2.3 How the queries use it

- **`getWordsForKanji`** (`services/db/queries.ts`): `exampleOrder` becomes `learn_rank` alone, and the `uk`, `odd`
  and `shaky` columns of the `cand` CTE go. The entry window (`PARTITION BY entry ORDER BY learn_rank`) and the
  per-reading window stay. The learner-first ordering of the cue and card back (`utils/exampleWords.ts`) is
  unchanged. It reads the query's order.
- **Automatic new word flashcards** (`services/db/flashcards.ts`): `ORDER BY w.learn_rank`, plus one spelling per
  entry:

  ```sql
  AND NOT EXISTS (SELECT 1 FROM words o
                   WHERE o.id BETWEEN w.id / 100 * 100 AND w.id / 100 * 100 + 99
                     AND o.common = 1 AND o.learn_rank < w.learn_rank)
  ```

  This uses the primary key range. `uk` words fall to the end of the order by themselves.
- **Left as they are**:
  - Search and the breakdown (`rank`, `usage`).
  - Drills: `WORD_POOL` uses the kanji estimate `jlpt` and samples at random. It could move to `learn_rank` later.
  - The Words tab's `BEGINNER_ORDER`, pinned in `queries.integration.test.js`.
  - The daily games.
  - `core_rank`: by usage, used by course presets and game levels, pinned by `coursePresets.integration.test.js`.
    Rebuilding it on the score is possible later. It is not part of this design.

### 2.4 Shared approach with the sentence score

Both scores follow the same pattern:
- They are computed in the ETL, in one pure module with its weights in one exported constant.
- They are stored as an integer order column, so the phone's query is a plain `ORDER BY`.
- They are measured by a hand-made check set kept as an integration fixture with floors, not exact pins.
- Neither trains on the breakdown eval's held-out sentences (`EVAL_EVERY`). The word score reads only `usage` and
  tags, so it doesn't. The sentence score must keep that rule.

## 3. `matchReading` fixes

`matchReading(kanji, rt, following)` (`scripts/etl/furigana.js`) picks the kun'yomi a kanji takes in a word.

### 3.1 The faults

- **Empty prefix**: a one-kana okurigana (け of わ.け) has an empty "all but the last kana" prefix. So any hiragana
  after the kanji scores 2. 分かり ties わ.け with わ.かる, and the first in KANJIDIC order wins: わ.け.
- **Ties**: 出来る (来 + る): き.たす, き.たる and き all score 0. The first, き.たす, wins.
- **Affix markers are ignored**: 出かける binds to で.る only through the empty prefix. Fixing that alone would hand
  it to the suffix form -で.

### 3.2 The rule

Scores per kun'yomi, with `k` the okurigana length minus one. The highest wins, and on a tie the first in KANJIDIC
order wins:

| Case | Score |
|---|---|
| The okurigana appears in full | 3 + length |
| `k > 0`: the first `k` kana appear, then hiragana, or the okurigana ends in る (an ichidan stem before a kanji: 煮え立つ, 駆け回る) | 2 + 0.1·k |
| `k = 0`: the next kana conjugates the okurigana: the same kana row (む → み, う → わ), っ after う/つ/る, ん after ぬ/ぶ/む, い after く/ぐ/る (ください), any kana after い (adjectives) or る (ichidan) | 2 |
| No okurigana, nothing follows or a kanji follows | 1 |
| No okurigana, hiragana follows (出来る: き before る) | 0.5 |
| `k = 0`, hiragana follows but doesn't conjugate (the old empty-prefix match, kept as a last resort) | 0.2 |
| Otherwise | 0 |

The affix rule: a reading with a leading `-` (a suffix: 家出 -で) loses 1 when the kanji starts the word. One with a
trailing `-` (a prefix: あい-) loses 1 when nothing follows. For this the signature gains `atStart`:
`matchReading(kanji, rt, following, atStart = false)`, called from `scripts/etl/words.js` with `position === 0`.

### 3.3 Effect

Against today's bindings, 473 of 61,951 change, 200 of them in common words. Every pattern was read, and all are
corrections:

| Words | Before | After |
|---|---|---|
| 分かり, 分かりにくい, 分からず屋 | わ.け | わ.かる |
| 分かれ目, 分かれ道 | わ.け | わ.かれる |
| 出来る, 出来るだけ, 行って来ます | き.たす | き |
| 下さい | くだ.る | くだ.さる |
| 出会い, 出回る, 出迎え | -で | で.る |
| 待ち合わせ, 組み合わせ | あ.う | あ.わせる |
| 場合, 試合, 組合 | あい- | -あい |
| 居間, 居残り | -い | い.る |
| 離れ, 肉離れ | はな.す | はな.れる |
| 駆け込む | か.る | か.ける |
| 冷え込む | ひ.や | ひ.える |
| 見せる compounds | み.る | み.せる |
| 生け花 | い.きる | い.ける |
| お知らせ | し.る | し.らせる |

The only arguable one is 揺らす → ゆ.らぐ (KANJIDIC has no ゆ.らす). Unchanged: 生み → う.む, 晴らす → は.らす,
曜日 → ひ, and all on'yomi. The breakdown doesn't read `word_kanji`, so `breakdown:eval` must come out identical.

### 3.4 ETL tests (`scripts/etl/__tests__/etl.test.js`, `matchReading` block)

Keep the 8 existing rows and add these, with the KANJIDIC kun'yomi lists written inline as the file does for 晴 and 生:

```
分 ['わ.ける','わ.け','わ.かれる','わ.かる','わ.かつ']: 'わ','かり',start → わ.かる; 'わ','かれ',start → わ.かれる
来 ['く.る','きた.る','きた.す','き.たす','き.たる','き','こ']: 'き','る' → き
出 ['で.る','-で','だ.す','-だ.す','い.でる','い.だす']: 'で','かける',start → で.る; 'で','' (家出) → -で; 'で','た' → で.る
下 (…,'くだ.る','くだ.り','くだ.す','-くだ.す','くだ.さる',…): 'くだ','さい',start → くだ.さる
合 ['あ.う','-あ.う','あ.い','あい-','-あ.い','-あい','あ.わす','あ.わせる','-あ.わせる']: 'あ','わせ' → あ.わせる; 'あい','' → -あい
居 ['い.る','-い','お.る']: 'い','間',start → い.る
```

Also add a `queries.integration.test.js` pin: 出来る's 来 binding is き, and 分かり's 分 binding is わ.かる.

## 4. Word JLPT levels

### 4.1 The licence (confirmed)

tanos.co.uk does not resolve today. The Wayback Machine copy of the author's "Use my data!" page,
<https://web.archive.org/web/20210122121139/https://www.tanos.co.uk/jlpt/sharing/> (page dated "Updated: October 12,
2011", © Jonathan Waller), says under "Sharing and copyrights":

> Everything on this site (that I'm not selling), is licenced under Creative Commons "BY". Basically this means... use
> anything here however you like (commercial or non-commercial), but credit my site. (A link would be nice.)

The vocabulary lists are free downloads on the same site, so they are covered. The statement names no CC version,
so cite it as "Creative Commons BY". The lists are Waller's estimates: the JLPT has published no lists since 2010.
The app already credits Waller for the kanji levels, through kanji-data.

### 4.2 Import

- **Sources**: five entries in `scripts/etl/sources.js` (`fixed(url, version)`), the archived vocabulary pages in their
  raw form (`id_`), cached as `.etl-cache/tanos-n5.html` … `tanos-n1.html`:

  | Level | URL |
  |---|---|
  | N5 | `https://web.archive.org/web/20200728231522id_/http://www.tanos.co.uk/jlpt/jlpt5/vocab/` |
  | N4 | `https://web.archive.org/web/20200629172633id_/http://www.tanos.co.uk/jlpt/jlpt4/vocab/` |
  | N3 | `https://web.archive.org/web/20200629172607id_/http://www.tanos.co.uk/jlpt/jlpt3/vocab/` |
  | N2 | `https://web.archive.org/web/20200629172602id_/http://www.tanos.co.uk/jlpt/jlpt2/vocab/` |
  | N1 | `https://web.archive.org/web/20200218172500id_/http://www.tanos.co.uk/jlpt/jlpt1/vocab/` |

  The version is the snapshot timestamp. The archive is slow (about 0.2–1 MB a page): give `fetchOk` a generous
  timeout and rely on the cache.
- **Parse** (`scripts/etl/tanos.js`, pure): table rows with 3 cells (kanji, kana, English). The first row of each page
  is the download links: skip any row whose kana cell has no kana. Split both cells on `、 , / ／ ( （ ・` and
  whitespace (`見る  観る`, `はいけん・する`), and strip `～`. The kanji cell may be empty (kana words).
- **Match** an entry (`ent_seq`) through the entries' forms (the `forms` list `parseJmdictWords` already carries):
  - When there are kanji variants: every entry whose forms include a kanji variant and a kana variant.
  - Kana only: the entry with a kana-only word (`id % 100 = 99`) for that reading, else the single entry with that
    form, else none.

  Every word of a matched entry gets the level. A row on two lists takes the easier level. The spike matched 3,031 of
  3,054 N5–N3 rows (99%). The ETL prints the unmatched count. The word estimate stays in `jlpt` (kanji-based), and
  `vocab_jlpt` is null for words on no list.
- **Tests**: `scripts/etl/__tests__/tanos.test.js` on a small HTML fixture: the link row is skipped, `見る  観る`,
  `・する`, an empty kanji cell, and a homograph matched to both entries.

### 4.3 Showing it

- `types/kanji.ts`: the word types gain `vocabJlpt: JlptLevel | null`, mapped in `services/db/queries.ts`.
- `components/WordPage.tsx`: the `≈ JLPT N${jlpt}` line becomes `JLPT N${vocabJlpt}`, and nothing when null. 好き
  and 友達 then say N5, not ≈ N3.
- The same change in `components/WordListRow.tsx`'s tag, and in Onigi Reader's `WordPane.tsx` and `WordsView.tsx`
  column.
- The Words tab filter and `BEGINNER_ORDER` keep the kanji estimate until the learner decides (section 6).
- **Credit**:
  - `THIRD_PARTY_NOTICES.md`, a dictionary-table row: `| [JLPT Resources](https://www.tanos.co.uk/jlpt/) (archived
    copy) | JLPT levels of words (unofficial estimates) | © Jonathan Waller, Creative Commons BY |`.
  - Settings attribution (`app/(tabs)/settings.tsx`): after "JLPT levels from kanji-data (MIT).", add "Word JLPT
    levels from Jonathan Waller's JLPT Resources (tanos.co.uk, CC BY)."
  - The same line wherever `reader/src/study/DataView.tsx` lists the sources.

## 5. Steps for the builder

Each step ends with `npm test`, `npm run typecheck` and `npx expo lint --max-warnings 0`. Steps 2–4 also run the reader
checks (CLAUDE.md, Verification).

1. **`matchReading`** (Sonnet 5.5, low). Section 3.
   - Do: the rule, the `atStart` argument, the tests.
   - Then: `npm run db:build`.
   - Checks: `etl.test.js`; `queries.integration.test.js` (its 行 会 見 書 分 pins hold); `npm run breakdown:eval`
     identical; the drills' integration suites.
   - Report: the count of changed bindings, about 470.
2. **Score and word levels in the ETL** (Sonnet 5.5, medium). Sections 2.1, 2.2, 4.2.
   - Do: `wordScore.js`, the tags kept on word records, `tanos.js` with its sources, the two columns and the index,
     schema 9 in the ETL and `prepare.ts`, then `npm run db:build`.
   - Add `services/db/__tests__/exampleWords.integration.test.js`:
     - the section 1 check set as `services/db/__tests__/fixtures/example-words-check.txt`;
     - the same four measures as the spike, read from the built dict.db, with floors: row first ≥ 132, row top 3 ≥ 137,
       cue ≥ 127, back top 3 ≥ 137;
     - 好き and 友達 have `vocab_jlpt` 5.
   - Checks:
     - dict.db grows by under 1 MB;
     - `breakdown:eval` identical;
     - `coursePresets.integration.test.js` unchanged (`core_rank` is untouched);
     - the reader's `open.integration.test.ts`.
   - Credit lines: section 4.3.
3. **Queries** (Sonnet 5.5, low). Section 2.3. After fixes 1–3 are in, and after step 2.
   - Do: `getWordsForKanji` on `learn_rank`, and the new word card queue on `learn_rank` with one spelling per entry.
   - Pins in `flashcards` / `queries` integration tests, with every N5 kanji started:
     - the first new word cards include 行く, 見る and 食べる;
     - none of 一月, 十九, 十三 or 十八 is in the first 30;
     - no two cards share an entry.
   - Keep fix 1's pins (行→行く, 会→会う, 見→見る, 書→書く, the 朝 cue is not 北朝鮮).
4. **Word level on screen** (Sonnet 5.5, low). Section 4.3: the type, `WordPage`, `WordListRow`, the reader's
   `WordPane` and `WordsView`.
5. **Docs** (Haiku 5.5, low): CLAUDE.md items 4 and 7, with one clause each:
   - the `learn_rank` and `vocab_jlpt` columns and the Waller source;
   - the new-card order.

   Add the `docs/README.md` index line (the manager's), and mark the steps built in `docs/work-plan.md`.

## 6. Decisions for the learner

- **The Words tab JLPT filter and beginner order**: keep the kanji estimate, or move to the word's own level? With the
  word level, "N5" would list Waller's N5 words, and words on no list would go under "No level".
- **The N3 bonus**: keep it (it helps the next level), or give a bonus to N5–N4 only?
- **wordfreq**: left out. It adds nothing once the list is in, and it is a 1.2 MB download plus a msgpack reader.
  Revisit only if the list is dropped.
- **`core_rank` on the score**: course presets and game levels would follow the textbook order more closely, but their
  pinned tests and the presets' chunks would change. Not proposed now.
