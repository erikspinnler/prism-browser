<#
  Prism Phase B - Werkzeuge einrichten (einmalig)
  -----------------------------------------------
  1. MozillaBuild (Shell + Python + Hilfsprogramme von Mozilla) nach C:\mozilla-build
  2. Mozillas Bootstrap: laedt Clang, Rust, Windows SDK, Node nach %USERPROFILE%\.mozbuild
     (braucht den Quellcode, also vorher .\scripts\get-source.ps1 ausfuehren)

  Aufruf:
    .\scripts\setup-toolchain.ps1                # beides
    .\scripts\setup-toolchain.ps1 -SkipBootstrap # nur MozillaBuild
#>
[CmdletBinding()]
param([switch]$SkipBootstrap)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
. (Join-Path $PSScriptRoot 'engine-common.ps1')

function Step($text) { Write-Host "`n==> $text" -ForegroundColor Cyan }

# --- 1. MozillaBuild ---------------------------------------------------------

if (Test-Path (Join-Path $MozillaBuild 'start-shell.bat')) {
  Step "MozillaBuild ist schon installiert ($MozillaBuild)"
} else {
  $setup = Join-Path $env:TEMP 'MozillaBuildSetup-Latest.exe'
  Step 'Lade MozillaBuild von ftp.mozilla.org'
  Invoke-WebRequest 'https://ftp.mozilla.org/pub/mozilla/libraries/win32/MozillaBuildSetup-Latest.exe' -OutFile $setup -UseBasicParsing

  $sig = Get-AuthenticodeSignature $setup
  if ($sig.Status -ne 'Valid' -or $sig.SignerCertificate.Subject -notmatch 'O="?Mozilla Corporation') {
    Remove-Item $setup -Force
    throw "Signatur von MozillaBuild ungueltig ($($sig.Status)). Datei geloescht."
  }
  Write-Host "   Signatur OK: $($sig.SignerCertificate.Subject.Split(',')[0])"

  Step "Installiere nach $MozillaBuild (evtl. Windows-Admin-Abfrage bestaetigen)"
  $p = Start-Process $setup -ArgumentList '/S', "/D=$MozillaBuild" -Wait -PassThru -Verb RunAs
  if ($p.ExitCode -ne 0) { throw "MozillaBuild-Installer Fehler ($($p.ExitCode))" }
  Remove-Item $setup -Force
}

if ($SkipBootstrap) { return }

# --- 2. Bootstrap ------------------------------------------------------------

if (-not (Test-Path (Join-Path $SourceDir 'mach'))) {
  throw "Quellcode fehlt in $SourceDir. Zuerst .\scripts\get-source.ps1 ausfuehren."
}
Step 'Bootstrap: Clang, Rust, Windows SDK, Node (dauert, mehrere GB)'
Invoke-MozShell "cd '$(ConvertTo-MsysPath $SourceDir)' && ./mach --no-interactive bootstrap --application-choice browser"
Step 'Werkzeuge fertig'
