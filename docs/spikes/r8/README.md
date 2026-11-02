# Spike R8a: what the local model writes (2 November 2026)

`node run.js [model]` (Ollama on 127.0.0.1:11434) writes `results-<model>.json`: 30 mnemonics (20 kanji, 10 words), 30
example sentences, 20 learner sentences. Gemma 4 26B A4B, temperature 0, seed 42, the same JSON-schema setup as S6.
Time: 2.8 s a mnemonic, 1.6 s a sentence, 1.4 s a "reads as" (about 3 minutes for all 80).

## Findings

**Mnemonics (R8c): no.** Of the 30, only a handful were usable (命, 信, 打, 値 from their parts; 公園 and 最初 by
sound). The rest invented a story the parts don't make (会 "a man under two clouds", 秋 "grain falls from a tree amidst
fire", 験 "a horse and fire to test a mouth"), claimed look-alike differences that are false ("distinguish 花 from 貨 by
the grass radical", 秋 from 科 "by the person radical"), ignored the meaning (費), and one looped and leaked its own
planning ("wait, let's use...", 京都). Words came out as sound-alike puns that a learner would not trust or keep. This is
the "invents when asked to explain" problem of S6 again, in a place where the learner can't check it. Not built.

**Example sentences (R8b): yes.** 30 of 30 were natural, short, correct Japanese with the target word in an ordinary
form, and all 30 tile completely in the breakdown with the target word found by id (`check` ran in jest against
dict.db). Not measurable here: how many *other* words the learner knows (needs their data); the plan's code check
(`knowledgeSql`, at most one new word) does that, and a rejected sentence just means another try.

**"Reads as" (R8d): yes, with a filter.** Asked for a literal English reading, the model let the mistake show in 8 of
the 9 real errors ("Yesterday, I watch a movie", "As for tomorrow, rain fell", "Japanese speaks", "Eat did", "I go to
school by means of school") and gave the plain meaning for the 10 correct sentences. It missed one (友達を会いました came
back as "I met a friend"), added "As for ..." for は often, and once broke the rule and commented on grammar ("using
the particle 'to' instead of 'wo'", which is also wrong). So: the card shows the reading as "reads as", the app drops
an answer that mentions particles or grammar, and nothing says the learner is right or wrong.

## Decision

R8c (mnemonics) is dropped. R8b (checked example sentences) and R8d (what my sentence reads as) go ahead.
