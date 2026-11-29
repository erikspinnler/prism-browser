<#
  Prism - Design-Vorschau auf localhost (ohne Browser-Build)
  ----------------------------------------------------------
  Startet einen kleinen Webserver fuer ui\ (ohne Cache) und oeffnet die Vorschau mit dem
  ganzen Prism-Fenster (Tabs, Adressleiste, Seitenleiste, Startseite, Editor daneben).

  Aufruf:
    .\scripts\preview.ps1          # http://localhost:8765/dev/preview.html
  Beenden: Ctrl+C
#>
Start-Process 'http://localhost:8765/dev/preview.html'
python -I (Join-Path $PSScriptRoot 'devserver.py') 8765
