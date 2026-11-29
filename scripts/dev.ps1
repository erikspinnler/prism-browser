<#
  Prism - Entwicklungsmodus (ohne Installer)
  ------------------------------------------
  Startet build\Prism direkt mit einem eigenen Entwicklungsprofil (build\dev-profile).
  Der Ordner ui\ wird NICHT kopiert, sondern verlinkt (Junction): Aenderungen an
  Startseite/Einstellungen siehst du mit F5, Aenderungen an Leisten-CSS oder prism.cfg
  nach einem Neustart von Prism (Skript einfach nochmal ausfuehren).

  Aufruf:
    .\scripts\dev.ps1           # starten
    .\scripts\dev.ps1 -Fresh    # mit leerem Profil starten (wie frisch installiert)
#>
[CmdletBinding()]
param([switch]$Fresh)

$ErrorActionPreference = 'Stop'
$Root    = Resolve-Path (Join-Path $PSScriptRoot '..')
$Out     = Join-Path $Root 'build\Prism'
$Profile = Join-Path $Root 'build\dev-profile'

# Phase B (eigene prism.exe) hat Vorrang, sonst Phase A (firefox.exe)
$Exe = @('prism.exe', 'firefox.exe') | ForEach-Object { Join-Path $Out $_ } | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $Exe) {
  Write-Host 'build\Prism fehlt, baue einmalig (ohne Installer)...' -ForegroundColor Cyan
  & (Join-Path $PSScriptRoot 'build-phase-a.ps1') -NoInstaller
  $Exe = Join-Path $Out 'firefox.exe'
}

# Laufendes Dev-Prism beenden (nur Prozesse aus build\Prism, kein normales Firefox)
Get-Process firefox, prism -ErrorAction SilentlyContinue |
  Where-Object { $_.Path -and $_.Path.StartsWith($Out, [StringComparison]::OrdinalIgnoreCase) } |
  Stop-Process -Force
Start-Sleep -Milliseconds 500

# Konfiguration frisch kopieren
$cfg = Join-Path $Root 'config'
Copy-Item (Join-Path $cfg 'policies.json')               (Join-Path $Out 'distribution\policies.json') -Force
Copy-Item (Join-Path $cfg 'defaults\pref\autoconfig.js') (Join-Path $Out 'defaults\pref\autoconfig.js') -Force
Copy-Item (Join-Path $cfg 'prism.cfg')                   (Join-Path $Out 'prism.cfg') -Force
Copy-Item (Join-Path $cfg 'chrome.manifest')             (Join-Path $Out 'prism\chrome.manifest') -Force
if (Test-Path (Join-Path $Root 'branding\window-icons')) {
  $icons = Join-Path $Out 'browser\chrome\icons\default'
  New-Item -ItemType Directory -Force $icons | Out-Null
  Copy-Item (Join-Path $Root 'branding\window-icons\*') $icons -Force
}

# ui\ verlinken statt kopieren (Fonts/Wallpaper aus dem Build bleiben erhalten)
$uiLink = Join-Path $Out 'prism\ui'
$item = Get-Item $uiLink -ErrorAction SilentlyContinue
if ($item -and -not ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
  foreach ($sub in 'fonts', 'backgrounds') {
    $src = Join-Path $uiLink "assets\$sub"
    $dst = Join-Path $Root "ui\assets\$sub"
    if ((Test-Path $src) -and -not (Test-Path $dst)) { Copy-Item $src $dst -Recurse }
  }
  Remove-Item $uiLink -Recurse -Force
  $item = $null
}
if (-not $item) {
  New-Item -ItemType Junction -Path $uiLink -Target (Join-Path $Root 'ui') | Out-Null
  Write-Host "ui\ verlinkt: Aenderungen sind ohne Build sichtbar" -ForegroundColor Green
}

if ($Fresh -and (Test-Path $Profile)) { Remove-Item $Profile -Recurse -Force }
New-Item -ItemType Directory -Force $Profile | Out-Null

# -purgecaches: Firefox cached chrome://-Dateien, so werden Aenderungen sicher neu geladen
Start-Process $Exe -ArgumentList '-no-remote', '-purgecaches', '-profile', "`"$Profile`""
Write-Host "Prism (Dev) gestartet. Profil: $Profile"
