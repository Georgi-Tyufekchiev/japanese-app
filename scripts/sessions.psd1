# The sessions of docs/work-plan.md: one entry per step the learner can start with scripts\session.ps1.
# Dir is relative to C:\ (a sibling of japanese-app); an absolute Dir means "work in that folder, no worktree".
# There is one branch, main: every Base and Branch is main.
@{
  Sessions = @{
    # Track V, more sources: docs/later.md 5 (designs) and docs/pc-sources.md (as built). Work in place, one step after another.
    v12s     = @{ Dir = 'C:\japanese-app'; Branch = 'main'; Base = 'main'; Model = 'opus'; Effort = 'medium';
                  Prompt = 'Track V, step V12s (spike: audio clips of saved lines). Read docs/work-plan.md, docs/later.md 5 and docs/pc-sources.md; work in this folder; follow the token rules. If you need chrome tell me before so i can activate the extension. Please skip the audio tests where a voice reads words because i am going crazy every times hearing the same 10 words..' }
    v13s     = @{ Dir = 'C:\japanese-app'; Branch = 'main'; Base = 'main'; Model = 'opus'; Effort = 'medium';
                  Prompt = 'Track V, step V13s (spike: a Firefox build). Read docs/work-plan.md, docs/later.md 5 and docs/pc-sources.md; work in this folder; follow the token rules.' }
    v1       = @{ Dir = 'C:\japanese-app'; Branch = 'main'; Base = 'main'; Model = 'opus'; Effort = 'high';
                  Prompt = 'Track V, step V1 (spike S5: Crunchyroll + Jimaku; the learner is here with a Crunchyroll login and a Jimaku key). Read docs/work-plan.md, docs/later.md 5.3 and docs/pc-reader.md 6.6; work in this folder; follow the token rules. If you need chrome tell me before so i can activate the extension. Please skip the audio tests where a voice reads words because i am going crazy every times hearing the same 10 words..' }
    v4       = @{ Dir = 'C:\japanese-app'; Branch = 'main'; Base = 'main'; Model = 'sonnet'; Effort = 'high';
                  Prompt = 'Track V, step V4 (the Jimaku and AniList client). Read docs/work-plan.md, docs/later.md 5 and docs/pc-sources.md; work in this folder; follow the token rules. If you need chrome tell me before so i can activate the extension. Please skip the audio tests where a voice reads words because i am going crazy every times hearing the same 10 words..' }
    v5       = @{ Dir = 'C:\japanese-app'; Branch = 'main'; Base = 'main'; Model = 'sonnet'; Effort = 'high';
                  Prompt = 'Track V, step V5 (the Crunchyroll adapter). Read docs/work-plan.md, docs/later.md 5 and docs/pc-sources.md; work in this folder; follow the token rules. If you need chrome tell me before so i can activate the extension. Please skip the audio tests where a voice reads words because i am going crazy every times hearing the same 10 words..' }
  }
}
