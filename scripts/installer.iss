; Prism - Installer (Inno Setup 6)
; Wird von build-phase-a.ps1 aufgerufen, mit /DSourceDir, /DOutputDir und /DFirefoxVersion.
; Installiert nur fuer den aktuellen Benutzer (keine Admin-Rechte noetig).

#ifndef SourceDir
  #define SourceDir "..\build\Prism"
#endif
#ifndef OutputDir
  #define OutputDir "..\dist"
#endif
#ifndef FirefoxVersion
  #define FirefoxVersion "0"
#endif
; Phase A: firefox.exe (offizielles Firefox), Phase B: prism.exe (eigener Build)
#ifndef AppExe
  #define AppExe "firefox.exe"
#endif
#ifndef Phase
  #define Phase "A"
#endif

[Setup]
AppId={{6B7E4C1A-2F0D-4E8B-9C35-5A1D3E7F9B20}
AppName=Prism
AppVersion={#Phase}-{#FirefoxVersion}
AppPublisher=Erik
AppComments=Prism Browser (Phase {#Phase})
DefaultDirName={localappdata}\Programs\Prism
DefaultGroupName=Prism
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
OutputDir={#OutputDir}
OutputBaseFilename=Prism-Setup
SetupIconFile={#SourceDir}\prism\prism.ico
UninstallDisplayIcon={app}\prism\prism.ico
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible

[Languages]
Name: "german"; MessagesFile: "compiler:Languages\German.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[Files]
Source: "{#SourceDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{autoprograms}\Prism"; Filename: "{app}\{#AppExe}"; IconFilename: "{app}\prism\prism.ico"; Comment: "Prism Browser"
Name: "{autodesktop}\Prism"; Filename: "{app}\{#AppExe}"; IconFilename: "{app}\prism\prism.ico"; Tasks: desktopicon

#if Phase == "B"
; Bei Windows als Browser anmelden (nur fuer diesen Benutzer). Danach erscheint Prism unter
; Einstellungen -> Apps -> Standard-Apps und kann dort als Standardbrowser gewaehlt werden.
[Registry]
Root: HKCU; Subkey: "Software\Clients\StartMenuInternet\Prism"; ValueType: string; ValueData: "Prism"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Clients\StartMenuInternet\Prism\DefaultIcon"; ValueType: string; ValueData: "{app}\{#AppExe},0"
Root: HKCU; Subkey: "Software\Clients\StartMenuInternet\Prism\shell\open\command"; ValueType: string; ValueData: """{app}\{#AppExe}"""
Root: HKCU; Subkey: "Software\Clients\StartMenuInternet\Prism\Capabilities"; ValueType: string; ValueName: "ApplicationName"; ValueData: "Prism"
Root: HKCU; Subkey: "Software\Clients\StartMenuInternet\Prism\Capabilities"; ValueType: string; ValueName: "ApplicationDescription"; ValueData: "Prism - privater Browser"
Root: HKCU; Subkey: "Software\Clients\StartMenuInternet\Prism\Capabilities"; ValueType: string; ValueName: "ApplicationIcon"; ValueData: "{app}\{#AppExe},0"
Root: HKCU; Subkey: "Software\Clients\StartMenuInternet\Prism\Capabilities\StartMenu"; ValueType: string; ValueName: "StartMenuInternet"; ValueData: "Prism"
Root: HKCU; Subkey: "Software\Clients\StartMenuInternet\Prism\Capabilities\URLAssociations"; ValueType: string; ValueName: "http"; ValueData: "PrismURL"
Root: HKCU; Subkey: "Software\Clients\StartMenuInternet\Prism\Capabilities\URLAssociations"; ValueType: string; ValueName: "https"; ValueData: "PrismURL"
Root: HKCU; Subkey: "Software\Clients\StartMenuInternet\Prism\Capabilities\FileAssociations"; ValueType: string; ValueName: ".htm"; ValueData: "PrismHTML"
Root: HKCU; Subkey: "Software\Clients\StartMenuInternet\Prism\Capabilities\FileAssociations"; ValueType: string; ValueName: ".html"; ValueData: "PrismHTML"
Root: HKCU; Subkey: "Software\Clients\StartMenuInternet\Prism\Capabilities\FileAssociations"; ValueType: string; ValueName: ".xhtml"; ValueData: "PrismHTML"
Root: HKCU; Subkey: "Software\Clients\StartMenuInternet\Prism\Capabilities\FileAssociations"; ValueType: string; ValueName: ".svg"; ValueData: "PrismHTML"
Root: HKCU; Subkey: "Software\Clients\StartMenuInternet\Prism\Capabilities\FileAssociations"; ValueType: string; ValueName: ".pdf"; ValueData: "PrismHTML"
Root: HKCU; Subkey: "Software\RegisteredApplications"; ValueType: string; ValueName: "Prism"; ValueData: "Software\Clients\StartMenuInternet\Prism\Capabilities"; Flags: uninsdeletevalue
Root: HKCU; Subkey: "Software\Classes\PrismURL"; ValueType: string; ValueData: "Prism URL"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Classes\PrismURL"; ValueType: string; ValueName: "URL Protocol"; ValueData: ""
Root: HKCU; Subkey: "Software\Classes\PrismURL"; ValueType: string; ValueName: "FriendlyTypeName"; ValueData: "Prism URL"
Root: HKCU; Subkey: "Software\Classes\PrismURL\DefaultIcon"; ValueType: string; ValueData: "{app}\{#AppExe},0"
Root: HKCU; Subkey: "Software\Classes\PrismURL\shell\open\command"; ValueType: string; ValueData: """{app}\{#AppExe}"" -osint -url ""%1"""
Root: HKCU; Subkey: "Software\Classes\PrismHTML"; ValueType: string; ValueData: "Prism HTML-Dokument"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Classes\PrismHTML"; ValueType: string; ValueName: "FriendlyTypeName"; ValueData: "Prism HTML-Dokument"
Root: HKCU; Subkey: "Software\Classes\PrismHTML\DefaultIcon"; ValueType: string; ValueData: "{app}\{#AppExe},1"
Root: HKCU; Subkey: "Software\Classes\PrismHTML\shell\open\command"; ValueType: string; ValueData: """{app}\{#AppExe}"" -osint -url ""%1"""
; Fuer "Oeffnen mit": Prism als moegliches Programm fuer diese Dateitypen eintragen
Root: HKCU; Subkey: "Software\Classes\.html\OpenWithProgids"; ValueType: string; ValueName: "PrismHTML"; ValueData: ""; Flags: uninsdeletevalue
Root: HKCU; Subkey: "Software\Classes\.htm\OpenWithProgids"; ValueType: string; ValueName: "PrismHTML"; ValueData: ""; Flags: uninsdeletevalue
Root: HKCU; Subkey: "Software\Classes\.pdf\OpenWithProgids"; ValueType: string; ValueName: "PrismHTML"; ValueData: ""; Flags: uninsdeletevalue
#endif

[Run]
Filename: "{app}\{#AppExe}"; Description: "{cm:LaunchProgram,Prism}"; Flags: nowait postinstall skipifsilent
#if Phase == "B"
; Windows-Icon-Cache auffrischen, damit Taskleiste und Startmenue sofort das neue Logo zeigen
Filename: "{sys}\ie4uinit.exe"; Parameters: "-show"; Flags: runhidden nowait skipifdoesntexist

[InstallDelete]
; Firefox-Hilfsprogramm aus alten Versionen (meldete sich als "Mozilla Developer Preview" an)
Type: filesandordirs; Name: "{app}\uninstall"

[Code]
{ Alte Eintraege "Firefox-<Hash>" entfernen, die Firefox' helper.exe fuer diese Prism-Installation
  angelegt hat. Sonst zeigt Windows Prism doppelt (einmal als "Mozilla Developer Preview"). }
procedure CleanFirefoxRegistrations();
var
  Names: TArrayOfString;
  I: Integer;
  Cmd, Key, App: String;
begin
  App := Lowercase(ExpandConstant('{app}'));
  if not RegGetSubkeyNames(HKCU, 'Software\Clients\StartMenuInternet', Names) then Exit;
  for I := 0 to GetArrayLength(Names) - 1 do
  begin
    if Pos('Firefox-', Names[I]) <> 1 then Continue;
    Key := 'Software\Clients\StartMenuInternet\' + Names[I];
    if not RegQueryStringValue(HKCU, Key + '\shell\open\command', '', Cmd) then Continue;
    if Pos(App, Lowercase(Cmd)) = 0 then Continue;
    RegDeleteKeyIncludingSubkeys(HKCU, Key);
    RegDeleteValue(HKCU, 'Software\RegisteredApplications', Names[I]);
    { Die Programm-IDs FirefoxURL-<Hash> usw. bleiben: Prism nutzt sie fuer "Standardbrowser mit einem Klick"
      und setzt sie bei jedem Start selbst auf den Prism-Ordner (ui/shared/defaultbrowser.js). }
  end;
end;

procedure CurStepChanged(CurStep: TSetupStep);
begin
  if CurStep = ssPostInstall then CleanFirefoxRegistrations();
end;
#endif
