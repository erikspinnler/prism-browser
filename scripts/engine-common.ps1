# Gemeinsame Einstellungen und Helfer fuer die Phase-B-Skripte (wird per "." eingebunden).

$Root         = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$EngineDir    = Join-Path $Root 'engine'
$MozillaBuild = 'C:\mozilla-build'
# Bewusst kurzer Pfad OHNE Leerzeichen: der Firefox-Build bricht sonst ab
$SourceDir    = 'C:\prism-src\firefox'
$ObjDir       = Join-Path $SourceDir 'obj-prism'
$GitRemote    = 'https://github.com/mozilla-firefox/firefox'

function Get-PinnedEsrTag { (Get-Content (Join-Path $EngineDir 'ESR_VERSION') -Raw).Trim() }

# C:\prism-src\firefox -> /c/prism-src/firefox
function ConvertTo-MsysPath([string]$path) {
  $full = [IO.Path]::GetFullPath($path)
  '/' + $full.Substring(0, 1).ToLower() + $full.Substring(2).Replace('\', '/')
}

# Fuehrt einen Befehl in der MozillaBuild-Shell aus (wie start-shell.bat, aber nicht interaktiv)
function Invoke-MozShell([string]$command) {
  $bash = Join-Path $MozillaBuild 'msys2\usr\bin\bash.exe'
  if (-not (Test-Path $bash)) { throw "MozillaBuild fehlt. Zuerst .\scripts\setup-toolchain.ps1 -SkipBootstrap ausfuehren." }
  $env:MOZILLABUILD = "$MozillaBuild\"
  $env:MSYSTEM = 'MINGW64'
  $env:CHERE_INVOKING = '1'
  & $bash --login -c $command
  if ($LASTEXITCODE -ne 0) { throw "Befehl in der MozillaBuild-Shell fehlgeschlagen ($LASTEXITCODE): $command" }
}
