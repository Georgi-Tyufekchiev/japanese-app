# Speaking: cards answered aloud

Status is kept in `docs/work-plan.md`.

**The learner's choice (30 November 2026):** answering cards aloud is the only speaking feature. The Speak section
(navigation row, Repeat after me), Say it (the mic sheet on word pages, kanji example words, saved lines and the
breakdown), the temporary speaking test in Settings (recording, Talk with Apple's on-device model) and the plan for an
AI conversation partner were removed in 2.19.0, with their Swift (recording to WAV, the voice rendered to a file,
Foundation Models). The speaking concept of 20–23 November 2026 is in git history before that build.

## 1. Rules

- **Offline, on the device, free.** Recognition runs on the device; no audio is kept or leaves it.
- **Native code collects input; the logic stays in TypeScript** (CLAUDE.md constraint 1).
- **A guide, never a grade.** Nothing heard changes a rating, the scheduling or the log; the learner still grades every
  card.

## 2. Which cards

`components/CardVoice.tsx` in the flashcard session (`app/flashcards.tsx`, so also English → Japanese practice) and
Practice's card questions (`components/drills/CardQuestion.tsx`, `PracticeRunner.tsx`). Which cards
(`cardVoiceTarget`, `utils/cardVoice.ts`): a word's English → Japanese card, and a word's reading card written with
kanji, unless the reading is shown on card fronts; never kanji cards, introductions, listening or context cards. The
list word review (`app/drills/words.tsx`) has its own card and no mic.

- **The 44 pt mic** (`VoiceButton`) sits under the card's question, centred. After the learner speaks, the card turns
  as if they had tapped Show.
- **The back's first line** is `heardLine`: "Heard: 食べます · same word" or "Heard: 食べ物", secondary text, no colour,
  announced to VoiceOver. A mismatch is never shown as a miss.
- **Matching** (`matchHeardWord`, `services/db/voiceMatch.ts` over `utils/voiceMatch.ts`): spelling first, then sound
  (the transcript's reading from the breakdown), the alternatives too; the word's conjugated forms (`conjugate`, written
  and in kana) count as the word, so 食べます and 勉強します match; a homophone written with other kanji passes.
- Nothing heard or an error leaves the front, with one quiet line under the mic.
- **The setting:** `speech` `answerAloud` (on by default; per device, as `speech` is), the Settings → Speech row
  "Answer cards aloud", shown only where recognition exists. The mic is hidden when it is off, unavailable or refused,
  never disabled.

## 3. The voice pieces

- `services/voice.ts`: `voiceAvailability` (`recognize`), `requestVoice` (microphone, then speech recognition; asked on
  the first tap, never at launch), `recognizeSpeech`, `prepareRecognition` (run when a session opens, so the first tap
  listens at once), `deviceEngine` (`chooseEngine`, `utils/voice.ts`), `canStopListening` / `stopListening`,
  `watchVoiceLevel`. Without the native module everything is unavailable and calls fail with `noModule`.
- **Engines** (`modules/kanji-input`, `SpeechRecognition.swift`): `SFSpeechRecognizer` with on-device recognition
  where the device has on-device Japanese (`deviceInfo().legacyOnDevice`; it listens the moment the mic is tapped),
  else `SpeechTranscriber` (iOS 26), whose locale, model check and format are found once and an analyzer made ahead.
  Never online recognition: that would send the audio to Apple.
- **Measured** (20 November 2026): the iPhone 18 Pro's transcriber heard 7 of 8 single words; the iPad Air's
  `SFSpeechRecognizer` 38 of 39 words and phrases, about 85 ms to the answer.

## 4. `VoiceButton`

The one microphone control (`components/VoiceButton.tsx`); no other recording control.

| State | Look | VoiceOver |
|---|---|---|
| Ready | outline circle, mic glyph | "Record" |
| Listening | indigo fill, a ring that follows the loudness (`onVoiceLevel` → `levelFromDb` → `useVoiceLevel`) | "Recording", then the elapsed time |
| Working | the same circle, a small spinner only after 300 ms | "Listening to you" |
| Done | back to Ready; the result appears below | the result is announced (live region) |
| Not allowed | hidden on cards | |

- Tap to start, tap to stop (where the build has `stopListening`), with an automatic stop on silence; no hold-to-talk.
- Light impact on start, none on stop, never a Success or Error haptic.
- Under Reduce Motion the ring is still and "Recording 0:03" shows (tabular figures).
- The voice never plays while the learner speaks: a tap on the mic stops any speech first (`stopSpeaking`).
- No vermilion and no sage: nothing here is a pass or a miss.
