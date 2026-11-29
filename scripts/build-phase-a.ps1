<#
  Prism - Build Phase A
  ---------------------
  1. Laedt das offizielle Firefox-Setup von mozilla.org (oder nimmt das gespeicherte aus build\cache)
  2. Prueft die digitale Signatur (muss "Mozilla Corporation" und gueltig sein)
  3. Entpackt es mit 7-Zip nach build\Prism
  4. Kopiert Prism hinein: policies.json, Autoconfig, prism.cfg, UI, Icon
  5. Optional: Fonts + Wallpaper aus ..\tv-interface\assets
  6. Baut dist\Prism-Setup.exe, falls Inno Setup installiert ist

  Aufruf:
    .\scripts\build-phase-a.ps1               # normal (nutzt gespeichertes Setup, falls vorhanden)
    .\scripts\build-phase-a.ps1 -Refresh      # neuestes Firefox herunterladen
    .\scripts\build-phase-a.ps1 -NoInstaller  # nur build\Prism, ohne Setup.exe
#>
[CmdletBinding()]
param(
  [switch]$Refresh,
  [switch]$NoInstaller,
  [string]$Lang = 'de',
  [string]$AssetsFrom = ''
)

# PowerShell 5.1 kennt $PSScriptRoot in Parameter-Defaults noch nicht, deshalb erst hier
if (-not $AssetsFrom) { $AssetsFrom = Join-Path $PSScriptRoot '..\..\tv-interface\assets' }

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'   # Invoke-WebRequest ist mit Fortschrittsbalken extrem langsam

$Root    = Resolve-Path (Join-Path $PSScriptRoot '..')
$Build   = Join-Path $Root 'build'
$Cache   = Join-Path $Build 'cache'
$Tmp     = Join-Path $Build 'tmp'
$Out     = Join-Path $Build 'Prism'
$Dist    = Join-Path $Root 'dist'
$Setup   = Join-Path $Cache "firefox-setup-$Lang.exe"

function Step($text) { Write-Host "`n==> $text" -ForegroundColor Cyan }
. (Join-Path $PSScriptRoot 'prism-layer.ps1')

# --- Werkzeuge ---------------------------------------------------------------

$SevenZip = @(
  (Get-Command 7z.exe -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source),
  "$env:ProgramFiles\7-Zip\7z.exe",
  "${env:ProgramFiles(x86)}\7-Zip\7z.exe"
) | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
if (-not $SevenZip) { throw '7-Zip nicht gefunden. Installieren mit: winget install 7zip.7zip' }

# --- 1. Firefox-Setup --------------------------------------------------------

New-Item -ItemType Directory -Force $Cache | Out-Null
if ($Refresh -or -not (Test-Path $Setup)) {
  Step "Lade Firefox ($Lang, 64 Bit) von download.mozilla.org"
  $url = "https://download.mozilla.org/?product=firefox-latest-ssl&os=win64&lang=$Lang"
  Invoke-WebRequest -Uri $url -OutFile $Setup -UseBasicParsing
} else {
  Step "Nutze gespeichertes Setup: $Setup  (neu laden mit -Refresh)"
}

# --- 2. Signatur pruefen -----------------------------------------------------

Step 'Pruefe digitale Signatur'
$sig = Get-AuthenticodeSignature $Setup
if ($sig.Status -ne 'Valid' -or $sig.SignerCertificate.Subject -notmatch 'O="?Mozilla Corporation') {
  Remove-Item $Setup -Force
  throw "Signatur ungueltig ($($sig.Status), $($sig.SignerCertificate.Subject)). Datei geloescht."
}
Write-Host "   OK: $($sig.SignerCertificate.Subject.Split(',')[0])"

# --- 3. Entpacken ------------------------------------------------------------

Step "Entpacke nach $Out"
if (Test-Path $Tmp) { Remove-Item $Tmp -Recurse -Force }
Remove-PrismOutput $Out   # entfernt zuerst einen Dev-Link auf ui\ (sonst wird ui\ mitgeloescht)
& $SevenZip x $Setup "-o$Tmp" -y | Out-Null
if ($LASTEXITCODE -ne 0) { throw "7-Zip Fehler ($LASTEXITCODE)" }
Move-Item (Join-Path $Tmp 'core') $Out
Remove-Item $Tmp -Recurse -Force
# Die Versionsinfo der Setup.exe ist die des Installers, die echte steht in application.ini
$version = ((Select-String -Path (Join-Path $Out 'application.ini') -Pattern '^Version=').Line -split '=')[1]
Write-Host "   Firefox $version"

# --- 4. Prism hineinkopieren -------------------------------------------------

Step 'Fuege Prism hinzu'
Add-PrismLayer -Out $Out -Root $Root -AssetsFrom $AssetsFrom

[IO.File]::WriteAllText((Join-Path $Out 'prism\version.txt'), "Prism Phase A`nFirefox $version`nBuild $(Get-Date -Format s)")

# --- 6. Installer ------------------------------------------------------------

if ($NoInstaller) { Step "Fertig: $Out\firefox.exe"; return }

$Iscc = Find-Iscc

if (-not $Iscc) {
  Write-Host "`nInno Setup nicht gefunden, kein Installer gebaut." -ForegroundColor Yellow
  Write-Host "Installieren mit: winget install JRSoftware.InnoSetup"
  Step "Fertig: $Out\firefox.exe"
  return
}

Step 'Baue Installer'
New-Item -ItemType Directory -Force $Dist | Out-Null
& $Iscc "/DFirefoxVersion=$version" "/DSourceDir=$Out" "/DOutputDir=$Dist" (Join-Path $PSScriptRoot 'installer.iss') | Out-Host
if ($LASTEXITCODE -ne 0) { throw "Inno Setup Fehler ($LASTEXITCODE)" }
Step "Fertig: $Dist\Prism-Setup.exe"
