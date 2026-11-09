# The sessions of docs/work-plan.md: one entry per step the learner can start with scripts\session.ps1.
# Dir is relative to C:\ (a sibling of japanese-app); an absolute Dir means "work in that folder, no worktree".
# There is one branch, main: every Base and Branch is main.
@{
  Sessions = @{
    # Daily puzzles: docs/daily-games.md section 10. Work in place, no worktrees.
    d9       = @{ Dir = 'C:\japanese-app'; Branch = 'main'; Base = 'main'; Model = 'opus'; Effort = 'high';
                  Prompt = 'Daily puzzles, step D9 (Narabekae: generator and checker; the screen in a later Sonnet session). Read docs/daily-games.md sections 3.6 and 10; work in this folder; follow the token rules.' }
    d9s      = @{ Dir = 'C:\japanese-app'; Branch = 'main'; Base = 'main'; Model = 'sonnet'; Effort = 'medium';
                  Prompt = 'Daily puzzles, step D9 screen (the Narabekae screen over the play reducer D9 built). Read docs/daily-games.md sections 3.6 and 10; work in this folder; follow the token rules. If you need chrome tell me before so i can activate the extension. Please skip the audio tests where a voice reads words because i am going crazy every times hearing the same 10 words..' }
    # Track V, more sources: docs/pc-sources.md. Work in place, one step after another.
    v11s     = @{ Dir = 'C:\japanese-app'; Branch = 'main'; Base = 'main'; Model = 'opus'; Effort = 'high';
                  Prompt = 'Track V, step V11s (spike: the names dictionary). Read docs/work-plan.md and docs/pc-sources.md and docs/pc-reader.md 6.7; work in this folder; follow the token rules.' }
    v12s     = @{ Dir = 'C:\japanese-app'; Branch = 'main'; Base = 'main'; Model = 'opus'; Effort = 'medium';
                  Prompt = 'Track V, step V12s (spike: audio clips of saved lines). Read docs/work-plan.md and docs/pc-sources.md; work in this folder; follow the token rules. If you need chrome tell me before so i can activate the extension. Please skip the audio tests where a voice reads words because i am going crazy every times hearing the same 10 words..' }
    v13s     = @{ Dir = 'C:\japanese-app'; Branch = 'main'; Base = 'main'; Model = 'opus'; Effort = 'medium';
                  Prompt = 'Track V, step V13s (spike: a Firefox build). Read docs/work-plan.md and docs/pc-sources.md; work in this folder; follow the token rules.' }
    v1       = @{ Dir = 'C:\japanese-app'; Branch = 'main'; Base = 'main'; Model = 'opus'; Effort = 'high';
                  Prompt = 'Track V, step V1 (spike S5: Crunchyroll + Jimaku; the learner is here with a Crunchyroll login and a Jimaku key). Read docs/work-plan.md and docs/pc-sources.md and docs/pc-reader.md 4.4 and 6.6; work in this folder; follow the token rules. If you need chrome tell me before so i can activate the extension. Please skip the audio tests where a voice reads words because i am going crazy every times hearing the same 10 words..' }
    v4       = @{ Dir = 'C:\japanese-app'; Branch = 'main'; Base = 'main'; Model = 'sonnet'; Effort = 'high';
                  Prompt = 'Track V, step V4 (the Jimaku and AniList client). Read docs/work-plan.md and docs/pc-sources.md; work in this folder; follow the token rules. If you need chrome tell me before so i can activate the extension. Please skip the audio tests where a voice reads words because i am going crazy every times hearing the same 10 words..' }
    v5       = @{ Dir = 'C:\japanese-app'; Branch = 'main'; Base = 'main'; Model = 'sonnet'; Effort = 'high';
                  Prompt = 'Track V, step V5 (the Crunchyroll adapter). Read docs/work-plan.md and docs/pc-sources.md; work in this folder; follow the token rules. If you need chrome tell me before so i can activate the extension. Please skip the audio tests where a voice reads words because i am going crazy every times hearing the same 10 words..' }
  }
}
