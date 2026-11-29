<#
  Prism Phase B - Firefox-ESR-Quellcode holen
  -------------------------------------------
  Holt NUR die Version aus engine\ESR_VERSION (shallow, ohne Historie) nach C:\prism-src\firefox.
  Unsere Patches werden NICHT hier angewendet, sondern beim Bauen (build-engine.ps1).

  Aufruf:
    .\scripts\get-source.ps1
#>
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'engine-common.ps1')

$tag = Get-PinnedEsrTag
Write-Host "==> Firefox $tag nach $SourceDir" -ForegroundColor Cyan

if (-not (Test-Path (Join-Path $SourceDir '.git'))) {
  New-Item -ItemType Directory -Force $SourceDir | Out-Null
  git -C $SourceDir init -q
  git -C $SourceDir remote add origin $GitRemote
  # Windows: lange Pfade und keine automatische Zeilenende-Umwandlung (sonst brechen Patches)
  git -C $SourceDir config core.longpaths true
  git -C $SourceDir config core.autocrlf false
}

git -C $SourceDir fetch --depth 1 origin "refs/tags/${tag}:refs/tags/${tag}"
if ($LASTEXITCODE -ne 0) { throw "git fetch fehlgeschlagen" }

# Saubere Ausgangslage: alle frueheren Prism-Aenderungen verwerfen, Build-Ordner bleibt
git -C $SourceDir checkout -q --force $tag
git -C $SourceDir clean -fdq -e obj-prism -e mozconfig
Write-Host "==> Fertig: $(git -C $SourceDir describe --tags)" -ForegroundColor Green
