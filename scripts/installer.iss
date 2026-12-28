; Prism - Installer (Inno Setup 6)
; Wird von build-phase-a.ps1 aufgerufen, mit /DSourceDir, /DOutputDir und /DFirefoxVersion.
; Ab 0.9.0 (Phase C): Installation fuer alle Benutzer nach C:\Programme\Prism (Admin-Rechte, UAC),
; wie Firefox oder Chrome. Unsignierte Programme in AppData wirken auf Virenscanner verdaechtig.
; Alte Installationen aus %LOCALAPPDATA%\Programs\Prism werden beim Installieren entfernt (MigrateOldInstall).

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
; Prism-Version aus der Datei VERSION (package.ps1 uebergibt sie)
#ifndef PrismVersion
  #define PrismVersion "0"
#endif

[Setup]
AppId={{6B7E4C1A-2F0D-4E8B-9C35-5A1D3E7F9B20}
AppName=Prism
AppVersion={#PrismVersion}
AppVerName=Prism {#PrismVersion}
VersionInfoVersion={#PrismVersion}
VersionInfoProductName=Prism
VersionInfoDescription=Prism Setup
AppPublisher=Prism
AppComments=Prism Browser {#PrismVersion}
DefaultDirName={autopf}\Prism
DefaultGroupName=Prism
DisableProgramGroupPage=yes
PrivilegesRequired=admin
UsePreviousAppDir=no
; MigrateOldInstall raeumt absichtlich die alte Installation im Benutzerprofil ab
UsedUserAreasWarning=no
CloseApplications=yes
OutputDir={#OutputDir}
OutputBaseFilename=Prism-Setup-{#PrismVersion}
SetupIconFile={#SourceDir}\prism\prism.ico
UninstallDisplayIcon={app}\prism\prism.ico
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"
Name: "german"; MessagesFile: "compiler:Languages\German.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[Files]
Source: "{#SourceDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
; Icon direkt aus prism.exe (keine separate .ico-Datei neben der Verknuepfung)
Name: "{autoprograms}\Prism"; Filename: "{app}\{#AppExe}"; WorkingDir: "{app}"; Comment: "Prism Browser"
Name: "{autodesktop}\Prism"; Filename: "{app}\{#AppExe}"; WorkingDir: "{app}"; Tasks: desktopicon

#if Phase == "B"
; Die Anmeldung bei Windows als Browser macht Prism beim Start selbst (ui/shared/defaultbrowser.js),
; unter dem Namen, den Firefox' Code fuer "Als Standard festlegen" erwartet. Alte Eintraege
; aus Versionen bis 0.7.0 ("Prism", PrismURL, PrismHTML) werden hier entfernt.
[Registry]
; Merkt sich den Programmordner: nur die installierte Prism-Version meldet sich bei Windows an
Root: HKLM; Subkey: "Software\Prism"; ValueType: string; ValueName: "InstallDir"; ValueData: "{app}"; Flags: uninsdeletekey
; Sprache aus der Sprachauswahl des Installers ("english" / "german"): Prism startet in dieser Sprache (prism.cfg)
Root: HKLM; Subkey: "Software\Prism"; ValueType: string; ValueName: "Language"; ValueData: "{language}"

[InstallDelete]
; Bis 0.9.6 mitgelieferte Schrift und Bilder (ab 1.0.0 nur noch frei lizenzierte Schriften)
Type: filesandordirs; Name: "{app}\prism\ui\assets\fonts"
Type: filesandordirs; Name: "{app}\prism\ui\assets\backgrounds"
; Firefox-Hilfsprogramm aus alten Versionen (meldete sich als "Mozilla Developer Preview" an)
Type: filesandordirs; Name: "{app}\uninstall"
; Verknuepfung "Privater Modus", die Firefox frueher selbst ins Startmenue geschrieben hat
Type: files; Name: "{userprograms}\Prism Privater Modus.lnk"
#endif

[Run]
Filename: "{app}\{#AppExe}"; Description: "{cm:LaunchProgram,Prism}"; Flags: nowait postinstall skipifsilent
#if Phase == "B"
; Windows-Icon-Cache auffrischen, damit Taskleiste und Startmenue sofort das neue Logo zeigen
Filename: "{sys}\ie4uinit.exe"; Parameters: "-show"; Flags: runhidden nowait skipifdoesntexist

[Code]
{ Windows-Anmeldungen dieser Prism-Installation entfernen.
  OnlyLegacy = True: nur alte Eintraege ("Prism", PrismURL/PrismHTML) - beim Installieren.
  OnlyLegacy = False: alles, auch Firefox-<Hash> und FirefoxURL-<Hash> usw. - beim Deinstallieren. }
procedure CleanRegistrations(OnlyLegacy: Boolean);
var
  Names: TArrayOfString;
  I: Integer;
  Cmd, Key, Hash, App: String;
begin
  App := Lowercase(ExpandConstant('{app}'));
  RegDeleteKeyIncludingSubkeys(HKCU, 'Software\Clients\StartMenuInternet\Prism');
  RegDeleteValue(HKCU, 'Software\RegisteredApplications', 'Prism');
  RegDeleteKeyIncludingSubkeys(HKCU, 'Software\Classes\PrismURL');
  RegDeleteKeyIncludingSubkeys(HKCU, 'Software\Classes\PrismHTML');
  RegDeleteValue(HKCU, 'Software\Classes\.html\OpenWithProgids', 'PrismHTML');
  RegDeleteValue(HKCU, 'Software\Classes\.htm\OpenWithProgids', 'PrismHTML');
  RegDeleteValue(HKCU, 'Software\Classes\.pdf\OpenWithProgids', 'PrismHTML');
  if OnlyLegacy then Exit;
  if not RegGetSubkeyNames(HKCU, 'Software\Clients\StartMenuInternet', Names) then Exit;
  for I := 0 to GetArrayLength(Names) - 1 do
  begin
    if Pos('Firefox-', Names[I]) <> 1 then Continue;
    Key := 'Software\Clients\StartMenuInternet\' + Names[I];
    if not RegQueryStringValue(HKCU, Key + '\shell\open\command', '', Cmd) then Continue;
    if Pos(App, Lowercase(Cmd)) = 0 then Continue;
    Hash := Copy(Names[I], 9, 64);
    RegDeleteKeyIncludingSubkeys(HKCU, Key);
    RegDeleteValue(HKCU, 'Software\RegisteredApplications', Names[I]);
    RegDeleteKeyIncludingSubkeys(HKCU, 'Software\Classes\FirefoxURL-' + Hash);
    RegDeleteKeyIncludingSubkeys(HKCU, 'Software\Classes\FirefoxHTML-' + Hash);
    RegDeleteKeyIncludingSubkeys(HKCU, 'Software\Classes\FirefoxPDF-' + Hash);
    RegDeleteValue(HKCU, 'Software\Classes\.html\OpenWithProgids', 'FirefoxHTML-' + Hash);
    RegDeleteValue(HKCU, 'Software\Classes\.htm\OpenWithProgids', 'FirefoxHTML-' + Hash);
    RegDeleteValue(HKCU, 'Software\Classes\.pdf\OpenWithProgids', 'FirefoxPDF-' + Hash);
  end;
end;

{ Programmordner vor dem Installieren leeren (ausser dem Deinstaller). Sonst bleiben Dateien alter
  Versionen liegen, z. B. firefox.exe, updater.exe oder maintenanceservice.exe aus Phase A.
  Das Profil (Einstellungen, Lesezeichen) liegt in %APPDATA% und ist nicht betroffen. }
procedure CleanAppDir();
var
  FindRec: TFindRec;
  Dir, Name: String;
begin
  Dir := ExpandConstant('{app}');
  if not DirExists(Dir) then Exit;
  if FindFirst(Dir + '\*', FindRec) then
  begin
    try
      repeat
        Name := FindRec.Name;
        if (Name = '.') or (Name = '..') then Continue;
        if Pos('unins', Lowercase(Name)) = 1 then Continue;
        if FindRec.Attributes and FILE_ATTRIBUTE_DIRECTORY <> 0 then
          DelTree(Dir + '\' + Name, True, True, True)
        else
          DeleteFile(Dir + '\' + Name);
      until not FindNext(FindRec);
    finally
      FindClose(FindRec);
    end;
  end;
end;

{ Ab 0.8.0 liegt alles unter "Prism" statt "Mozilla": das Profil (Einstellungen, Lesezeichen,
  Erweiterungen, Logins) wird einmalig von %APPDATA%\Mozilla\Prism nach %APPDATA%\Prism verschoben.
  Der alte Cache in %LOCALAPPDATA%\Mozilla\Prism wird geloescht (er entsteht neu), ebenso die alten
  Registry-Eintraege unter HKCU\Software\Mozilla\Prism. Leere "Mozilla"-Ordner werden entfernt. }
procedure MigrateProfile();
var
  OldRoaming, NewRoaming, OldLocal: String;
begin
  OldRoaming := ExpandConstant('{userappdata}\Mozilla\Prism');
  NewRoaming := ExpandConstant('{userappdata}\Prism');
  OldLocal := ExpandConstant('{localappdata}\Mozilla\Prism');
  { Liegen beide Ordner vor, hat Prism 0.8.0 vor der Verschiebung schon einmal gestartet und ein
    neues, fast leeres Profil angelegt. Das alte ist das echte Profil des Benutzers: Der neue Ordner
    wird als Sicherung umbenannt (nicht geloescht), danach wird das alte Profil uebernommen. }
  if DirExists(OldRoaming) and DirExists(NewRoaming) then
  begin
    if not RenameFile(NewRoaming, NewRoaming + '-vor-Umzug-' + GetDateTimeString('yyyymmdd-hhnnss', '-', '-')) then
    begin
      RemoveDir(NewRoaming + '\Profiles');
      RemoveDir(NewRoaming);
    end;
  end;
  if DirExists(OldRoaming) and not DirExists(NewRoaming) then
  begin
    if not RenameFile(OldRoaming, NewRoaming) then
      MsgBox('The Prism profile could not be moved to ' + NewRoaming + '.' + #13#10 +
             'It is still in ' + OldRoaming + '.', mbError, MB_OK);
  end;
  if DirExists(OldLocal) then DelTree(OldLocal, True, True, True);
  RegDeleteKeyIncludingSubkeys(HKCU, 'Software\Mozilla\Prism');
  RemoveDir(ExpandConstant('{userappdata}\Mozilla'));
  RemoveDir(ExpandConstant('{localappdata}\Mozilla'));
end;

{ Bis 0.8.x lag Prism nur fuer den aktuellen Benutzer in %LOCALAPPDATA%\Programs\Prism.
  Diese Installation wird entfernt: Programmordner, Verknuepfungen, Eintrag unter "Apps".
  Windows-Anmeldungen (Firefox-<Hash>) der alten Installation: der Eintrag in der Browser-Liste wird
  geloescht, die Programm-IDs (FirefoxURL-<Hash> usw.) zeigen danach auf das neue prism.exe. So bleibt
  Prism Standardbrowser, falls es das war (Windows merkt sich die Programm-ID, nicht den Pfad).
  Laeuft das Setup mit einem anderen Admin-Konto, trifft das nur dessen HKCU; das alte Konto
  raeumt Prism beim naechsten Start nicht auf, der alte Ordner bleibt dann liegen. }
procedure MigrateOldInstall();
var
  OldDir, OldDirL, NewExe, Cmd, Key, Hash: String;
  Names: TArrayOfString;
  I: Integer;
begin
  OldDir := ExpandConstant('{localappdata}\Programs\Prism');
  OldDirL := Lowercase(OldDir);
  NewExe := ExpandConstant('{app}\{#AppExe}');
  if CompareText(OldDir, ExpandConstant('{app}')) = 0 then Exit;
  if RegGetSubkeyNames(HKCU, 'Software\Clients\StartMenuInternet', Names) then
    for I := 0 to GetArrayLength(Names) - 1 do
    begin
      if Pos('Firefox-', Names[I]) <> 1 then Continue;
      Key := 'Software\Clients\StartMenuInternet\' + Names[I];
      if not RegQueryStringValue(HKCU, Key + '\shell\open\command', '', Cmd) then Continue;
      if Pos(OldDirL, Lowercase(Cmd)) = 0 then Continue;
      Hash := Copy(Names[I], 9, 64);
      RegDeleteKeyIncludingSubkeys(HKCU, Key);
      RegDeleteValue(HKCU, 'Software\RegisteredApplications', Names[I]);
      RegWriteStringValue(HKCU, 'Software\Classes\FirefoxURL-' + Hash + '\shell\open\command', '', '"' + NewExe + '" -osint -url "%1"');
      RegWriteStringValue(HKCU, 'Software\Classes\FirefoxURL-' + Hash + '\DefaultIcon', '', NewExe + ',1');
      RegWriteStringValue(HKCU, 'Software\Classes\FirefoxHTML-' + Hash + '\shell\open\command', '', '"' + NewExe + '" -osint -url "%1"');
      RegWriteStringValue(HKCU, 'Software\Classes\FirefoxHTML-' + Hash + '\DefaultIcon', '', NewExe + ',1');
      RegWriteStringValue(HKCU, 'Software\Classes\FirefoxPDF-' + Hash + '\shell\open\command', '', '"' + NewExe + '" -osint -url "%1"');
      RegWriteStringValue(HKCU, 'Software\Classes\FirefoxPDF-' + Hash + '\DefaultIcon', '', NewExe + ',1');
    end;
  if FileExists(OldDir + '\{#AppExe}') then DelTree(OldDir, True, True, True);
  RegDeleteKeyIncludingSubkeys(HKCU, 'Software\Microsoft\Windows\CurrentVersion\Uninstall\{6B7E4C1A-2F0D-4E8B-9C35-5A1D3E7F9B20}_is1');
  RegDeleteKeyIncludingSubkeys(HKCU, 'Software\Prism');
  DeleteFile(ExpandConstant('{userprograms}\Prism.lnk'));
  DeleteFile(ExpandConstant('{userdesktop}\Prism.lnk'));
end;

procedure CurStepChanged(CurStep: TSetupStep);
begin
  if CurStep = ssInstall then
  begin
    CleanAppDir();
    MigrateProfile();
    MigrateOldInstall();
  end;
  if CurStep = ssPostInstall then CleanRegistrations(True);
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
begin
  if CurUninstallStep = usUninstall then CleanRegistrations(False);
end;
#endif
