# KanjiApp and Onigi Reader documentation

Start with the [project overview](../README.md) for setup. For changes, read the [contributor guide](../CLAUDE.md) and the relevant section of the [architecture and data rules](rules.md).

| Task | Where to start |
| --- | --- |
| Find current work and release checks | [Work plan](work-plan.md) · [Device and browser checklist](testing-checklist.md) |
| Build and install on iOS | [IPA and SideStore](ios-sideload.md) |
| Check data safety | [Sync and backups](sync.md) · [Database performance](db-performance.md) |
| Investigate a Japanese error | [Quality checks](japanese-quality.md) · [Known mistakes and regression cases](japanese-mistakes.md) |
| Plan future work | [Proposals](later.md) · [Reels roadmap](reels-roadmap.md) |

## Learning and review

- [Guided session](guided-session.md), [practice](practice.md) and [lessons and notes](lesson-and-speaking.md)
- [Grammar drills](grammar-drill.md), [speaking cards](speaking.md) and [number listening](number-listening.md)
- [Stats](stats.md), [exporting a learning report](learning-report.md) and [FSRS scheduling](fsrs-optimization.md)
- [Daily games](daily-games.md), [Tama’s journey](journey.md) and [widgets](widgets.md)

## Songs and Japanese text

- [Songs, Reels and the gap game](songs.md) · [Editing English](songs.md#translation-review-and-learner-edits) · [AI explanations, privacy and spending](ai-explanations.md)
- [Sentence breakdown](breakdown.md) · [Local model evaluation](local-japanese-quality.md) · [Preparing translations on PC](batch-c-song-translation.md)
- [Reels regression cases and dictionary rebuilds](reels-next.md) · [Phone validation](reels-phone-plan.md) · [Original N5 reproduction cases](reels-n5-plan.md)
- [N5 word decisions](n5-word-review.md) · [Sentence link decisions](n5-link-review.md)
- [Example words](example-words.md) · [Sentence selection](example-sentences.md) · [Tatoeba sources](tatoeba.md)

## Interface and platform

| Platform | Implementation | Design references |
| --- | --- | --- |
| iPhone and iPad | [Navigation](navigation-redesign.md) · [Interface standard](ui-standard-phone.md) | [Version 3 redesign](phone-ui-overhaul.md) |
| Onigi Reader | [Architecture and features](pc-reader.md) · [Text and video sources](pc-sources.md) · [Garden](pc-garden.md) | [Interface standard](ui-standard-pc.md) · [Previous design](pc-redesign.md) · [Next design and prototype](pc-next/README.md) |

## Maintaining these docs

Keep decisions in the work plan, behavior in each feature guide and proposals in the future work list. Move useful regression cases out of completed handoffs. Keep numbered headings stable when code cites them.

Run `npm test -- --runInBand docCitations` after moving a guide. The checks cover numbered citations, named docs, local Markdown links and this index.

The [course lists](vocabulary/) are inputs to course presets and database tests. Keep them in place. The [garden art](pc-garden-art/) holds the original HTML reference sheets. Keep personal notes, backups and private review screenshots outside version control.
