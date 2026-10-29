# Start a Claude session for one step of docs/work-plan.md in its own terminal tab.
#   .\scripts\session.ps1 s1            create the worktree if needed, then open a tab running claude
#   .\scripts\session.ps1 -List         show the sessions
#   .\scripts\session.ps1 s1 -DryRun    print what would happen, change nothing
# Model and effort come from scripts\sessions.psd1 and are passed per session (claude --model --effort), so
# parallel sessions do not have to share one effort level.
param(
  [Parameter(Position = 0)][string]$Name,
  [switch]$List,
  [switch]$DryRun,
  [switch]$SkipInstall
)

$ErrorActionPreference = 'Stop'
$home_repo = Split-Path -Parent $PSScriptRoot
$parent = Split-Path -Parent $home_repo
$sessions = (Import-PowerShellDataFile (Join-Path $PSScriptRoot 'sessions.psd1')).Sessions

if ($List -or -not $Name) {
  $sessions.GetEnumerator() | Sort-Object Name | ForEach-Object {
    '{0,-9} {1,-18} base {2,-7} {3} / {4}' -f $_.Key, $_.Value.Dir, $_.Value.Base, $_.Value.Model, $_.Value.Effort
  }
  return
}

$s = $sessions[$Name.ToLower()]
if (-not $s) { throw "No session '$Name'. Run with -List to see them." }

$dir = if ([IO.Path]::IsPathRooted($s.Dir)) { $s.Dir } else { Join-Path $parent $s.Dir }
$mainRepo = if ($s.Base -eq 'main') { Join-Path $parent 'japanese-app-main' } else { $home_repo }

function Step([string]$text, [scriptblock]$run) {
  Write-Host "-> $text"
  if (-not $DryRun) { & $run }
}

if (-not (Test-Path $dir)) {
  Step "git worktree add $dir -b $($s.Branch) $($s.Base)" {
    git -C $mainRepo worktree add $dir -b $s.Branch $s.Base
    if ($LASTEXITCODE) { throw 'git worktree add failed' }
  }
  if (-not $SkipInstall) {
    Step 'npm install (root)' { Push-Location $dir; npm install; $c = $LASTEXITCODE; Pop-Location; if ($c) { throw 'npm install failed' } }
    if ($s.Base -eq 'reader') {
      Step 'npm install (reader)' { Push-Location $dir; npm --prefix reader install; $c = $LASTEXITCODE; Pop-Location; if ($c) { throw 'reader npm install failed' } }
    }
  }
  foreach ($file in 'dict.db', 'dict-version.json') {
    $from = Join-Path $home_repo "assets\$file"
    $to = Join-Path $dir "assets\$file"
    if ((Test-Path $from) -and -not (Test-Path $to)) { Step "copy assets\$file" { Copy-Item $from $to } }
  }
} else {
  Write-Host "Folder $dir exists; reusing it."
}

# The tab: Windows Terminal if it is installed, else a plain PowerShell window. The command travels encoded so
# quotes in the opening message cannot break it.
$line = "claude --model $($s.Model) --effort $($s.Effort) '" + $s.Prompt.Replace("'", "''") + "'"
$encoded = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($line))
Write-Host "-> open a tab in ${dir}: claude --model $($s.Model) --effort $($s.Effort)"
if ($DryRun) { return }
if (Get-Command wt.exe -ErrorAction SilentlyContinue) {
  wt.exe -w 0 new-tab -d $dir --title $Name.ToLower() powershell.exe -NoExit -EncodedCommand $encoded
} else {
  Start-Process powershell.exe -WorkingDirectory $dir -ArgumentList '-NoExit', '-EncodedCommand', $encoded
}
