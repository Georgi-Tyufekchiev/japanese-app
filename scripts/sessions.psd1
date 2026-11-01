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
    daily    = @{ Dir = 'ja-daily'; Branch = 'daily'; Base = 'reader'; Model = 'opus'; Effort = 'high';
                  Prompt = 'Track D, daily puzzles (the generators). Read docs/work-plan.md for the track; work in this folder; follow the token rules. If you need chrome tell me before so i can activate the extension. Please skip the audio tests where a voice reads words because i am going crazy every times hearing the same 10 words..' }
  }
}
