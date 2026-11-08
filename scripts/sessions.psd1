# The sessions of docs/work-plan.md §1 and §6: one entry per step the learner can start with scripts\session.ps1.
# Dir is relative to C:\ (a sibling of japanese-app); an absolute Dir means "work in that folder, no worktree".
# Base is the branch the worktree starts from and is merged back into: reader or main.
@{
  Sessions = @{
    garden   = @{ Dir = 'C:\japanese-app'; Branch = 'reader'; Base = 'reader'; Model = 'sonnet'; Effort = 'high';
                  Prompt = 'Track G, the next garden step. Read docs/work-plan.md and docs/pc-garden.md section 11; work in this folder; follow the token rules. If you need chrome tell me before so i can activate the extension. Please skip the audio tests where a voice reads words because i am going crazy every times hearing the same 10 words..' }
    s1       = @{ Dir = 'ja-songs'; Branch = 'songs'; Base = 'reader'; Model = 'opus'; Effort = 'high';
                  Prompt = 'Track S, step S1. Read docs/work-plan.md for the track; work in this folder; follow the token rules. If you need chrome tell me before so i can activate the extension. Please skip the audio tests where a voice reads words because i am going crazy every times hearing the same 10 words..' }
    s2       = @{ Dir = 'ja-songs'; Branch = 'songs'; Base = 'reader'; Model = 'sonnet'; Effort = 'high';
                  Prompt = 'Track S, step S2. Read docs/work-plan.md for the track and its handoff; work in this folder; follow the token rules. If you need chrome tell me before so i can activate the extension. Please skip the audio tests where a voice reads words because i am going crazy every times hearing the same 10 words..' }
    s3       = @{ Dir = 'ja-songs'; Branch = 'songs'; Base = 'reader'; Model = 'sonnet'; Effort = 'high';
                  Prompt = 'Track S, step S3. Read docs/work-plan.md for the track and its handoff; work in this folder; follow the token rules. If you need chrome tell me before so i can activate the extension. Please skip the audio tests where a voice reads words because i am going crazy every times hearing the same 10 words..' }
    s4       = @{ Dir = 'ja-songs'; Branch = 'songs'; Base = 'reader'; Model = 'sonnet'; Effort = 'medium';
                  Prompt = 'Track S, step S4. Read docs/work-plan.md for the track and its handoff; work in this folder; follow the token rules. If you need chrome tell me before so i can activate the extension. Please skip the audio tests where a voice reads words because i am going crazy every times hearing the same 10 words..' }
    s5       = @{ Dir = 'ja-songbreakdown'; Branch = 'songbreakdown'; Base = 'main'; Model = 'sonnet'; Effort = 'high';
                  Prompt = 'Track S, step S5. Read docs/work-plan.md for the track; work in this folder; follow the token rules. If you need chrome tell me before so i can activate the extension. Please skip the audio tests where a voice reads words because i am going crazy every times hearing the same 10 words..' }
    s6       = @{ Dir = 'ja-ai'; Branch = 'ai'; Base = 'reader'; Model = 'opus'; Effort = 'high';
                  Prompt = 'Track S, step S6 (start with the spike). Read docs/work-plan.md for the track; work in this folder; follow the token rules. If you need chrome tell me before so i can activate the extension. Please skip the audio tests where a voice reads words because i am going crazy every times hearing the same 10 words..' }
    h1       = @{ Dir = 'ja-shop'; Branch = 'shop'; Base = 'reader'; Model = 'opus'; Effort = 'medium';
                  Prompt = 'Track H, step H1. Read docs/work-plan.md for the track; work in this folder; follow the token rules. If you need chrome tell me before so i can activate the extension. Please skip the audio tests where a voice reads words because i am going crazy every times hearing the same 10 words..' }
    h2       = @{ Dir = 'ja-shop'; Branch = 'shop'; Base = 'reader'; Model = 'sonnet'; Effort = 'high';
                  Prompt = 'Track H, step H2. Read docs/work-plan.md and docs/pc-shop.md; work in this folder; follow the token rules. If you need chrome tell me before so i can activate the extension. Please skip the audio tests where a voice reads words because i am going crazy every times hearing the same 10 words..' }
    l2       = @{ Dir = 'ja-link'; Branch = 'link'; Base = 'main'; Model = 'opus'; Effort = 'high';
                  Prompt = 'Track L, step L2. Read docs/work-plan.md for the track; work in this folder; follow the token rules. If you need chrome tell me before so i can activate the extension. Please skip the audio tests where a voice reads words because i am going crazy every times hearing the same 10 words..' }
    practice = @{ Dir = 'ja-practice'; Branch = 'practice'; Base = 'reader'; Model = 'sonnet'; Effort = 'medium';
                  Prompt = 'Track D, the practice sheet. Read docs/work-plan.md for the track; work in this folder; follow the token rules. If you need chrome tell me before so i can activate the extension. Please skip the audio tests where a voice reads words because i am going crazy every times hearing the same 10 words..' }
    stats    = @{ Dir = 'ja-stats'; Branch = 'stats'; Base = 'reader'; Model = 'sonnet'; Effort = 'medium';
                  Prompt = 'Track D, stats. Read docs/work-plan.md for the track; work in this folder; follow the token rules. If you need chrome tell me before so i can activate the extension. Please skip the audio tests where a voice reads words because i am going crazy every times hearing the same 10 words..' }
    # Daily puzzles: docs/daily-games.md section 10 (planned 3 November 2026, not started). Work in place, no worktrees.
    d2       = @{ Dir = 'C:\japanese-app-main'; Branch = 'main'; Base = 'main'; Model = 'sonnet'; Effort = 'high';
                  Prompt = 'Daily puzzles, step D2 (shared data on main). Read docs/daily-games.md sections 7 and 10; work in this folder; follow the token rules. When done, merge main into reader in C:\japanese-app.' }
    d3       = @{ Dir = 'C:\japanese-app'; Branch = 'reader'; Base = 'reader'; Model = 'opus'; Effort = 'high';
                  Prompt = 'Daily puzzles, step D3 (generators part 1: Wado, Hive). Read docs/daily-games.md sections 2, 3, 8, 9 and 10; work in this folder; follow the token rules.' }
    d4       = @{ Dir = 'C:\japanese-app'; Branch = 'reader'; Base = 'reader'; Model = 'opus'; Effort = 'high';
                  Prompt = 'Daily puzzles, step D4 (generators part 2: Nakama, Chinto). Read docs/daily-games.md sections 3, 9 and 10; work in this folder; follow the token rules.' }
    d5       = @{ Dir = 'C:\japanese-app'; Branch = 'reader'; Base = 'reader'; Model = 'sonnet'; Effort = 'high';
                  Prompt = 'Daily puzzles, step D5 (the Daily view, Wado and Hive screens, the word list, sharing). Read docs/daily-games.md sections 4, 5, 8 and 10; work in this folder; follow the token rules. If you need chrome tell me before so i can activate the extension. Please skip the audio tests where a voice reads words because i am going crazy every times hearing the same 10 words..' }
    d6       = @{ Dir = 'C:\japanese-app'; Branch = 'reader'; Base = 'reader'; Model = 'sonnet'; Effort = 'medium';
                  Prompt = 'Daily puzzles, step D6 (Nakama and Chinto screens). Read docs/daily-games.md sections 3 and 10; work in this folder; follow the token rules. If you need chrome tell me before so i can activate the extension. Please skip the audio tests where a voice reads words because i am going crazy every times hearing the same 10 words..' }
    d7a      = @{ Dir = 'C:\japanese-app'; Branch = 'reader'; Base = 'reader'; Model = 'opus'; Effort = 'medium';
                  Prompt = 'Daily puzzles, step D7a (the treats data and sprite prompts). Read docs/daily-games.md sections 6 and 10; work in this folder; follow the token rules.' }
    d7b      = @{ Dir = 'C:\japanese-app'; Branch = 'reader'; Base = 'reader'; Model = 'sonnet'; Effort = 'medium';
                  Prompt = 'Daily puzzles, step D7b (the teahouse in the garden). Read docs/daily-games.md sections 6 and 10; work in this folder; follow the token rules. If you need chrome tell me before so i can activate the extension. Please skip the audio tests where a voice reads words because i am going crazy every times hearing the same 10 words..' }
    d8       = @{ Dir = 'C:\japanese-app'; Branch = 'reader'; Base = 'reader'; Model = 'opus'; Effort = 'high';
                  Prompt = 'Daily puzzles, step D8 (the crossword: templates, precompute, preview; the screen in a later Sonnet session). Read docs/daily-games.md sections 3.5, 10 and 12; work in this folder; follow the token rules.' }
    d9       = @{ Dir = 'C:\japanese-app'; Branch = 'reader'; Base = 'reader'; Model = 'opus'; Effort = 'high';
                  Prompt = 'Daily puzzles, step D9 (Narabekae: generator and checker; the screen in a later Sonnet session). Read docs/daily-games.md sections 3.6 and 10; work in this folder; follow the token rules.' }
    d8s      = @{ Dir = 'C:\japanese-app'; Branch = 'reader'; Base = 'reader'; Model = 'sonnet'; Effort = 'medium';
                  Prompt = 'Daily puzzles, step D8 screen (the crossword screen over the play reducer D8 built). Read docs/daily-games.md sections 3.5, 10 and 12; work in this folder; follow the token rules. If you need chrome tell me before so i can activate the extension. Please skip the audio tests where a voice reads words because i am going crazy every times hearing the same 10 words..' }
    d9s      = @{ Dir = 'C:\japanese-app'; Branch = 'reader'; Base = 'reader'; Model = 'sonnet'; Effort = 'medium';
                  Prompt = 'Daily puzzles, step D9 screen (the Narabekae screen over the play reducer D9 built). Read docs/daily-games.md sections 3.6 and 10; work in this folder; follow the token rules. If you need chrome tell me before so i can activate the extension. Please skip the audio tests where a voice reads words because i am going crazy every times hearing the same 10 words..' }
    # Track T, learner's TODO (docs/track-t.md has the design): on main, then merged into reader. T1 is built.
    t2       = @{ Dir = 'C:japanese-app-main'; Branch = 'main'; Base = 'main'; Model = 'sonnet'; Effort = 'medium';
                  Prompt = 'Track T, step T2 (Making questions: the page, three new grammar patterns, the example probe). Read docs/work-plan.md and docs/track-t.md; work in this folder; follow the token rules. Commit on main, then merge main into reader in C:japanese-app.' }
    t3       = @{ Dir = 'C:japanese-app-main'; Branch = 'main'; Base = 'main'; Model = 'sonnet'; Effort = 'medium';
                  Prompt = 'Track T, step T3 (Connectors: the page and the new starters). Read docs/work-plan.md and docs/track-t.md; work in this folder; follow the token rules. Commit on main, then merge main into reader in C:japanese-app.' }
    # Track V, more sources: docs/pc-sources.md. Work in place, one step after another.
    v3       = @{ Dir = 'C:\japanese-app'; Branch = 'reader'; Base = 'reader'; Model = 'sonnet'; Effort = 'high';
                  Prompt = 'Track V, step V3 (the local video player page). Read docs/work-plan.md and docs/pc-sources.md; work in this folder; follow the token rules. If you need chrome tell me before so i can activate the extension. Please skip the audio tests where a voice reads words because i am going crazy every times hearing the same 10 words..' }
    v6       = @{ Dir = 'C:\japanese-app'; Branch = 'reader'; Base = 'reader'; Model = 'sonnet'; Effort = 'high';
                  Prompt = 'Track V, step V6 (any page: Shift + hover and Underline this page). Read docs/work-plan.md and docs/pc-sources.md, including the V6 decisions; work in this folder; follow the token rules. If you need chrome tell me before so i can activate the extension. Please skip the audio tests where a voice reads words because i am going crazy every times hearing the same 10 words..' }
    v7       = @{ Dir = 'C:\japanese-app'; Branch = 'reader'; Base = 'reader'; Model = 'sonnet'; Effort = 'medium';
                  Prompt = 'Track V, step V7 (the text reader). Read docs/work-plan.md and docs/pc-sources.md; work in this folder; follow the token rules. If you need chrome tell me before so i can activate the extension. Please skip the audio tests where a voice reads words because i am going crazy every times hearing the same 10 words..' }
    v8       = @{ Dir = 'C:\japanese-app'; Branch = 'reader'; Base = 'reader'; Model = 'sonnet'; Effort = 'medium';
                  Prompt = 'Track V, step V8 (words looked up 3+ times). Read docs/work-plan.md and docs/pc-sources.md; work in this folder; follow the token rules. If you need chrome tell me before so i can activate the extension. Please skip the audio tests where a voice reads words because i am going crazy every times hearing the same 10 words..' }
    v9       = @{ Dir = 'C:\japanese-app'; Branch = 'reader'; Base = 'reader'; Model = 'sonnet'; Effort = 'high';
                  Prompt = 'Track V, step V9 (MKV subtitles). Read docs/work-plan.md and docs/pc-sources.md; work in this folder; follow the token rules. If you need chrome tell me before so i can activate the extension. Please skip the audio tests where a voice reads words because i am going crazy every times hearing the same 10 words..' }
    v10      = @{ Dir = 'C:\japanese-app'; Branch = 'reader'; Base = 'reader'; Model = 'sonnet'; Effort = 'medium';
                  Prompt = 'Track V, step V10 (EPUB). Read docs/work-plan.md and docs/pc-sources.md; work in this folder; follow the token rules. If you need chrome tell me before so i can activate the extension. Please skip the audio tests where a voice reads words because i am going crazy every times hearing the same 10 words..' }
    v11s     = @{ Dir = 'C:\japanese-app'; Branch = 'reader'; Base = 'reader'; Model = 'opus'; Effort = 'high';
                  Prompt = 'Track V, step V11s (spike: the names dictionary). Read docs/work-plan.md and docs/pc-sources.md and docs/pc-reader.md 6.7; work in this folder (main for dict.db changes, then merge into reader); follow the token rules.' }
    v12s     = @{ Dir = 'C:\japanese-app'; Branch = 'reader'; Base = 'reader'; Model = 'opus'; Effort = 'medium';
                  Prompt = 'Track V, step V12s (spike: audio clips of saved lines). Read docs/work-plan.md and docs/pc-sources.md; work in this folder; follow the token rules. If you need chrome tell me before so i can activate the extension. Please skip the audio tests where a voice reads words because i am going crazy every times hearing the same 10 words..' }
    v13s     = @{ Dir = 'C:\japanese-app'; Branch = 'reader'; Base = 'reader'; Model = 'opus'; Effort = 'medium';
                  Prompt = 'Track V, step V13s (spike: a Firefox build). Read docs/work-plan.md and docs/pc-sources.md; work in this folder; follow the token rules.' }
    v1       = @{ Dir = 'C:\japanese-app'; Branch = 'reader'; Base = 'reader'; Model = 'opus'; Effort = 'high';
                  Prompt = 'Track V, step V1 (spike S5: Crunchyroll + Jimaku; the learner is here with a Crunchyroll login and a Jimaku key). Read docs/work-plan.md and docs/pc-sources.md and docs/pc-reader.md 4.4 and 6.6; work in this folder; follow the token rules. If you need chrome tell me before so i can activate the extension. Please skip the audio tests where a voice reads words because i am going crazy every times hearing the same 10 words..' }
    v4       = @{ Dir = 'C:\japanese-app'; Branch = 'reader'; Base = 'reader'; Model = 'sonnet'; Effort = 'high';
                  Prompt = 'Track V, step V4 (the Jimaku and AniList client). Read docs/work-plan.md and docs/pc-sources.md; work in this folder; follow the token rules. If you need chrome tell me before so i can activate the extension. Please skip the audio tests where a voice reads words because i am going crazy every times hearing the same 10 words..' }
    v5       = @{ Dir = 'C:\japanese-app'; Branch = 'reader'; Base = 'reader'; Model = 'sonnet'; Effort = 'high';
                  Prompt = 'Track V, step V5 (the Crunchyroll adapter). Read docs/work-plan.md and docs/pc-sources.md; work in this folder; follow the token rules. If you need chrome tell me before so i can activate the extension. Please skip the audio tests where a voice reads words because i am going crazy every times hearing the same 10 words..' }
  }
}
