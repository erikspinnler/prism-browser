<#
  Prism Phase B - Paket + Installer aus der selbst gebauten Engine
  ----------------------------------------------------------------
  1. Nimmt das neueste obj-prism\dist\prism-*.zip (von build-engine.ps1)
  2. Entpackt es nach build\Prism
  3. Legt die Prism-Schicht darauf (policies, prism.cfg, ui, Icons, Fonts/Wallpaper)
  4. Baut dist\Prism-Setup-<Version>.exe mit Inno Setup

  Aufruf:
    .\scripts\package.ps1
    .\scripts\package.ps1 -NoInstaller
#>
[CmdletBinding()]
param([switch]$NoInstaller, [string]$AssetsFrom = '')

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'engine-common.ps1')
. (Join-Path $PSScriptRoot 'prism-layer.ps1')
function Step($text) { Write-Host "`n==> $text" -ForegroundColor Cyan }

$Out  = Join-Path $Root 'build\Prism'
$Tmp  = Join-Path $Root 'build\tmp'
$Dist = Join-Path $Root 'dist'

$zip = Get-ChildItem (Join-Path $ObjDir 'dist') -Filter 'prism-*.zip' -ErrorAction SilentlyContinue |
  Where-Object { $_.Name -notmatch 'xpt_artifacts' } | Sort-Object LastWriteTime | Select-Object -Last 1
if (-not $zip) { throw "Kein Engine-Paket gefunden. Zuerst .\scripts\build-engine.ps1 ausfuehren." }

Step "Entpacke $($zip.Name) nach $Out"
if (Test-Path $Tmp) { Remove-Item $Tmp -Recurse -Force }
Remove-PrismOutput $Out
Expand-Archive $zip.FullName -DestinationPath $Tmp
Move-Item (Join-Path $Tmp 'prism') $Out
Remove-Item $Tmp -Recurse -Force

$version = ((Select-String -Path (Join-Path $Out 'application.ini') -Pattern '^Version=').Line -split '=')[1]
Write-Host "   Prism-Engine (Firefox ESR $version)"

Step 'Deutsches Sprachpaket (auf Prism umgeschrieben)'
# Offizielles Mozilla-Sprachpaket zur gleichen ESR-Version, "Firefox" -> "Prism" (scripts\make-langpack.py).
# Liegt im Programmordner (browser\extensions) und darf deshalb unsigniert sein (mozconfig: unsigned-addon-scopes=app).
$cache = Join-Path $Root 'build\cache'
New-Item -ItemType Directory -Force $cache | Out-Null
$lpOrig = Join-Path $cache "langpack-de-${version}esr.xpi"
if (-not (Test-Path $lpOrig)) {
  $ProgressPreference = 'SilentlyContinue'
  Invoke-WebRequest "https://ftp.mozilla.org/pub/firefox/releases/${version}esr/win64/xpi/de.xpi" -OutFile $lpOrig -UseBasicParsing
}
$lpDir = Join-Path $Out 'browser\extensions'
New-Item -ItemType Directory -Force $lpDir | Out-Null
python -I (Join-Path $PSScriptRoot 'make-langpack.py') $lpOrig (Join-Path $lpDir 'langpack-de@firefox.mozilla.org.xpi')
if ($LASTEXITCODE -ne 0) { throw 'make-langpack.py fehlgeschlagen' }

# Firefox' Hilfsprogramm (helper.exe) meldet sich sonst bei Windows als zweiter Browser
# "Mozilla Developer Preview" an. Prism registriert sich ueber den eigenen Installer.
$helperDir = Join-Path $Out 'uninstall'
if (Test-Path $helperDir) { Remove-Item $helperDir -Recurse -Force; Write-Host '   uninstall\helper.exe entfernt' }
# Den Default Browser Agent braucht Prism nur als Baustein im Browser (Standardbrowser mit einem Klick),
# nicht als eigenes Programm, das im Hintergrund Statistik sammelt.
Remove-Item (Join-Path $Out 'default-browser-agent.exe') -Force -ErrorAction SilentlyContinue
# Firefox-Builds tragen ein festes Datum (2010). Windows merkt dann nicht, dass sich das Icon
# geaendert hat, und zeigt in der Taskleiste das alte. -> Datum auf jetzt setzen.
Get-ChildItem $Out -Filter '*.exe' | ForEach-Object { $_.LastWriteTime = Get-Date }

Step 'Visual-C++-Laufzeit beilegen'
# prism.exe und xul.dll brauchen msvcp140/vcruntime140. Offizielle Firefox-Pakete legen sie in den
# Programmordner. Ohne sie startet Prism nur auf PCs, auf denen die VC++-Laufzeit zufaellig installiert ist
# ("MSVCP140.dll wurde nicht gefunden"). Quelle: Redist-Ordner der Build-Toolchain (von Microsoft zur
# Weitergabe bestimmt). Die Universal CRT (api-ms-win-crt-*) gehoert zu Windows 10/11.
$crtDir = Get-ChildItem (Join-Path $env:USERPROFILE '.mozbuild\vs\VC\Redist\MSVC') -Directory -ErrorAction SilentlyContinue |
  Where-Object { $_.Name -match '^\d+(\.\d+)+$' } | Sort-Object { [version]$_.Name } -Descending |
  ForEach-Object { Get-ChildItem (Join-Path $_.FullName 'x64') -Directory -Filter 'Microsoft.VC*.CRT' -ErrorAction SilentlyContinue } |
  Select-Object -First 1
if (-not $crtDir) { throw 'VC++-Redist-Ordner nicht gefunden (~\.mozbuild\vs\VC\Redist\MSVC\<Version>\x64\Microsoft.VC*.CRT).' }
foreach ($dll in 'msvcp140.dll', 'msvcp140_1.dll', 'vcruntime140.dll', 'vcruntime140_1.dll') {
  Copy-Item (Join-Path $crtDir.FullName $dll) $Out -Force
}
Write-Host "   aus $($crtDir.FullName)"

Step 'Fuege Prism-Schicht hinzu'
Add-PrismLayer -Out $Out -Root $Root -AssetsFrom $AssetsFrom
[IO.File]::WriteAllText((Join-Path $Out 'prism\version.txt'), "Prism Phase B`nEngine: Firefox ESR $version ($(Get-PinnedEsrTag))`nBuild $(Get-Date -Format s)")

Step 'Cookie-Banner-Regeln (EasyList Cookie List)'
# Gleiche Regeln wie am Handy, frisch geladen, nicht im Repo. Ohne Netz baut Prism ohne sie weiter
# (PrismCookiesChild tut dann nichts, Firefox' eigener Cookie-Banner-Dienst bleibt).
$cookieDir = Join-Path $Out 'prism\ui\cookies'   # = chrome://prism/content/cookies/
if (Test-Path $cookieDir) { Remove-Item $cookieDir -Recurse -Force }
python -I (Join-Path $PSScriptRoot 'make-cookie-rules.py') --pc $cookieDir
if ($LASTEXITCODE -ne 0) { Write-Warning 'Cookie-Regeln nicht erzeugt, Prism baut ohne sie weiter' }

if ($NoInstaller) { Step "Fertig: $Out\prism.exe"; return }

$Iscc = Find-Iscc
if (-not $Iscc) { throw 'Inno Setup nicht gefunden. Installieren mit: winget install JRSoftware.InnoSetup' }

Step 'Baue Installer'
New-Item -ItemType Directory -Force $Dist | Out-Null
$prismVersion = (Get-Content (Join-Path $Root 'VERSION') -TotalCount 1).Trim()
Remove-Item (Join-Path $Dist 'Prism-Setup*.exe') -Force -ErrorAction SilentlyContinue
& $Iscc "/DFirefoxVersion=$version" "/DPrismVersion=$prismVersion" "/DSourceDir=$Out" "/DOutputDir=$Dist" '/DAppExe=prism.exe' '/DPhase=B' (Join-Path $PSScriptRoot 'installer.iss') |
  Where-Object { $_ -notmatch '^\s*(Compressing|Parsing|Reading)' } | Out-Host
if ($LASTEXITCODE -ne 0) { throw "Inno Setup Fehler ($LASTEXITCODE)" }
Step "Fertig: $Dist\Prism-Setup-$prismVersion.exe"
