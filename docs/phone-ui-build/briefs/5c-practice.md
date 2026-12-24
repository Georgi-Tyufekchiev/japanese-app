# 5C. Practice sessions, word drills, number listening (plan section 4.5)
Own: app/practice-session.tsx, app/drills/*.tsx, app/number-listening.tsx, components/drills/{PracticeRunner,CardQuestion,ClozeQuestion,CompoundQuestion,ListeningQuestion,ReadingQuestion}.tsx, components/{QuizChoices,NumberPad}.tsx.
One layout for all: PracticeHeader, one instruction line, the Japanese on the flat page (no card), choices like the workbook's (bordered surface tiles, 52+ high, wrapping, right mint + check, wrong persimmon + cross + the right one marked), feedback (verdict, full sentence with ruby, translation with ✦ rule, audio, reason/word row), ActionBar Next/Finish/Reveal/grading tones, DrillSummary at the end.
Keep: compound per-kanji feedback and progress, source, count selector, practice-only rules, no early audio/reading, one log per answer, rapid double tap guard, early Close, empty queue.
number-listening: audio + replay lead, pad reachable at 320x568 with the answer hidden until checked; nothing logged.
Focused: 'practiceSession|practiceChoice|drills|numberListening|numberPad|gapTasks|formEnglish' and guards.
