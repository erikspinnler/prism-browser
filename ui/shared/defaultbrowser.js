/*
  Prism – Standardbrowser
  -----------------------
  Ab 0.9.0 (Phase C) nur noch auf Klick und ohne Umweg um Windows' Schutz (UCPD): Prism meldet sich bei
  Windows als Browser an und öffnet seine Seite in den Windows-Einstellungen. Dort legt man Prism selbst
  als Standard fest. Programme, die die Standardbrowser-Wahl selbst schreiben, wirken auf Virenscanner
  wie Browser-Hijacker.
  Die Anmeldung nutzt die Namen, die Firefox' Code erwartet: Firefox-<Installations-Hash>,
  FirefoxURL-<Hash>, FirefoxHTML-…, FirefoxPDF-… (Windows zeigt nur den Anzeigenamen „Prism“).
  Beim Start wird sie nur aufgefrischt, wenn man Prism schon einmal angemeldet hat oder es Standard ist.

  Wird von prism.cfg (Psst-Leiste) und den Einstellungen geladen.
*/
(function (global) {
  'use strict';
  // Nur in Prism selbst (privilegiert). In der Entwickler-Vorschau gibt es keine Registry.
  if (typeof Components === 'undefined' || !Components.classes) return;
  if (!Components.interfaces.nsIWindowsRegKey) {
    // macOS (und Linux): keine Registry. Das System fragt selbst nach („Prism als Standardbrowser verwenden?“).
    const shell = () => Components.classes['@mozilla.org/browser/shell-service;1'].getService(Components.interfaces.nsIShellService);
    const isDefault = () => { try { return shell().isDefaultBrowser(false, false); } catch (e) { return false; } };
    const noop = () => {};
    global.Prism = global.Prism || {};
    global.Prism.defaultBrowser = {
      register: noop, registerIfInstalled: noop, cleanupStale: () => [], isInstalled: () => true, isDefault,
      openWindowsSettings: noop, progIds: () => ({}),
      async set() {
        if (isDefault()) return 'done';
        shell().setDefaultBrowser(false);
        return 'settings';
      },
    };
    return;
  }

  const Cc = Components.classes;
  const Ci = Components.interfaces;
  // eslint-disable-next-line no-undef
  const S = global.Services || (typeof Services !== 'undefined' ? Services : null);
  if (!S) return;
  const ASSOC = 'Software\\Microsoft\\Windows\\Shell\\Associations\\UrlAssociations\\https\\UserChoice';

  function regKey() {
    return Cc['@mozilla.org/windows-registry-key;1'].createInstance(Ci.nsIWindowsRegKey);
  }

  function installHash() {
    return Cc['@mozilla.org/xre/directory-provider;1'].getService(Ci.nsIXREDirProvider).getInstallHash();
  }

  function progIds() {
    const h = installHash();
    return { url: `FirefoxURL-${h}`, html: `FirefoxHTML-${h}`, pdf: `FirefoxPDF-${h}` };
  }

  /** Schreibt einen Registry-Pfad unter HKCU (legt fehlende Schlüssel an) */
  function writeKey(path, values) {
    const key = regKey();
    key.create(key.ROOT_KEY_CURRENT_USER, path, key.ACCESS_WRITE);
    for (const [name, value] of Object.entries(values)) key.writeStringValue(name, value);
    key.close();
  }

  /** Löscht einen Schlüssel unter HKCU samt Unterschlüsseln (falls vorhanden) */
  function deleteTree(parentPath, name) {
    const parent = regKey();
    try {
      parent.open(parent.ROOT_KEY_CURRENT_USER, parentPath, parent.ACCESS_ALL);
    } catch (e) {
      return;
    }
    try {
      if (parent.hasChild(name)) {
        const child = parent.openChild(name, parent.ACCESS_ALL);
        while (child.childCount) deleteTree(`${parentPath}\\${name}`, child.getChildName(0));
        child.close();
        parent.removeChild(name);
      }
    } finally {
      parent.close();
    }
  }

  /**
   * Prism bei Windows als Browser anmelden – unter dem internen Namen, den Firefox' Code erwartet
   * (Firefox-<Installations-Hash>). Nur so öffnet „Als Standard festlegen“ direkt Prisms Seite in den
   * Windows-Einstellungen. Angezeigt wird überall „Prism“.
   */
  function register() {
    const exe = S.dirsvc.get('XREExeF', Ci.nsIFile).path;
    const ids = progIds();
    const app = `Firefox-${installHash()}`;
    const open = `"${exe}" -osint -url "%1"`;
    const cls = 'Software\\Classes\\';
    writeKey(cls + ids.url, { '': 'Prism URL', FriendlyTypeName: 'Prism URL', 'URL Protocol': '' });
    writeKey(cls + ids.url + '\\DefaultIcon', { '': `${exe},1` });
    writeKey(cls + ids.url + '\\shell\\open\\command', { '': open });
    for (const [id, name] of [[ids.html, 'Prism HTML Document'], [ids.pdf, 'Prism PDF Document']]) {
      writeKey(cls + id, { '': name, FriendlyTypeName: name });
      writeKey(cls + id + '\\DefaultIcon', { '': `${exe},1` });
      writeKey(cls + id + '\\shell\\open\\command', { '': open });
    }
    const base = `Software\\Clients\\StartMenuInternet\\${app}`;
    writeKey(base, { '': 'Prism' });
    writeKey(base + '\\DefaultIcon', { '': `${exe},0` });
    writeKey(base + '\\shell\\open\\command', { '': `"${exe}"` });
    writeKey(base + '\\Capabilities', { ApplicationName: 'Prism', ApplicationDescription: 'Prism – private browser', ApplicationIcon: `${exe},0` });
    writeKey(base + '\\Capabilities\\StartMenu', { StartMenuInternet: app });
    writeKey(base + '\\Capabilities\\URLAssociations', { http: ids.url, https: ids.url });
    writeKey(base + '\\Capabilities\\FileAssociations', { '.htm': ids.html, '.html': ids.html, '.xhtml': ids.html, '.svg': ids.html, '.webp': ids.html, '.avif': ids.html, '.pdf': ids.pdf });
    writeKey('Software\\RegisteredApplications', { [app]: base + '\\Capabilities' });
    writeKey(cls + '.html\\OpenWithProgids', { [ids.html]: '' });
    writeKey(cls + '.htm\\OpenWithProgids', { [ids.html]: '' });
    writeKey(cls + '.pdf\\OpenWithProgids', { [ids.pdf]: '' });

    // Alte Anmeldung „Prism“ (Installer bis 0.7.0) entfernen, sonst steht Prism in Windows doppelt
    deleteTree('Software\\Clients\\StartMenuInternet', 'Prism');
    try {
      const reg = regKey();
      reg.open(reg.ROOT_KEY_CURRENT_USER, 'Software\\RegisteredApplications', reg.ACCESS_ALL);
      if (reg.hasValue('Prism')) reg.removeValue('Prism');
      reg.close();
    } catch (e) { /* nicht vorhanden */ }
    removeStale(app, exe);
    return ids;
  }

  /** Liest einen Text-Wert unter HKCU (oder '') */
  function readValue(path, name) {
    try {
      const key = regKey();
      key.open(key.ROOT_KEY_CURRENT_USER, path, key.ACCESS_READ);
      const v = key.readStringValue(name);
      key.close();
      return v;
    } catch (e) {
      return '';
    }
  }

  /** Programmpfad aus einem Befehl wie "C:\…\prism.exe" -osint -url "%1" */
  function exeOf(cmd) {
    const m = /^\s*"([^"]+)"|^\s*(\S+)/.exec(cmd || '');
    return m ? (m[1] || m[2]) : '';
  }

  function exists(path) {
    try {
      const f = Cc['@mozilla.org/file/local;1'].createInstance(Ci.nsIFile);
      f.initWithPath(path);
      return f.exists();
    } catch (e) {
      return false;
    }
  }

  /**
   * Alte Prism-Anmeldungen entfernen, deren prism.exe es nicht mehr gibt (z. B. die Installation in
   * AppData vor 0.9.0). Sonst steht Prism in den Windows-Einstellungen doppelt, und wer den alten Eintrag
   * wählt, kann Links aus anderen Programmen nicht mehr öffnen. Echte Firefox-Einträge bleiben unberührt:
   * entfernt wird nur, was „Prism“ heisst und auf ein fehlendes Programm zeigt.
   */
  function removeStale(currentApp, currentExe) {
    const root = 'Software\\Clients\\StartMenuInternet';
    const names = [];
    try {
      const key = regKey();
      key.open(key.ROOT_KEY_CURRENT_USER, root, key.ACCESS_READ);
      for (let i = 0; i < key.childCount; i++) names.push(key.getChildName(i));
      key.close();
    } catch (e) {
      return [];
    }
    const removed = [];
    for (const name of names) {
      if (name === currentApp || !/^Firefox-[0-9A-F]+$/i.test(name)) continue;
      const base = `${root}\\${name}`;
      if (readValue(base + '\\Capabilities', 'ApplicationName') !== 'Prism') continue;
      const exe = exeOf(readValue(base + '\\shell\\open\\command', ''));
      if (!exe || exists(exe) || exe.toLowerCase() === currentExe.toLowerCase()) continue;
      const hash = name.slice('Firefox-'.length);
      for (const kind of ['FirefoxURL', 'FirefoxHTML', 'FirefoxPDF']) {
        const id = `${kind}-${hash}`;
        const cmd = exeOf(readValue(`Software\\Classes\\${id}\\shell\\open\\command`, ''));
        if (cmd && cmd.toLowerCase() !== exe.toLowerCase()) continue; // gehört jemand anderem
        deleteTree('Software\\Classes', id);
        for (const ext of ['.html', '.htm', '.pdf']) {
          try {
            const k = regKey();
            k.open(k.ROOT_KEY_CURRENT_USER, `Software\\Classes\\${ext}\\OpenWithProgids`, k.ACCESS_ALL);
            if (k.hasValue(id)) k.removeValue(id);
            k.close();
          } catch (e) { /* nicht vorhanden */ }
        }
      }
      deleteTree(root, name);
      try {
        const reg = regKey();
        reg.open(reg.ROOT_KEY_CURRENT_USER, 'Software\\RegisteredApplications', reg.ACCESS_ALL);
        if (reg.hasValue(name)) reg.removeValue(name);
        reg.close();
      } catch (e) { /* nicht vorhanden */ }
      removed.push(name);
    }
    return removed;
  }

  /** Beim Start aufräumen, auch wenn Prism nicht neu angemeldet wird (nur installierte Version) */
  function cleanupStale() {
    if (!isInstalled()) return [];
    return removeStale(`Firefox-${installHash()}`, S.dirsvc.get('XREExeF', Ci.nsIFile).path);
  }

  const REGISTERED_PREF = 'prism.defaultBrowser.registered';

  /** Läuft die installierte Prism-Version? Der Installer trägt HKLM\Software\Prism\InstallDir ein
      (bis 0.8.x HKCU). Test-Builds sollen sich nicht bei Windows anmelden, sonst steht Prism dort mehrfach. */
  function isInstalled() {
    const exeDir = S.dirsvc.get('XREExeF', Ci.nsIFile).parent.path.toLowerCase();
    for (const root of ['ROOT_KEY_LOCAL_MACHINE', 'ROOT_KEY_CURRENT_USER']) {
      try {
        const key = regKey();
        key.open(key[root], 'Software\\Prism', key.ACCESS_READ);
        const dir = key.readStringValue('InstallDir');
        key.close();
        if (dir.replace(/\\+$/, '').toLowerCase() === exeDir) return true;
      } catch (e) { /* nicht vorhanden */ }
    }
    return false;
  }

  /** Beim Start: Anmeldung nur auffrischen, wenn man Prism schon angemeldet hat (oder es Standard ist),
      und nur in der installierten Version. Sonst schreibt Prism beim Start nichts in die Registry. */
  function registerIfInstalled() {
    if (!isInstalled()) return;
    try { cleanupStale(); } catch (e) { S.console.logStringMessage('[Prism] Cleaning old registrations failed: ' + e); }
    if (!S.prefs.getBoolPref(REGISTERED_PREF, false) && !isDefault()) return;
    register();
    S.prefs.setBoolPref(REGISTERED_PREF, true);
  }

  /** Liest eine ProgId unter HKCU (oder null) */
  function readProgId(path) {
    try {
      const key = regKey();
      key.open(key.ROOT_KEY_CURRENT_USER, path, key.ACCESS_READ);
      const id = key.readStringValue('ProgId');
      key.close();
      return id;
    } catch (e) {
      return null;
    }
  }

  /**
   * Ist Prism Standard für https? Zuerst Windows selbst fragen (wie Firefox). Zur Sicherheit auch die
   * Registry lesen: Neuere Windows-Versionen speichern die Wahl in „UserChoiceLatest\ProgId“
   * statt in „UserChoice“.
   */
  function isDefault() {
    try {
      const shell = Cc['@mozilla.org/browser/shell-service;1'].getService(Ci.nsIShellService);
      if (shell.isDefaultBrowser(false, false)) return true;
    } catch (e) { /* weiter mit der Registry */ }
    const mine = ['PrismURL', progIds().url];
    const exe = S.dirsvc.get('XREExeF', Ci.nsIFile).path.toLowerCase();
    return [ASSOC.replace(/UserChoice$/, 'UserChoiceLatest\\ProgId'), ASSOC].some((path) => {
      const id = readProgId(path);
      if (!id) return false;
      if (mine.includes(id)) return true;
      // Nach dem Umzug nach C:\Programme (0.9.0) zeigt die alte Programm-ID auf das neue prism.exe
      return /^FirefoxURL-/.test(id) && openCommand(id).includes(exe);
    });
  }

  /** Befehl, mit dem eine Programm-ID Links öffnet (klein geschrieben, oder '') */
  function openCommand(progId) {
    try {
      const key = regKey();
      key.open(key.ROOT_KEY_CURRENT_USER, `Software\\Classes\\${progId}\\shell\\open\\command`, key.ACCESS_READ);
      const cmd = key.readStringValue('');
      key.close();
      return cmd.toLowerCase();
    } catch (e) {
      return '';
    }
  }

  /** Genau wie Firefox: Prisms Seite in den Windows-Einstellungen öffnen („Als Standard festlegen“) */
  function openWindowsSettings() {
    Cc['@mozilla.org/browser/shell-service;1'].getService(Ci.nsIWindowsShellService).launchModernSettingsDialogDefaultApps();
  }

  /**
   * Prism als Standard setzen (nur auf Klick): bei Windows anmelden und Prisms Seite in den
   * Windows-Einstellungen öffnen. Gibt 'settings' zurück (oder 'done', falls Prism schon Standard ist).
   */
  async function set() {
    if (isDefault()) return 'done';
    try {
      register();
      S.prefs.setBoolPref(REGISTERED_PREF, true);
    } catch (e) {
      S.console.logStringMessage('[Prism] Registering with Windows failed: ' + e);
    }
    openWindowsSettings();
    return 'settings';
  }

  global.Prism = global.Prism || {};
  global.Prism.defaultBrowser = { register, registerIfInstalled, cleanupStale, isInstalled, isDefault, set, openWindowsSettings, progIds };
})(this);
