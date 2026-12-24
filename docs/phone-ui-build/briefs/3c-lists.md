# 3C. Lists and importing (plan section 4.3)
Own: app/(tabs)/words/lists/**, app/(tabs)/words/add-to-list.tsx, components/{AddToListSheet,ListSearchResults,PracticeCountSheet,OptionSheet}.tsx.
index: "Course" and "Your lists" sections; rows: name (Japanese in Mincho when it is), count + known as detail, chevron; New list and Import as clear actions (header + icon → sheet). Search as now. [id]: title, count line, one primary (the list's natural practice), other practice modes in one soft "Options"; search/filter; word/kanji switch as text tabs; add/remove/bulk; rename, export, delete in an explicit "⋯" menu with labels; delete confirms with the verb.
import, paste, photo-words: one flow look: input → preview → confirm → result. Preview shows destination, matches, ambiguous, skipped, duplicates as counted sections with rows; the primary says exactly what it does ("Add 34 words"), disabled while busy; result says what was written only after the write. Cancel, denied permission, partial results and Retry stay legible; format handling unchanged.
add-to-list: rows with check state and count, New list inline; same component for words and kanji.
Focused: 'list|import|photoWords|paste' and guards.

Finding to fix: words/lists/[id] drill buttons break a label mid-word ("Meaning s") at 390 wide. Kanji tiles: 3A exports `useKanjiGridColumns()` for the grid (see components/KanjiGridCard.tsx / components/kanji); use it so lists get 2 columns at large text.
