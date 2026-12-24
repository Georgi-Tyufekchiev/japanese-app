# 1C. Reference pages and the full pattern page (plan section 4.1)
Files you own: app/(tabs)/lessons/{particles,questions,connectors,giving,endings,verbs,kosoado,numbers}.tsx, app/(tabs)/lessons/grammar/[id].tsx, components/{ReferenceItem,ComparisonItem,ConjugationTable,ExampleBlock,GrammarDiagram,referenceLoaders}.tsx/ts,
components/diagrams/*. ExampleBlock is also used by the lesson page and others: keep its props.
Ready: utils/patternHeadings.ts `patternHeading(pattern)`; use it for every visible pattern title.
1. One page structure for all eight topics: optional in-page jump index (compact text tabs or a short row list, only where the page has 3+ parts), then sections with SectionTitle on flat page, items as bilingual rows/expanders with hairlines. No bordered cards, no colour-coded boxes. Comparisons and
   diagrams use the full width. If several pages repeat the same scaffolding, extract ONE small shared component (components/lesson/ is another builder's folder: put yours in components/reference/).
2. Keep every sentence, note, example, link, audio, expander, highlight param and anchor (deep links from the breakdown open an item: keep that working). Grammar text does not change by a character.
3. Diagrams: new palette via tokens, arrows and people legible at 320 wide, labels not under 12, no clipped ruby. Verb class changes readable. Wide tables reflow or stack at large text; where a table must scroll sideways only the table scrolls.
   numbers.tsx: number listening entry stays prominent as the one primary; counters' exceptions readable (exception marked by weight + label, not colour alone).
4. grammar/[id].tsx: header title "Lesson 11" (or the level place). Lead: heading Japanese 34 Mincho with ruby, English under it; example with audio, translation, "Break it down"; hairline; "How it works" (formation, note), diagram, Notes, Good to know, See also, then Saved / Your sentences /
   Real sentences with attribution, previous/next as two plain rows. If utils/workbook has exercises for the pattern, primary "Practise this pattern" -> /grammar-drill { lesson: pattern.mnn, mode: 'pattern', pattern: id } (another builder adds that mode in app/grammar-drill.tsx).
   The side-label two-column layout goes: labels become section titles.
Focused suites: 'grammarDiagrams|Diagram|particles|questions|connectors|giving|sentenceEndings|kosoado|numbers|referenceLesson|patternHeadings' plus the guards.
Shoot all nine pages full height at 390 and 320 and read every image.
