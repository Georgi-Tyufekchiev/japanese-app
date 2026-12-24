# 4C. Gap game player and Video test (plan section 4.4)
Own: app/gaps.tsx, components/songs/gaps/* except GapStart.tsx, app/video-test.tsx, tests gapGameScreen, videoTestScreen.
Player, lyric, gap, choices and timer keep fixed places between turns; choices never move under a finger while video loads (reserve heights). Shared feedback colours, buttons, end summary in the DrillSummary vocabulary (numeral score, one stamp, missed lines as rows, clear next action). Keep countdown, audio/video fallback, pause, replay, review, sound, modes, scoring, logging. Lyric with ruby never clipped; long lines wrap.
video-test: diagnostic page on shared form rows, buttons, StateView; every strategy and trial output kept.
Focused: 'gapGameScreen|gapGame|gapRound|gapTasks|videoTestScreen'.

Findings to handle: components/songs/gaps/palette.ts tints: retune to the phone palette. The gap settings sheet keeps the always-dark Reels palette when opened from the themed Songs tab: it must follow the theme there and stay dark over the player. BottomSheet titles cut a long title to one line: you may allow two lines in components/BottomSheet.tsx (nothing else there).
