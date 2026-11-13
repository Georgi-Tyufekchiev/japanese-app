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
                  Prompt = 'Track V, step V11s (spike: the names dictionary). Read docs/work-plan.md and docs/pc-sources.md and docs/breakdown.md 2; work in this folder; follow the token rules.' }
    v12s     = @{ Dir = 'C:\japanese-app'; Branch = 'main'; Base = 'main'; Model = 'opus'; Effort = 'medium';
                  Prompt = 'Track V, step V12s (spike: audio clips of saved lines). Read docs/work-plan.md and docs/pc-sources.md; work in this folder; follow the token rules. If you need chrome tell me before so i can activate the extension. Please skip the audio tests where a voice reads words because i am going crazy every times hearing the same 10 words..' }
    v13s     = @{ Dir = 'C:\japanese-app'; Branch = 'main'; Base = 'main'; Model = 'opus'; Effort = 'medium';
                  Prompt = 'Track V, step V13s (spike: a Firefox build). Read docs/work-plan.md and docs/pc-sources.md; work in this folder; follow the token rules.' }
    v1       = @{ Dir = 'C:\japanese-app'; Branch = 'main'; Base = 'main'; Model = 'opus'; Effort = 'high';
                  Prompt = 'Track V, step V1 (spike S5: Crunchyroll + Jimaku; the learner is here with a Crunchyroll login and a Jimaku key). Read docs/work-plan.md, docs/pc-sources.md (V1) and docs/pc-reader.md 6.6; work in this folder; follow the token rules. If you need chrome tell me before so i can activate the extension. Please skip the audio tests where a voice reads words because i am going crazy every times hearing the same 10 words..' }
    v4       = @{ Dir = 'C:\japanese-app'; Branch = 'main'; Base = 'main'; Model = 'sonnet'; Effort = 'high';
                  Prompt = 'Track V, step V4 (the Jimaku and AniList client). Read docs/work-plan.md and docs/pc-sources.md; work in this folder; follow the token rules. If you need chrome tell me before so i can activate the extension. Please skip the audio tests where a voice reads words because i am going crazy every times hearing the same 10 words..' }
    v5       = @{ Dir = 'C:\japanese-app'; Branch = 'main'; Base = 'main'; Model = 'sonnet'; Effort = 'high';
                  Prompt = 'Track V, step V5 (the Crunchyroll adapter). Read docs/work-plan.md and docs/pc-sources.md; work in this folder; follow the token rules. If you need chrome tell me before so i can activate the extension. Please skip the audio tests where a voice reads words because i am going crazy every times hearing the same 10 words..' }
    # The PC reader's design review (U1): docs/pc-design-review.md. Work in place, one step after another.
    r0       = @{ Dir = 'C:\japanese-app'; Branch = 'main'; Base = 'main'; Model = 'sonnet'; Effort = 'high';
                  Prompt = 'Design review, step R0 (the look tool: the real extension in headless Chrome, steered over 127.0.0.1). Read docs/work-plan.md and docs/pc-design-review.md 2; work in this folder; follow the token rules. Please skip the audio tests where a voice reads words because i am going crazy every times hearing the same 10 words..' }
    r1       = @{ Dir = 'C:\japanese-app'; Branch = 'main'; Base = 'main'; Model = 'opus'; Effort = 'high';
                  Prompt = 'Design review, step R1 (capture the whole PC reader with my data and review its design). Read docs/work-plan.md and docs/pc-design-review.md 3; work in this folder; follow the token rules. Ask me for my screen size, the backup and the PC file first. If you need chrome tell me before so i can activate the extension.' }
    r2       = @{ Dir = 'C:\japanese-app'; Branch = 'main'; Base = 'main'; Model = 'fable'; Effort = 'high';
                  Prompt = 'Design review, step R2 (a discussion with me on the design approach and the general direction of the PC reader, ending in a design brief). Read docs/pc-design-review.md (4 is this step; the review''s findings are in it too) and docs/pc-reader.md 7; work in this folder; follow the token rules. Start the look tool, then talk it through with me one subject at a time.' }
    r3       = @{ Dir = 'C:\japanese-app'; Branch = 'main'; Base = 'main'; Model = 'opus'; Effort = 'high';
                  Prompt = 'Design review, step R3 (the brief''s direction shown on the real app, to choose from). Read docs/work-plan.md and docs/pc-design-review.md 5 and its design brief; work in this folder; follow the token rules.' }
    # Spoken lines: docs/breakdown.md section 7. Work in place, one step after another.
    q7       = @{ Dir = 'C:\japanese-app'; Branch = 'main'; Base = 'main'; Model = 'opus'; Effort = 'medium';
                  Prompt = 'Spoken lines, step Q7 (spoken forms in the deinflection rules). Read docs/work-plan.md and docs/breakdown.md 7 (7.2 to 7.4, 7.10); work in this folder; follow the token rules.' }
    q8       = @{ Dir = 'C:\japanese-app'; Branch = 'main'; Base = 'main'; Model = 'opus'; Effort = 'medium';
                  Prompt = 'Spoken lines, step Q8 (the sentence card''s rules for spoken lines). Read docs/work-plan.md and docs/breakdown.md 7 (7.2, 7.3, 7.5, 7.10); work in this folder; follow the token rules.' }
    q9       = @{ Dir = 'C:\japanese-app'; Branch = 'main'; Base = 'main'; Model = 'sonnet'; Effort = 'high';
                  Prompt = 'Spoken lines, step Q9 (the lines the breakdown could not read, in Onigi Reader). Read docs/work-plan.md and docs/breakdown.md 7 (7.3, 7.6, 7.10); work in this folder; follow the token rules. If you need chrome tell me before so i can activate the extension. Please skip the audio tests where a voice reads words because i am going crazy every times hearing the same 10 words..' }
    q10      = @{ Dir = 'C:\japanese-app'; Branch = 'main'; Base = 'main'; Model = 'opus'; Effort = 'medium';
                  Prompt = 'Spoken lines, step Q10 (the whole sentence across cues and lyric lines). Read docs/work-plan.md and docs/breakdown.md 7 (7.3, 7.7, 7.10); work in this folder; follow the token rules. If you need chrome tell me before so i can activate the extension. Please skip the audio tests where a voice reads words because i am going crazy every times hearing the same 10 words..' }
    q11      = @{ Dir = 'C:\japanese-app'; Branch = 'main'; Base = 'main'; Model = 'opus'; Effort = 'medium';
                  Prompt = 'Spoken lines, step Q11 (the word sense that fits the line''s English). Read docs/work-plan.md and docs/breakdown.md 7 (7.3, 7.8, 7.10); work in this folder; follow the token rules. If you need chrome tell me before so i can activate the extension. Please skip the audio tests where a voice reads words because i am going crazy every times hearing the same 10 words..' }
    q12      = @{ Dir = 'C:\japanese-app'; Branch = 'main'; Base = 'main'; Model = 'sonnet'; Effort = 'high';
                  Prompt = 'Spoken lines, step Q12 (grammar met in the videos, in Onigi Reader). Read docs/work-plan.md and docs/breakdown.md 7 (7.3, 7.9, 7.10); work in this folder; follow the token rules. If you need chrome tell me before so i can activate the extension. Please skip the audio tests where a voice reads words because i am going crazy every times hearing the same 10 words..' }
  }
}
