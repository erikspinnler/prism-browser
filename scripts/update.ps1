<#
  Prism Phase B - manuelles Update auf die neueste Firefox-ESR-Version
  ---------------------------------------------------------------------
  1. Sucht den neuesten ESR-Tag (gleiche Hauptversion, z. B. 153.x) auf GitHub
  2. Traegt ihn in engine\ESR_VERSION ein
  3. Holt den Quellcode, prueft die Patches, baut prism.exe und den Installer

  Aufruf:
    .\scripts\update.ps1            # Update + Build + Installer
    .\scripts\update.ps1 -DryRun    # nur zeigen, ob es eine neue Version gibt und ob die Patches passen
    .\scripts\update.ps1 -NextMajor # auch auf eine neue ESR-Hauptversion wechseln (1x pro Jahr, mehr Arbeit)
#>
[CmdletBinding()]
param([switch]$DryRun, [switch]$NextMajor)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'engine-common.ps1')
function Step($text) { Write-Host "`n==> $text" -ForegroundColor Cyan }

$pinned = Get-PinnedEsrTag
$major = [int]([regex]::Match($pinned, 'FIREFOX_(\d+)_').Groups[1].Value)

Step 'Suche neueste ESR-Version'
$tags = git ls-remote --tags $GitRemote 'refs/tags/FIREFOX_*esr_RELEASE' |
  ForEach-Object { ($_ -split 'refs/tags/')[1] } |
  Where-Object { $_ -match '^FIREFOX_(\d+)_(\d+)_(\d+)esr_RELEASE$' }
$sorted = $tags | Sort-Object { $p = [regex]::Matches($_, '\d+') | ForEach-Object { [int]$_.Value }; '{0:D4}{1:D4}{2:D4}' -f $p[0], $p[1], $p[2] }
$candidates = if ($NextMajor) { $sorted } else { $sorted | Where-Object { $_ -match "^FIREFOX_${major}_" } }
$latest = $candidates | Select-Object -Last 1
$newestMajor = $sorted | Select-Object -Last 1

Write-Host "   Aktuell:  $pinned"
Write-Host "   Neueste:  $latest"
if (-not $NextMajor -and $newestMajor -ne $latest) {
  Write-Host "   Hinweis:  Es gibt eine neue ESR-Hauptversion ($newestMajor). Wechsel mit -NextMajor." -ForegroundColor Yellow
}

if ($latest -eq $pinned) { Step 'Prism ist aktuell'; if ($DryRun) { return } }

if ($DryRun) {
  Step "Pruefe Patches gegen $latest (aendert nichts an engine\ESR_VERSION)"
  $backup = $pinned
  Set-Content (Join-Path $EngineDir 'ESR_VERSION') $latest -NoNewline
  try { & (Join-Path $PSScriptRoot 'build-engine.ps1') -PatchOnly }
  finally { Set-Content (Join-Path $EngineDir 'ESR_VERSION') $backup -NoNewline }
  Step 'Alle Patches passen'
  return
}

if ($latest -ne $pinned) {
  Set-Content (Join-Path $EngineDir 'ESR_VERSION') $latest -NoNewline
  Write-Host "   engine\ESR_VERSION -> $latest"
}
& (Join-Path $PSScriptRoot 'build-engine.ps1')
& (Join-Path $PSScriptRoot 'package.ps1')
Step 'Update fertig. dist\Prism-Setup.exe ueber die alte Version installieren.'
