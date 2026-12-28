# Die "Prism-Schicht": alles, was Prism auf eine Firefox-/Prism-Engine legt.
# Wird von build-phase-a.ps1 (offizielles Firefox) und package.ps1 (eigene prism.exe) genutzt.

function Add-PrismLayer {
  param(
    [Parameter(Mandatory)] [string]$Out,      # Programmordner (enthaelt firefox.exe bzw. prism.exe)
    [Parameter(Mandatory)] [string]$Root      # Repo-Wurzel
  )

  $cfg = Join-Path $Root 'config'
  New-Item -ItemType Directory -Force (Join-Path $Out 'distribution'), (Join-Path $Out 'defaults\pref'), (Join-Path $Out 'prism') | Out-Null
  Copy-Item (Join-Path $cfg 'policies.json')               (Join-Path $Out 'distribution\policies.json') -Force
  Copy-Item (Join-Path $cfg 'defaults\pref\autoconfig.js') (Join-Path $Out 'defaults\pref\autoconfig.js') -Force
  Copy-Item (Join-Path $cfg 'prism.cfg')                   (Join-Path $Out 'prism.cfg') -Force
  Copy-Item (Join-Path $cfg 'chrome.manifest')             (Join-Path $Out 'prism\chrome.manifest') -Force
  Copy-Item (Join-Path $Root 'ui') (Join-Path $Out 'prism\ui') -Recurse -Force
  Copy-Item (Join-Path $Root 'branding\prism.ico') (Join-Path $Out 'prism\prism.ico') -Force

  # Versionsnummer fuer den Update-Check (chrome://prism/content/version.json)
  $prismVersion = (Get-Content (Join-Path $Root 'VERSION') -TotalCount 1).Trim()
  $ini = Join-Path $Out 'application.ini'
  $engine = if (Test-Path $ini) { ((Select-String -Path $ini -Pattern '^Version=').Line -split '=')[1] } else { '' }
  $versionJson = ConvertTo-Json @{ prism = $prismVersion; engine = $engine }
  [IO.File]::WriteAllText((Join-Path $Out 'prism\ui\version.json'), $versionJson)

  # Fenster-Icons: Firefox nimmt browser\chrome\icons\default\<Fenster-ID>.ico
  $icons = Join-Path $Out 'browser\chrome\icons\default'
  New-Item -ItemType Directory -Force $icons | Out-Null
  Copy-Item (Join-Path $Root 'branding\window-icons\*') $icons -Force

  # Nur frei lizenzierte Schriften (ui\fonts, SIL OFL) und eigene Farbverlaeufe ausliefern.
  # Lokale Reste unter ui\assets (SF Pro, Bilder aus tv-interface) kommen nie ins Paket.
  foreach ($d in 'fonts', 'backgrounds') {
    $p = Join-Path $Out "prism\ui\assets\$d"
    if (Test-Path $p) { Remove-Item $p -Recurse -Force }
  }
}

# Entfernt einen Dev-Link (Junction) auf ui\, BEVOR ein Ordner rekursiv geloescht wird.
# Sonst loescht Remove-Item -Recurse den Inhalt des echten ui\-Ordners mit!
function Remove-PrismOutput([string]$Out) {
  $uiLink = Join-Path $Out 'prism\ui'
  if ((Test-Path $uiLink) -and ((Get-Item $uiLink).Attributes -band [IO.FileAttributes]::ReparsePoint)) {
    cmd /c rmdir "$uiLink" | Out-Null
  }
  if (Test-Path $Out) { Remove-Item $Out -Recurse -Force }
}

# Sucht den Inno-Setup-Compiler
function Find-Iscc {
  @(
    (Get-Command iscc.exe -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source),
    "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe",
    "$env:ProgramFiles\Inno Setup 6\ISCC.exe",
    "$env:LOCALAPPDATA\Programs\Inno Setup 6\ISCC.exe"
  ) | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
}
