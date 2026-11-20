# Speaking, KanjiApp 3.0 (concept)

Concept of 20 November 2026; it replaces the step list of 18 November (`lesson-and-speaking.md` 3). Nothing is built.
Status is kept in `docs/work-plan.md`.

## 1. The idea

Speaking is the headline of 3.0. The learner takes Minna no Nihongo lessons (N5) and has never used their voice in the
app. The goal is **saying Japanese out loud**: recalling a word and saying it, and copying how a line sounds.

**The approach (the learner's choice, 20 November 2026):** start from the basics, try them on the phone, and decide
the next step from what the try shows. The plan is expected to change. Only the first step is planned in any detail
(section 3). Everything after it is a list of ideas (section 4), not a commitment.

The learner's choices so far:
- **Speaking first, pitch accent second.** Japanese pitch accent rarely changes whether you are understood. It mostly
  affects how natural you sound, and it matters little at N5. The stored pitch drill of 18 November is no longer
  planned.
- **Mostly on the phone** (an iPhone 18 Pro and an iPad Air). The PC may get speaking later, so the logic stays in
  shared TypeScript.
- **An AI conversation partner is an idea for later**, decided by a test (3.3), not built in the first step.
- **Built around the learner's kanji and words, not the lessons.** The app's main goal is kanji and words, so speaking
  draws on the learner's own material: My words, their lists, the kanji they study and those kanji's words, and Saved
  lines.
- **Grammar is part of every conversation:** there is no conversation without it. The learner's lesson (`grammar`
  setting `lesson`) says which patterns they know.
  - The partner uses those patterns and nothing beyond them.
  - The code shows which patterns each line uses (the existing detection, `utils/grammarPatterns.ts`).
  - The learner can choose a pattern to aim at ("use 〜たい").
  - The words stay the centre and the grammar is how they are used, so the lesson is never the topic.
- **Conversations are kept** (4.4): the learner can go back to a past conversation.

## 2. Rules for everything in 3.0

- **Offline, on the device, free.** No recording is kept or leaves the device unless the learner taps Share (3.4).
- **Native code collects input and gives output; the logic stays in TypeScript** (CLAUDE.md constraint 1).
- **A guide, never a grade.** Nothing spoken changes scheduling, and the learner still grades every card.
- **No grammar drills** (CLAUDE.md item 6).

## 3. Step 1: the speaking test (one build)

This is a temporary row, Settings → Speech → Speaking test, in the next build the learner installs. It answers three
questions on the learner's own devices.

### 3.1 Can the phone record you and play you back?

- `recordSamples(maxSeconds)` in `modules/kanji-input`: it records, stops early on silence, and returns the samples
  and a WAV in Caches.
- Record a word, then play back your recording and the iOS voice saying the same word.
- **What we learn:** does hearing yourself next to the model feel useful? It is the core of Say it (4.1).
- **Repeat after me** (a first try of 4.1): the voice says the word, the learner says it, then the voice and the
  learner play back to back. It tests switching between playing and recording without a gap or a clipped start.

### 3.2 Does the phone understand Japanese without the internet?

- `recognizeSpeech(maxSeconds)`: on-device ja-JP recognition. It tries `SpeechTranscriber` (iOS 26) and
  `SFSpeechRecognizer` with `requiresOnDeviceRecognition`, and shows which one answered.
- In airplane mode the learner says about 20 words and short phrases, and the screen shows what each one heard.
- **What we learn:** is it good enough for answering cards aloud (4.2), and how often does it mishear a beginner?
- **First try (20 Nov 2026, iPhone 18 Pro, iOS 27.2.1, 2.16.0):**
  - `SpeechTranscriber` heard 7 of 8 words right, answering 62–90 ms after listening stopped. 本 came back as ホーム: a
    single short word with no context.
  - `SFSpeechRecognizer` has no on-device Japanese on this phone (`supportsOnDeviceRecognition` is false), so it
    refuses online and offline alike. Online it would send the audio to Apple, which the rules (2) exclude. The
    transcriber is the engine; the legacy one stays in the test only in case another device differs.
  - The recordings (3.1) were clean: 16 kHz mono, peaks −1 to −4 dB, about 0.8 s of silence before the learner
    starts and 0.8 s after (the silence stop). Anything comparing them with the voice must trim both ends.
  - Next: a longer word list and some phrases, and cards answered aloud (4.2) look feasible.
- **Second round (2.16.1):** the fixed list is now 40 words and phrases (set phrases, ます verbs, short sentences),
  each shown with its reading and English. **Skip** passes a word without counting it. **Words** runs the test on My
  words or a list instead (studied words first, at most 40), and **Show: English** turns it into cards answered aloud
  (4.2): the English is shown, the learner says the Japanese. A transcript spelled differently from the word still
  matches when its reading (from the breakdown) is the word's, marked "by reading"; a homophone passes too.
- **iPad Air, iOS 26.2.1:** `SFSpeechRecognizer` does have on-device Japanese here: 38 of 39 right, about
  85 ms to the answer, and it listens the moment Listen is tapped. `SpeechTranscriber` took about 1 s after the tap
  before it listened, so the start of a word was lost: every run looked up the locales, checked the model, asked for
  the audio format and started a new analyzer before the microphone.
- **Faster start (2.16.3):** the locale, the model check and the format are found once; `prepareRecognition(engine)`
  (called when the test and Talk open) makes an analyzer ahead (`prepareToAnalyze(in:)`), and the next one is made as
  soon as a run ends, since an analyzer can't be reused. On Listen the microphone starts first and its audio waits
  until the analyzer runs, so nothing is lost. Each result reports `startMs` (tap to microphone running) next to the
  answer time, in the result line and the shared results. The engine is chosen by `deviceInfo().legacyOnDevice`
  (`chooseEngine`): `SFSpeechRecognizer` where it has on-device Japanese, else the transcriber; the test can still
  switch, and Talk uses the same choice.

### 3.3 Is Apple's on-device model any good at simple Japanese?

- One button sends a fixed prompt to the Foundation Models framework (iOS 26, Apple Intelligence; the iPhone 18 Pro
  has it, and whether the iPad Air does depends on its chip). The source is My words, one list, or one started kanji's
  words. The prompt is "a short exchange that uses as many of these words as is natural", with the grammar capped at
  the learner's lesson. The screen shows each line, which of the source's words it used, and the words in it the
  learner doesn't know.
- Run for a few lists, and the learner judges the results.
- The same prompts run on the PC's Gemma (Ollama), so the two can be compared.
- **What we learn:** is an AI conversation partner worth building, and where (4.3)?
- Each dialogue line shows furigana (from the breakdown) and plays with the app's voice.
- **Talk** (`app/speaking-test/talk.tsx`) tries the conversation partner (4.3) early: the model opens, then answers
  each turn in one short line around the source's words (`talkInstructions`, grammar capped at the lesson). Each line is spoken, with furigana and the words not yet met. The learner answers with **Speak**
  (SpeechTranscriber, up to 10 s) or by typing, and can correct what was heard before **Send**. **End** lists the
  words used, and **Share** sends the transcript (`talk-test-….txt`) for `.private/`. Nothing is kept.
- Grammar in Talk and the dialogue: every line (the learner's too) names the patterns it uses (`linePatterns`, the
  same detection as the breakdown), and those past the learner's lesson show apart in amber ("Later"), which tells
  whether the model keeps to the ceiling. **Aim at** picks one pattern up to the lesson; the model is asked to use it
  (its meaning and the book's example in the prompt), a line that does is ticked, and **End** counts it for both
  sides. **Help** asks the model for an answer the learner could say ("You could say", with furigana and audio); the
  learner says it with Speak, it is never sent for them. A turtle plays a line slower (0.7×).
- **First try (20 Nov 2026, iPad Air, iOS 26.2.1, lesson 9, 2.16.2):**
  - Write a dialogue failed with `exceededContextWindowSize` (4,090 of 4,096 tokens) from a prompt of a few hundred:
    the answer ran away.
  - The Talk partner mixed English into its first line, asked 元気ですか three times, said the learner's line back as
    its own (日本語を勉強しています), never moved on, and used 〜ている (lesson 14).
  - こんにちは showed "New 今日は" and お元気 "New 御".
- **Third round (2.16.3):**
  - Every answer is capped (`maximumResponseTokens`, a temperature) and comes back as named fields (guided
    generation, a `DynamicGenerationSchema` built from TypeScript's fields): a dialogue is a list of 4–6 lines, a
    partner turn a `reaction` and a `question`, Help an `answer`. A full window says so (`contextWindow`).
  - Talk keeps one session per conversation (`startConversation` / `converse` / `endConversation`), so the model has
    the real transcript; End and leaving free it. When the window fills, a new session goes on from the last 6 turns.
  - Each conversation starts from an everyday topic (**Topic**, or one at random), and the prompts name the next 8
    lessons' grammar to avoid.
  - The code checks every partner turn (`utils/talkChecks.ts`): Latin letters, a question asked before, the
    learner's line said back, grammar past the lesson. A turn that fails is asked for again, saying why, at most
    twice; the last one is kept. The line shows "1 retry: repeat", and Share lists the turned-down lines.
  - **Instructions: English / Japanese** compares the two languages for the model's instructions.
  - The basics count by reading when written in kana, and the prefix お / ご is never a new word.

### 3.4 Recordings for the PC (optional, the learner decides)

- Share exports the learner's recordings and the voice's renderings to `.private/speech/` on the PC, never committed.
- This is only needed if pitch curves come later (4.5).

When the test is done, its results are written here and the next step is chosen.

## 4. Ideas for later steps (to be decided after step 1)

Each idea says what it needs from step 1. The order between them is decided after the test.

### 4.1 Say it

- **What:** hear the model, record yourself, play both back, try again. This is shadowing without a score.
- **Where:** the word page's speaker row, a kanji page's example words, a saved line's page, and any line shown with a
  breakdown.
- **The flow:** the model plays, you tap the mic and speak, recording stops on silence, then "Play mine" and "Again".
  A slower model is offered (`slower`, as in the listening drill).
- **Repeat after me** (hands-free, on a walk or a commute): the app goes through a set one item at a time and waits
  for you to say each one.
  - A set is a list, My words, a kanji's words, or your Saved lines.
  - For a word, it plays the word, then its example line (the shared example choice, `services/db/examples.ts`).
  - You can replay your takes at the end. Nothing is kept after you leave.
- **Needs:** 3.1. It is the simplest idea and doesn't depend on recognition.

### 4.2 Cards answered aloud

- **English → Japanese cards:** a mic on the front. You say the word, and the back shows "Heard: 食べます" and whether
  it is the same word (its spellings, readings, conjugated forms, or a homophone written with other kanji). You still
  grade the card.
- **Reading cards** (the `read` style, 食べる shown): say the reading. Recognition writes what it heard in kanji, so a
  wrong reading comes back as a different word or as nonsense. This checks a reading out loud, which a tap can't.
- **When unsure:** the alternatives are checked too, and when none of them matches, the line simply says what was
  heard. A mismatch is never shown as a miss, because the learner grades the card.
- **Needs:** 3.2. If recognition mishears a beginner too often, this waits.

### 4.3 Conversation partner

- **What:** a short spoken exchange of 4–8 turns built around **a set of the learner's words**, with the grammar
  capped at their lesson. The partner works the words in, and you get to use them.
- **The sets:**
  - **Today's words:** the words reviewed or new today, from both decks.
  - **A list:** a list's theme makes the scene (a list of food words becomes ordering at a restaurant).
  - **My words.**
  - **A kanji:** the words of a kanji you are writing (食: 食べる, 食事, 食堂).
  - **A word:** "talk about this word", from its word page.
- **Grammar:**
  - The partner keeps to the patterns the learner knows and uses them naturally.
  - Optionally, one or two patterns are chosen to aim at: from a pattern page ("Talk using this pattern"), or picked
    when starting. The partner then asks things that invite them (〜たいです → "What do you want to do this
    weekend?").
  - This is a conversation, not a drill: nothing is graded and there is no right answer (CLAUDE.md item 6 stays).
- **Two kinds**, possibly both:
  - **AI partner:** Apple's on-device model on the iPhone, or the PC's Gemma (in Onigi Reader, or from the phone over
    the home Wi-Fi link).
    - Each partner line is checked by the breakdown before it is spoken.
    - A line with too many words the learner doesn't know is written again; the rest shows them marked.
  - **Scripted** (no AI): exchanges built from the set's own example sentences and the learner's Saved lines. It is
    reliable and fully offline, but stiffer. It is decided after the AI test (3.3).
- **The flow:** the partner speaks (and the line appears), and you answer by voice.
  - You see what was heard before it is sent, and you can say it again or type it instead.
  - At the end the whole exchange is shown with breakdowns.
  - The set's words you used are ticked, and the patterns you used are listed, each opening its pattern page.
  - Any line can be saved to Saved lines (an AI line keeps its amber ✦), and any new word can go to My words or a
    list.
- **Rules:** the AI talks, and the code explains (the breakdown, the grammar it uses). The AI never corrects or grades
  you, because small models get corrections wrong. A gentle option: when your answer isn't understood, the partner
  asks again, in the way a patient person would.
- **Its own touch (an idea, open):** the exchange takes place at Tama's current stop on the Tōkaidō, a tea house in
  Hakone or an inn in Mishima, so the scene comes from the journey and the words from the learner.
- **Needs:** 3.2 and 3.3, and the learner's verdict on the test's dialogues.

### 4.4 Past conversations

**The learner's choice (20 November 2026):** conversations are kept, so the learner can go back to them.

- **What is kept:** the text only, never audio. That is the set it was about and any pattern aimed at, when it took
  place, and each turn (who, the Japanese, the heard text for the learner's turns). The words and patterns the
  learner used are derived from the turns again, not stored.
- **What it gives:**
  - Reread a conversation with its breakdowns, days later.
  - Save a line you missed at the time.
  - **Talk again** with the same set (a new conversation; the old one stays).
  - A word page can say where you last used the word: "Said in a conversation · 3 days ago". That is shown, never
    counted as knowledge; known stays card-based (`knowledgeSql`).
- **Storage** (user.db):
  - Two append-only tables: `conversations` (a stable key, its set, when it started) and `conversation_turns` (the
    conversation's key, the turn's place, who, the text, `translation_by` for AI lines).
  - A backup format bump, merged in sync:
    - a conversation is keyed by its stable key, never a row id;
    - its turns are combined by place, so the merge stays commutative and idempotent;
    - deleting a conversation calls `recordDeletion`.
  - The learner can delete one, and there is no automatic pruning: text is small.
- **Shared code:** the reader can show the same history later.

### 4.5 Pitch, as an extra

- **What:** in Say it, a word's accent drawn from the dictionary (Kanjium) as a faint target line, with your curve
  over it. Later, perhaps a small "which pattern did you hear?" drill.
- **Needs:** a pitch tracker tuned on the 3.4 recordings, and a check that the iOS voice says each word with the
  dictionary's accent (the voice is checked per word, and a word it gets wrong is skipped).

### 4.6 Speaking in Onigi Reader

- **Say it with a real voice:** a saved line's own audio clip (`pc-sources.md` V12) as the model, so the PC shadows
  native speakers, not the iOS voice.
- **Conversation** with Gemma in Study, with Chrome's microphone. Recognition on the PC is an open question: Chrome's
  built-in recognition sends audio to Google, so it would need a local recogniser (a Whisper build) or nothing.
- **To prepare now:** everything that isn't input or output (matching what was heard, building the prompts, checking
  partner lines, the conversation's turns) is written in shared `utils/` and `services/db/`, so the reader can use it.

### 4.7 Real voices from what the learner watches and listens to

The iOS voice is clear but flat. Anime, dramas, films and songs have the Japanese the learner actually wants to
understand and say.

- **Where the media come from: only the PC.** The phone can't record another app's sound, so Onigi Reader is the
  source.
  - It already keeps the sound of a saved line (`pc-sources.md` V12): WebM / Opus, about 4 KB a second, one line long.
  - This works on YouTube and the local video page.
  - Netflix and Crunchyroll are encrypted and wait for `tabCapture` (`later.md` 5.1); Apple Music is likely the same.
- **What the clips could do:**
  1. **Say it with the real line:** the scene's own voice as the model, and yours under it. On the PC first, in
     Study (4.6), then on the phone.
  2. **Repeat after me through an episode:** the lines you saved from one episode or video, in order, with their real
     sound. That is shadowing a scene.
  3. **An episode as a set:** "talk with this episode's words", the words you saved from it, so the conversation
     (4.3) draws on what you watched.
  4. **On a card's back:** a word mined from a video can play the line it came from, its real use (listening, beyond
     speaking).
- **Songs:** shadowing a song is singing along, and it works the same way. Pitch follows the melody there, not the
  word's accent, so a song line never gets a pitch curve (4.5); song lines are already marked, as `sung` readings
  are.
- **Video (maybe, later):** a few seconds of picture shows who speaks and how they feel. It costs much more than
  sound, though, and the encrypted services give a black picture, so only YouTube and the local video could have it.
  Sound comes first.
- **Getting clips to the phone:**
  - The home Wi-Fi link (`services/link.ts`) carries JSON frames today, never clips. It would carry a line's clip
    when the phone asks for it.
  - On the phone, clips live in the app's files (not user.db, not in backups, because of their size). A line without
    one still works, with the iOS voice.
  - Whether the phone plays WebM / Opus as is, or the PC converts it first, needs checking.
- **Rules:**
  - A clip is one line of something the learner watched, kept only on their own devices.
  - Clips are never in the repo, the app bundle, a shared file or anywhere online; the app ships no media.
- **Needs:** Say it (4.1) first, then the link carrying clips. More sources need V12 on the encrypted services.

## 5. The UI when speaking goes big

The concept for the screens once the ideas are built. Step 1's test screen is plain and doesn't follow it. It follows
`docs/ui-standard-phone.md`; what is new is listed here.

### 5.1 Direction

- **Speaking is a moment**, like the kanji being drawn (standard 11). In writing, your ink goes over the model's
  stroke. In speaking, your voice goes under the model's: two lines drawn on paper, the model's above and yours
  below. A screen with a voice moment has no other moment.
- **Colours:**
  - The model is **indigo** (audio, as everywhere).
  - The learner is **ink** (`colors.text`), never sage, because sage means a pass and nothing here is graded.
  - Unknown words are **amber** (guidance), underlined, never filled.
  - **Vermilion never appears** in speaking, since nothing is a miss.
- **Template check:** a chat app has bubbles and a waveform. This one has a playscript and two ink lines.

### 5.2 One microphone control, `VoiceButton`

A new shared piece (standard 8: its reason is that no existing control records). It has one look and one set of
states wherever it appears:

| State | Look | VoiceOver |
|---|---|---|
| Ready | outline circle, mic glyph | "Record" |
| Listening | indigo fill, a ring that follows your loudness (scale only) | "Recording", then the elapsed time |
| Working | the same circle, a small spinner only after 300 ms | "Listening to you" |
| Done | back to Ready; the result appears below | the result is announced (live region) |
| Not allowed | hidden on cards; on a speaking screen, one line and "Open Settings" | |

- **Tap to start, tap to stop,** with an automatic stop on silence. There is no hold-to-talk, because holding is hard
  with VoiceOver and with a thumb on a walk.
- **Size:** 64 pt where it is the screen's primary control (Say it, conversation, Repeat after me) and 44 pt on a
  card. It sits low, in the thumb's reach, as Reveal and Pass do under the canvas.
- **Haptics:** Light impact on start, none on stop, and never a Success or Error haptic. A result isn't a grade
  (standard 8).
- **Motion:** the ring follows the input level, a live meter rather than a loop. Under Reduce Motion it is a still
  ring plus "Recording 0:03" (tabular figures). Mic to stop glyph is a cross-fade with scale 0.25 → 1, press is
  `SquishPressable`.
- **Audio:** the model never plays while you record, and a tap on the mic stops any speech first.
- **Permission** is asked on the first tap, never at launch.

### 5.3 Say it sheet (`ReviewSheet`)

```
  食[た]べる                      ← headword, Mincho, furigana
  ─────────────────────────────
   ⌒⌒⌒⌒\___                    ← model, indigo
   ⌒⌒⌒\____                    ← you, ink (space reserved before you speak)
  ─────────────────────────────
     ▷ Model        ( ● )        ▷ Mine
                    Again · Slower
```

- **The curve area has a fixed height** and is drawn before you speak, so nothing jumps when your line appears. Your
  line draws left to right in about the time you spoke; under Reduce Motion it appears at once.
- **Before pitch tracking exists** (4.5), the lines are loudness over time, which still shows rhythm and length (long
  vowels, っ). With pitch they become pitch.
- **One filled primary:** the mic. "Model" and "Mine" are `AudioButton`s, and "Mine" is disabled until you have
  spoken.
- **A word's result line** appears only with pitch: "You: 頭高 · the word: 平板", in quiet text.

### 5.4 On a card

- **The 44 pt mic** sits under the card's question, centred. After you speak, the card turns as if you had tapped
  Show.
- **The back's first line** is "Heard: 食べます · same word" or "Heard: 食べ物", in secondary text with no colour.
  The grading buttons stay exactly as they are.
- **The mic is hidden** when recognition is unavailable or turned off (the `speech` setting), never disabled.

### 5.5 Conversation screen

- **A full screen,** like a session (not a sheet), opened from the Speak section (5.6), or with its set already
  chosen from a list, My words, a kanji page or a word page ("Talk with these words").
- **At the top:** the set, as a quiet row of its words. Each word is ticked once you have used it, in ink, not sage
  (it isn't a grade).
- **A playscript, not bubbles:** each turn is a short speaker label (the partner's name, "You") above the line, in
  reading size with furigana (`RubyText`). Everything is left-aligned in one column, at a readable width on the iPad.
  - The partner's unknown words carry a dotted amber underline.
  - The English is hidden; a tap on a line opens its breakdown in the stack (`useStackRoutes`), and an AI translation
    carries its ✦.
- **The bottom bar:** the 64 pt mic in the middle, "Type" on the left, "End" on the right.
  - While you speak, what is heard so far appears above the bar.
  - When you stop, it stays there with "Send" and the mic ("say it again"). Nothing is sent that you haven't seen.
- **The partner speaks** with the voice, and its line appears at once (no typewriter effect). One entrance per screen:
  a new turn fades in (`FadeIn`), and older turns don't move except to scroll.
- **The end:** the exchange as a list of lines, each with "Save line"; the patterns you used (each opening its page);
  then the words that came up that you don't know yet, each with "Add" (to My words or a list). There is no score. A `Stamp` is possible, as at the end of a
  session.
- **A past conversation** opens on the same playscript, read-only, with Save line, Add and **Talk again**.
- **Empty and error states:** one sentence each. "Couldn't hear you. Try again." "The model isn't ready yet."
  (Apple's model downloading.) "Turn on Apple Intelligence to talk." (with "Open Settings").

### 5.6 The Speak section

**The learner's choices (20 November 2026):** conversation is a major feature, so it gets its own section rather than
more rows in menus that are already full. It revolves around the learner's kanji and words, not the lessons.

- **The question it answers:** what can I say with my words today?
- **The hub, from top to bottom:**
  1. **Today's words:** the words reviewed or new today, as a quiet row, with **Talk** (the screen's one filled
     primary).
  2. **Your sets:** My words, then the learner's lists, then the kanji they are writing (most recently studied
     first). Each row has Talk and Repeat after me.
  3. **Past conversations:** the last few (the set, when, how many of its words you used), and "All" for the rest.
- **Entry points elsewhere:** "Talk with these words" on a list, on My words and on a kanji page, and "Talk about
  this word" on a word page, and "Talk using this pattern" on a pattern page (the set is then today's words). Each
  one is a quiet secondary action that opens the conversation with its set chosen,
  not a copy of the hub.
- **What stays elsewhere:**
  - Say it stays where its words and lines are (the word page, a kanji's example words, saved lines), because it
    belongs to them.
  - Cards answered aloud stay on the cards.
  - The voice and the on/off switches stay in Settings → Speech.
- **When the section appears:** with the first real speaking feature (Repeat after me can be its first content,
  before the conversation exists). It is not there in step 1, whose test screen stays in Settings.
- **Today:** nothing at first. Later, perhaps one quiet row, "Talk with today's words", if speaking becomes a daily
  habit.

### 5.7 The bar and the menu (on hold)

Speak needs a place in the navigation (`components/navigation/`: `NavDrawer` on the iPhone, `SideBar` on the iPad,
and the bottom bar). The learner's idea: sections live in the side menu, and the bottom bar keeps only the most
important places, or goes. It is **on hold**, and is decided with the learner when the Speak section arrives, with
`navigation-redesign.md` updated.

What the decision starts from:
- **The app's main goal is kanji and words.** Kanji, Words and Speak (which draws on them) come first; Lessons is a
  reference for the course.
- **A bar is worth keeping for its reach:** it is under the thumb, while the menu button is top left, the hardest
  place to reach one-handed (`navigation-redesign.md` 5).
- **A bar of four or five places** avoids a sixth tab, which Apple advises against on an iPhone.

### 5.8 Accessibility

- **With VoiceOver on,** listening starts after its announcement ends, so the recording doesn't catch VoiceOver.
- **Every voice action has a non-voice way:** Type in the conversation, and the normal Show button on cards. Speaking
  is never the only way through.
- **Results are live regions.** Nothing steals focus, and the curves have a text label ("Your line: 1.4 seconds;
  the model: 1.2").
- **Dynamic Type:** the curve area keeps its height and the text around it wraps; `MaxScale` applies on the bottom
  bar.

### 5.9 Checklist additions for speaking screens

- [ ] One `VoiceButton` look and its five states everywhere; no other recording control.
- [ ] No vermilion and no sage on a speaking screen; the learner's line is ink.
- [ ] The curve area is reserved, so nothing jumps when a result arrives.
- [ ] Nothing is sent, saved or graded from speech without the learner seeing it first.
- [ ] Under Reduce Motion: no ring pulse and no line drawing; the end states and the timer show.
- [ ] A non-voice path on every speaking screen.

## 6. Open questions

1. **The bar and the menu** (5.7): decided when the Speak section arrives.
2. **Scripted exchanges:** decided after the AI test (3.3). If Apple's model writes good dialogues, scripts may not
   be needed.
3. **The journey scene:** decided once conversations exist.
