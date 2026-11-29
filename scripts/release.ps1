<#
  Prism - neues Release auf GitHub veroeffentlichen
  --------------------------------------------------
  Voraussetzung: GitHub CLI (gh) installiert und eingeloggt, Repo auf GitHub vorhanden.

  1. VERSION erhoehen (z. B. 0.4.0 -> 0.5.0)
  2. .\scripts\package.ps1            (baut dist\Prism-Setup.exe mit der neuen Versionsnummer)
  3. .\scripts\release.ps1 -Repo besitzer/prism-browser -Notes "Was ist neu"

  Prism findet das Update danach ueber Einstellungen -> Updates -> "Nach Updates suchen"
  (dort dasselbe Repo eintragen).
#>
[CmdletBinding()]
param(
  [Parameter(Mandatory)] [string]$Repo,
  [string]$Notes = '',
  [switch]$Draft
)
$ErrorActionPreference = 'Stop'
$Root = Split-Path $PSScriptRoot -Parent
$version = (Get-Content (Join-Path $Root 'VERSION') -TotalCount 1).Trim()
$setup = Join-Path $Root 'dist\Prism-Setup.exe'

if (-not (Get-Command gh -ErrorAction SilentlyContinue)) { throw 'GitHub CLI fehlt: winget install GitHub.cli' }
if (-not (Test-Path $setup)) { throw 'dist\Prism-Setup.exe fehlt. Zuerst .\scripts\package.ps1 ausfuehren.' }

$asset = Join-Path $Root "dist\Prism-Setup-$version.exe"
Copy-Item $setup $asset -Force

$ghArgs = @('release', 'create', "v$version", $asset, '--repo', $Repo, '--title', "Prism $version")
$ghArgs += if ($Notes) { @('--notes', $Notes) } else { @('--generate-notes') }
if ($Draft) { $ghArgs += '--draft' }

Write-Host "==> Veroeffentliche Prism $version auf $Repo" -ForegroundColor Cyan
& gh @ghArgs
if ($LASTEXITCODE -ne 0) { throw "gh release fehlgeschlagen ($LASTEXITCODE)" }
Write-Host '==> Fertig' -ForegroundColor Cyan
