# Finish a step: rebase the session's branch on its base, run the checks, fast-forward the base. Stops at the
# first failure and merges nothing.
#   .\scripts\finish.ps1 s1             checks (with the reader build and e2e when the base is reader), then merge
#   .\scripts\finish.ps1 s1 -SkipE2E    leave out build + e2e (a docs-only step)
#   .\scripts\finish.ps1 s1 -Remove     afterwards remove the worktree and branch (the track is done)
#   .\scripts\finish.ps1 s1 -DryRun     print the steps only
# The session's work must be committed. Sessions on the base branch itself (garden) have nothing to merge.
param(
  [Parameter(Mandatory, Position = 0)][string]$Name,
  [switch]$SkipE2E,
  [switch]$Remove,
  [switch]$DryRun
)

$ErrorActionPreference = 'Stop'
$home_repo = Split-Path -Parent $PSScriptRoot
$parent = Split-Path -Parent $home_repo
$s = (Import-PowerShellDataFile (Join-Path $PSScriptRoot 'sessions.psd1')).Sessions[$Name.ToLower()]
if (-not $s) { throw "No session '$Name'. Run session.ps1 -List." }
if ($s.Branch -eq $s.Base) { Write-Host 'This session works on the base branch itself: nothing to merge.'; return }

$dir = Join-Path $parent $s.Dir
$mainRepo = if ($s.Base -eq 'main') { Join-Path $parent 'japanese-app-main' } else { $home_repo }
if (-not $DryRun -and -not (Test-Path $dir)) { throw "No folder $dir." }

function Run([string]$where, [string]$text, [scriptblock]$cmd) {
  Write-Host "-> [$where] $text"
  if ($DryRun) { return }
  Push-Location $where
  try { & $cmd; if ($LASTEXITCODE) { throw "FAILED: $text" } } finally { Pop-Location }
}

if (-not $DryRun) {
  if (git -C $dir status --porcelain) { throw "$dir has uncommitted changes: commit them in the session first." }
  if (git -C $mainRepo status --porcelain) { throw "$mainRepo has uncommitted changes: clean it first." }
  if ((git -C $mainRepo branch --show-current) -ne $s.Base) { throw "$mainRepo is not on $($s.Base)." }
}

Run $dir "git rebase $($s.Base)" { git rebase $s.Base }
Run $dir 'npm test' { npm test }
Run $dir 'npm run typecheck' { npm run typecheck }
Run $dir 'expo lint' { npx expo lint --max-warnings 0 }
if ($s.Base -eq 'reader') {
  Run $dir 'reader tests' { npm run reader:test }
  Run $dir 'reader typecheck' { npm run reader:typecheck }
  Run $dir 'reader lint' { npm run reader:lint }
  if (-not $SkipE2E) {
    Run (Join-Path $dir 'reader') 'reader build' { npm run build }
    Run (Join-Path $dir 'reader') 'reader e2e' { npm run e2e }
  }
}

Write-Host 'Checks passed. Song and shop steps also have by-hand checks (work-plan section 5): do them before merging if this is one.'
Run $mainRepo "git merge --ff-only $($s.Branch)" { git merge --ff-only $s.Branch }

# Shared code reaches the reader through main (CLAUDE.md item 19): bring main into reader right away.
if ($s.Base -eq 'main') {
  if (-not $DryRun -and (git -C $home_repo status --porcelain)) { throw "$home_repo has uncommitted changes: merge main into reader by hand later." }
  Run $home_repo 'git merge main (into reader)' { git merge --no-edit main }
}

if ($Remove) {
  Run $mainRepo "git worktree remove $dir" { git worktree remove $dir }
  Run $mainRepo "git branch -d $($s.Branch)" { git branch -d $s.Branch }
}
if ($DryRun) { Write-Host "Dry run: nothing merged." } else { Write-Host "Merged $($s.Branch) into $($s.Base)." }
