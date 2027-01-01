# Japanese quality: which word, which meaning, and what may be asked

The learner is a beginner and cannot see a wrong answer. So a wrong reading or meaning is a serious bug, and one that is
graded is the worst kind. These rules hold for every screen: Reels, the gap game, saved lines, lessons, grammar drills,
flashcards, word pages and Onigi Reader. Errors seen before are listed in [japanese-mistakes.md](japanese-mistakes.md).

## 1. Where a sentence is cut

`breakDownSentence` (`utils/sentence.ts`) scores every way to cut a line. What went wrong in December 2026 was evidence it did
not have:

- **What is said of what.** 風邪を + ひく is 引く, お腹が + すく is 空く. The kinds of phrase are in `utils/collocations.ts`; a cut one of
  them backs is preferred (`saidAfter`, `BACKED`). It counts for the verb as a noun's own verb, never for one sentence.
- **Names.** The phone has no names dictionary. `utils/commonNames.ts` has the common family names, so 田中さん is one name and
  not 田 + 中. A name nobody here can read (葛西さん) stays one piece without a reading. A name is never asked.
- **Spellings nobody uses.** 何時 is なんじ, though the dictionary has いつ for it.

## 2. Which word and which meaning

`settleWords` (`utils/wordContext.ts`) runs at the end of `breakDownTexts`, so **every screen gets the same answer**. It
looks at the nouns and particles before a word (`argsOf`), what follows, and the form:

- a collocation gives verb and meaning together (先生に聞く "to ask", 音楽を聞く "to listen");
- a short rule per word where the words around it decide (結構です after いいえ is a refusal, もう一杯 is "another", 熱が39度 is a fever);
- a noun that is also a な-adjective reads as the use (安全な "safe", 安全が "safety"; `utils/naAdjectives.ts`), and a する noun as its verb (`utils/suruVerbs.ts`), never "is departure";
- counters mean the count (二杯), 何 is なん or なに, a number and its counter are read together (三階 さんがい, 何分 なんぷん).

What a rule decides stands first among the word's meanings and the piece is `settled`. Song lines then get the rules for
lyrics (docs/songs.md 11.11), which never overrule a settled piece.

**Write a rule for a kind of phrase, never for one sentence.** Test it with a sentence where it must *not* apply. If the words around
a word do not decide, write no rule: section 3 keeps it from being asked.

## 3. What is shown first, and what may be asked

- **Everyday meaning first.** The dictionary orders meanings by age or breadth: 肉 "flesh", 運転 "operation (of a machine)". The table in
  `utils/everydaySense.ts` says which of the dictionary's own meanings a beginner should see first. Every reader of `words.senses`
  goes through `toWord` or `everydayFirst`; the number of a meaning always counts in the dictionary's order (`asGiven`).
- **A meaning is asked only when it is sure**: a rule settled it, the line's human translation says it (`utils/fittingGloss.ts`), or the word is
  plain (`meaningIsPlain`) and nothing beside it says otherwise. Everything else is `open`: shown with its first meaning, never asked about it,
  never offered as a wrong answer. Hearing and gap questions may still use it.
  - *Plain* is a word with one meaning, or whose meanings come to the same, or whose first meaning the translations of the 78,000 example
    sentences say at least four times in five (`utils/plainWords.json`), or one on the list read by hand (`PLAIN`). Put a word there only when its
    other meanings are rare or a shade of the first: 明るい (cheerful), 落とす (clean off) and 青 (green) were on it once, and were graded wrong.
  - *Beside it* is `oddlyUsed` (`utils/companions.ts`): a plain word said with a noun or verb it does not have that meaning with (落ちる with 試験,
    書く with 絵, 目 with 覚める). The pairs are counted in the same translations (`utils/oddCompanions.json`).
  - `node scripts/plain-words.js` makes both files (3 minutes; reads the dictionary, never writes it).
- **A doubtful word** (`uncertain`: two words written alike, or a cut that could be another) is never asked, blanked or counted.
- What may be graded, and with which wrong answers, is decided in one place: section 5.

In the starter songs about 9 in 100 word uses that could be asked are `open` (December 2026).

When in doubt, leave the word open. A question less costs nothing; a wrong one teaches something false.

## 4. How it is measured

`services/db/__tests__/beginnerLines.integration.test.js` runs hand-written sentences and invented lyric lines through the real import
(Reels) and the plain breakdown (all other screens) and checks cut, reading, meaning and whether a quiz would grade a wrong word. The
expected answers are in `services/db/__tests__/fixtures/beginnerLines*.txt`.

"Graded" counts wrong words; section 5 counts wrong questions, which also have choices.

| Set | Words | Wrong before | Graded wrong before | Wrong at first try | Graded at first try |
|---|---|---|---|---|---|
| `beginnerLines` (rules were tuned on it) | 534 | 59 | 44 | – | – |
| `beginnerLinesHeldOut` (looked at once, half way) | 268 | 28 | 17 | – | – |
| `beginnerLinesBlind` (written after the rules) | 246 | 17 | 13 | 3 | 0 |
| `beginnerLinesFinal` (written after those were fixed) | 114 | 6 | 4 | 1 | 0 |
| `beginnerLinesSecond` (words **not** in their first meaning) | 131 | 36 | 36 | 11 of the 88 not tuned on | 11 of 88 |
| `beginnerLinesThird` (the same, written after the guard of `oddlyUsed`) | 81 | 10 | 7 | 7 | 2 |
| `beginnerLinesFourth` (the risk set: kana, set phrases, homographs, negations; written before the rules of section 5) | 189 | 32 | 8 | – | – |
| `beginnerLinesFifth` (written after the checks of section 5, measured once) | 147 | 17 | 4 | – | 3 wrong questions of 114 |

- **Only a first try says how good the rules are on new sentences.** All eight sets are learned from now. For the next change write a new
  set, measure it once with `PROBE_SET=<name>` (`services/db/__eval__/beginnerLines.measure.js`), note the result here, then fix.
- **The weak spot is a common word in a less common meaning.** The first four sets are ordinary sentences and hardly touch it; `Second` and
  `Third` hold nothing else. Two in 81 graded wrong at first try is the honest figure there; song lyrics lie somewhere between.
- A set of 100 to 250 words cannot show an error that comes once in 300 words. None of the numbers is a promise about real songs.
- The expected answers were written by the AI that wrote the rules, not by a fluent reader. **They still need one**, above all the names'
  readings, the tables of `collocations.ts` and `everydaySense.ts`, and our own glosses (the ones after `=`).

### Before a change to any of these files

1. Add the failing line to `beginnerLines.txt`, and one where the change must not apply.
2. Fix the cause: a missing kind of phrase, a wrong first meaning, a name. Not the line.
3. Compare the breakdowns of a sample of the example sentences before and after, and read every line that changed.
4. Bump `LINES_FORMAT` (`services/db/songImport.ts`) and `LINK_RULES` (`scripts/etl/tatoebaLinks.js`); run `npm run grammar:drill-pool`, and
   `node scripts/plain-words.js` when the order of meanings changed.

## 5. What may be graded

One module, `utils/learningEvidence.ts`, says whether an exercise may grade the learner on a word of a line, and why not. Reels, Remember, the
gap game and its review, cloze on a saved line, the example on a flashcard and the grammar drill all ask it. A screen may refuse more, never less.

**The answer depends on the exercise.** One word can be sure to the ear and unsure in meaning.

| Exercise | Needs |
|---|---|
| `meaning` (what does it mean?) | a sure cut, a known word, a settled or plain meaning, a label that stands alone, a form that keeps the meaning |
| `clue` (its meaning is shown, pick the word: the review of the gap game) | the same; a form may be named in the clue |
| `hearing` (which word was sung?) | a sure cut and a known word |
| `example` (the line stands for the word in cloze or on a card) | the line really has this word |

| Reason for a no | Meaning |
|---|---|
| `boundary_conflict` | the kana may as well be cut another way (docs/breakdown.md 7.12) |
| `identity_unclear` | two dictionary words are written alike and nothing decides |
| `sense_open` | several everyday meanings, none decided (section 3) |
| `sense_missing`, `no_label` | no meaning, or none that stands alone in a few words ("look!", "to make" of something) |
| `form_changes_meaning` | 止まらない and 止まりません are not "to stop" |
| `too_short` | a single kana |
| `choices_missing`, `answer_not_single`, `choice_unclear`, `label_collision` | the set of choices: too few, no single right one, a choice unsure itself, or one that could be right too |

- **A form is known by its whole name.** `KEEPS_MEANING` lists the steps after which the dictionary's meaning still holds: past, polite, て, ている, before a noun, if. Every other step, also one added later, is refused for
  `meaning`: not, want, can, must, make, be done to. The word can still be heard, and a clue that says the form ("don't eat") stays.
- **A settled meaning is no proof of the cut.** Only a neighbour that names the word is (かぎ before かける).
- **Kana that two everyday words share** is `identity_unclear` when the other is at most twelve times rarer (買う beside 飼う), unless the sentence takes only one: 母がきました is no 着る.
- **What is checked is what is shown.** `shortLabel` is the only place a meaning is shortened, for the choices, the clue and the caption. It never cuts at a comma
  ("no, thank you") or before a note that belongs to the meaning ("(public) park").
- **A wrong choice must be wrong**: not the same label, not a near synonym (`utils/glossLikeness.ts`), not a word the dictionary gives one of the answer's meanings
  (`near`), not a part of the answer (何 beside 何も).
- **The check runs twice**: when the feed is built, and in `playable` just before a card is shown, for cards made earlier. A refused question becomes the plain line. Nothing is
  logged, scheduled, counted as met or taken from a streak (`components/__tests__/reelsChain.integration.test.tsx`).
- **A saved line** is an example of a word only when today's breakdown finds that word in it, or the learner chose it by hand (`services/db/savedLineEvidence.ts`). A line that fails is kept
  and still listed; only the exercise goes back to the dictionary's example.
- **Translations.** Only the sources in `isHumanTranslation` can settle a meaning. Machine, PC and Apple English never can; a new source counts as not human until it is added there.
- **Grammar drills** have their own rules for a second right particle or form (docs/grammar-drill.md, "Exercise rules"). The curated workbook was read exercise by exercise: one wrong choice could
  also be right (メール**から**送る) and was replaced. Reading, listening and compound drills ask about dictionary words, not lines, and already leave out second right answers.

### The report

`node scripts/japanese-quality/report.mjs` builds every question the app could put on the screen for the labelled lines, as shown, and checks each against the labels. It takes about a minute,
reads only the bundled dictionary and never the learner's data. It prints wrong keys, how many questions remain, refusals by reason, and the questions 3.0 asked rightly that are gone.
Version 3.0 is in `scripts/japanese-quality/baseline-3.0.json`, measured with the same checker on the same lines. `--verbose` lists each question. The refusals are counted here only; the learner sees none of it.

`services/db/__tests__/gradedQuestions.integration.test.js` holds it in every test run: no known wrong key, at least nine in ten of the questions 3.0 asked, and fewer than one in ten of its right ones lost.

Eight labelled sets, 737 lines, 25 December 2026. "Before" is the first version of this policy (24 December):

| Question | Version | Asked | Right | Wrong | Unknown |
|---|---|---|---|---|---|
| What does it mean? (Reels, Remember) | 3.0 | 1716 | 1309 | 89 | 318 |
| | before | 1728 | 1385 | 12 | 331 |
| | now | 1692 | 1384 | 0 | 308 |
| Which word was sung? (gap game) | 3.0 | 1855 | 1553 | 8 | 294 |
| | before | 1859 | 1568 | 0 | 291 |
| | now | 1854 | 1568 | 0 | 286 |
| Which word means this? (gap review) | 3.0 | 1855 | 1488 | 73 | 294 |
| | before | 1685 | 1432 | 0 | 253 |
| | now | 1679 | 1431 | 0 | 248 |

Of the 1309 meaning questions 3.0 asked rightly, 1281 are still asked; of the 1385 of the version before, 1384.

- **The version before was first reported with no wrong key. It had 12**: the checker compared the word and not its form, so 食べません "to eat" passed. An independent review found them
  (`scripts/japanese-quality/audit/reels-grading.md`). The checker now judges the form from the letters on the screen (`formLost`), not from the policy's own list, and every version above was measured again.
- "Unknown" is a question the labels say nothing about. It is not counted as right.
- These lines were chosen to go wrong and the rules were written with them in sight. **The share of wrong keys here is no forecast for real songs.** The one figure from unseen lines is `beginnerLinesFifth` at
  first try: 10 wrong of 114 questions in 3.0, 3 of 114 with the new checks (since fixed).
- **Common words in kana** come from corpus sentences whose kanji say which word it is, with one word put in kana. Half were used to set the weights of docs/breakdown.md 7.11 and 7.12, half were not.

| Half | Version | Lines | Word found | Cut wrongly | Asked | Wrong |
|---|---|---|---|---|---|---|
| tuned on | 3.0 | 873 | 67% | 24% | 666 | 150 |
| | before | 874 | 85% | 6% | 599 | 23 |
| | now | 874 | 86% | 6% | 588 | 17 |
| held out | 3.0 | 995 | 64% | 25% | 728 | 179 |
| | before | 996 | 81% | 8% | 638 | 28 |
| | now | 996 | 82% | 8% | 619 | 21 |

**Kana is still where wrong keys remain**: up to 21 in 619 on the half nobody tuned on (a set phrase that holds the word can count as wrong too). A song written mostly in kana will show some.
Of the held-out half only the counts are looked at, never its lines.

**A decision on coverage.** Two places ask less than 3.0. On the kana lines it is 12 to 15% fewer questions, more than the ten points at which a drop needs a reason: most of what went was wrong, and the right ones rose from 1065 to 1169. The gap game's
review asks 9% fewer: it gives a meaning as the clue, so it now needs a sure one, and 73 wrong clues went with it. Both are accepted. The fixes of 25 December took 36 meaning questions: the 12 wrong ones, one right one and 23 the labels say nothing about, mostly kana that two everyday verbs share (かいました).

**Limits.** The labels were written by an AI, not by a fluent reader, and still need one. Four labels of the older sets, and a few of the two new ones, were widened
while the report was built, because the meaning shown was right and the label too narrow (教室 "class", 二人 "two persons", 結構 "no, thank you"). Both versions are measured with the same labels. A question that passes is one no check could refuse, not one a person confirmed.

### When a wrong question is found

1. Name the kind: cut, word, reading, meaning, label, or a second right choice.
2. Add the line to `beginnerLines.txt` with its label, and one of the same kind that must stay askable.
3. Fix the cause where it is made (sections 1 to 3). A new reason to refuse goes into `learningEvidence.ts`, for the kind and never for the sentence.
4. Run the report: no wrong key, and read what is no longer asked.

## 6. Songs already on the phone

Stored song lines carry the version they were made with (`LINES_FORMAT`). When it differs, the lines are broken down again the next time the
song is opened, from the stored lyrics, offline. Saved words, saved lines, reviews, timing marks and gap bests are keyed by word id, line text
or song id and are not touched.

A word saved from a song under a wrong meaning **stays saved under the word it was saved as**: nothing moves a review from one word to
another. If 引く was once saved as 轢く "to run over", the learner deletes it and saves the right one.

## 7. Known limits

- 十分 and dates in the plain breakdown: "ten minutes" or "enough" is decided for songs only.
- A noun and its verb in two clauses (手紙を書いたけど出せなかった) are not joined; such a verb is shown with its first meaning and not asked.
- A less common meaning is caught only where a rule or the example sentences know the pair of words. 時間がたつのは早い still shows "early".
- The dictionary keeps at most six meanings a word. Where the everyday one is missing the gloss is ours.
- Read wrong and shown, but not asked (`beginnerLinesFourth` and `Fifth`, counted in `beginnerLines.integration.test.js`): となりのへや, ほん after に (にほん), いえ "no" for
  the house, くも "spider" in the sky, 手をはなさないで, 頭が固い, 約束を破る, 電話に出ない. These are open defects of the breakdown.
- Family names not in the list, given names and place names outside the dictionary are shown without a reading or as unknown.
