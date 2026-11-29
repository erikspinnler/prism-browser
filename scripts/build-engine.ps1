<#
  Prism Phase B - prism.exe aus dem Firefox-ESR-Quellcode bauen
  -------------------------------------------------------------
  1. Quellcode auf die Version aus engine\ESR_VERSION zuruecksetzen (fruehere Patches weg)
  2. Branding (engine\branding\prism) + mozconfig hineinkopieren
  3. Patches aus engine\patches\*.patch der Reihe nach anwenden
  4. ./mach build  (erstes Mal 45-90 Min., danach nur noch geaenderte Teile)
  5. ./mach package -> obj-prism\dist\prism-*.zip

  Aufruf:
    .\scripts\build-engine.ps1            # bauen + packen
    .\scripts\build-engine.ps1 -Run       # danach direkt starten (./mach run)
    .\scripts\build-engine.ps1 -Rebrand   # Branding neu aus der Firefox-Vorlage erzeugen
    .\scripts\build-engine.ps1 -PatchOnly # nur Schritte 1-3 (pruefen, ob Patches passen)
#>
[CmdletBinding()]
param([switch]$Run, [switch]$Rebrand, [switch]$PatchOnly, [switch]$SkipPackage)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'engine-common.ps1')
function Step($text) { Write-Host "`n==> $text" -ForegroundColor Cyan }

$tag = Get-PinnedEsrTag
# Commits vergleichen (ein Commit kann mehrere Tags haben, z. B. _BUILD1 und _RELEASE)
$wanted = git -C $SourceDir rev-parse -q --verify "refs/tags/$tag^{commit}" 2>$null
$current = git -C $SourceDir rev-parse -q --verify 'HEAD' 2>$null
if (-not $wanted -or $current -ne $wanted) {
  Step "Quellcode passt nicht zu '$tag' -> hole ihn"
  & (Join-Path $PSScriptRoot 'get-source.ps1')
}

Step "Setze Quellcode auf $tag zurueck"
git -C $SourceDir checkout -q --force $tag
git -C $SourceDir clean -fdq -e obj-prism
if ($LASTEXITCODE -ne 0) { throw 'git clean fehlgeschlagen' }

# --- Branding ----------------------------------------------------------------
$branding = Join-Path $EngineDir 'branding\prism'
if ($Rebrand -or -not (Test-Path $branding)) {
  Step 'Erzeuge Prism-Branding aus browser\branding\unofficial'
  python -I (Join-Path $PSScriptRoot 'make-branding.py') (Join-Path $SourceDir 'browser\branding\unofficial') $branding
  if ($LASTEXITCODE -ne 0) { throw 'make-branding.py fehlgeschlagen' }
  # Bilder mit dem echten Logo (branding\prism-logo.png) statt der einfachen Vorlage ersetzen
  & (Join-Path $PSScriptRoot 'make-logo.ps1')
}
Copy-Item $branding (Join-Path $SourceDir 'browser\branding\prism') -Recurse -Force
Copy-Item (Join-Path $EngineDir 'mozconfig') (Join-Path $SourceDir 'mozconfig') -Force

# --- Patches -----------------------------------------------------------------
$patches = Get-ChildItem (Join-Path $EngineDir 'patches') -Filter '*.patch' -ErrorAction SilentlyContinue | Sort-Object Name
foreach ($patch in $patches) {
  Write-Host "   Patch $($patch.Name)"
  git -C $SourceDir apply --whitespace=nowarn $patch.FullName
  if ($LASTEXITCODE -ne 0) {
    throw "Patch $($patch.Name) passt nicht mehr auf $tag. Er muss angepasst werden (siehe Dokumentation/Phase-B-Bauen.md)."
  }
}
Step "$($patches.Count) Patches angewendet"
if ($PatchOnly) { return }

# --- Bauen -------------------------------------------------------------------
$src = ConvertTo-MsysPath $SourceDir
$sw = [Diagnostics.Stopwatch]::StartNew()
# Das Programm-Icon steckt in der Windows-Ressource prism.exe.res. Das Build-System merkt nicht,
# wenn sich nur die .ico-Dateien aendern -> Ressource loeschen, damit sie neu entsteht (dauert Sekunden).
$res = Join-Path $SourceDir 'obj-prism\browser\app\prism.exe.res'
if (Test-Path $res) { Remove-Item $res -Force; Write-Host '   Icon-Ressource wird neu erzeugt' }

Step './mach build (das dauert beim ersten Mal lange)'
Invoke-MozShell "cd '$src' && ./mach build"
Write-Host ("   Build-Zeit: {0:hh\:mm\:ss}" -f $sw.Elapsed)

if (-not $SkipPackage) {
  Step './mach package'
  Invoke-MozShell "cd '$src' && ./mach package"
  $zip = Get-ChildItem (Join-Path $ObjDir 'dist') -Filter 'prism-*.zip' | Sort-Object LastWriteTime | Select-Object -Last 1
  Step "Fertig: $($zip.FullName)"
}

if ($Run) { Invoke-MozShell "cd '$src' && ./mach run" }
