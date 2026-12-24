# 5B. Flashcards (plan section 4.5)
Own: app/flashcards.tsx, components/{FlashcardContent,CardVoice,KeepGoing,VoiceButton,WordSwiper(read only)}.tsx.
States stay distinct: first encounter, recall, reveal, rating; practice vs scheduled. PracticeHeader; the word/kanji alone, large (Mincho), on the flat page, nothing that gives the answer away before reveal (no reading, no audio, no a11y leak); reveal shows reading (ruby), pitch, meaning, then context, without moving the headword. Rating buttons: four still, equal, fixed at the bottom, word + interval as now, colour + label (tones: miss, guide, primary/neutral, pass), 52 high, wrap at large text.
Reveal primary "Show answer". Undo, voice, detail links, settings kept. End: DrillSummary vocabulary/KeepGoing. FSRS, logging, order unchanged.
Focused: 'card|flashcard|introductions|contextCard|mixedReview' and guards.

## Also fix (found by the harness)
`app/flashcards.tsx`: FlashcardFront, the furigana/audio row and FlashcardBack are siblings with the same `key={at}`, so React reports a duplicate key
once the answer shows. Give each its own key (`front-`, `tools-`, `back-`), keeping the remount per card.
