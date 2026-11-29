/*
  Prism – Standardbrowser mit einem Klick
  ---------------------------------------
  Windows 11 schützt die Standardbrowser-Wahl (Treiber „UCPD“). Firefox' eingebauter Weg funktioniert
  trotzdem: Er schreibt den Eintrag „UserChoice“ samt Prüf-Hash selbst (Default Browser Agent,
  browser.shell.setDefaultBrowserUserChoice). Dafür müssen die Programm-IDs existieren, die Firefox'
  Code erwartet: FirefoxURL-<Installations-Hash>, FirefoxHTML-…, FirefoxPDF-… (Windows zeigt nur den
  Anzeigenamen „Prism“). Klappt es nicht (neuere Windows-Versionen blockieren auch das), öffnet Prism wie
  Firefox die eigene Seite in den Windows-Einstellungen: dort reicht ein Klick auf „Als Standard festlegen“.

  Wird von prism.cfg (Psst-Leiste) und den Einstellungen geladen.
*/
(function (global) {
  'use strict';
  // Nur in Prism selbst (privilegiert). In der Entwickler-Vorschau gibt es keine Registry.
  if (typeof Components === 'undefined' || !Components.classes || !Components.interfaces.nsIWindowsRegKey) return;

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
    for (const [id, name] of [[ids.html, 'Prism HTML-Dokument'], [ids.pdf, 'Prism PDF-Dokument']]) {
      writeKey(cls + id, { '': name, FriendlyTypeName: name });
      writeKey(cls + id + '\\DefaultIcon', { '': `${exe},1` });
      writeKey(cls + id + '\\shell\\open\\command', { '': open });
    }
    const base = `Software\\Clients\\StartMenuInternet\\${app}`;
    writeKey(base, { '': 'Prism' });
    writeKey(base + '\\DefaultIcon', { '': `${exe},0` });
    writeKey(base + '\\shell\\open\\command', { '': `"${exe}"` });
    writeKey(base + '\\Capabilities', { ApplicationName: 'Prism', ApplicationDescription: 'Prism – privater Browser', ApplicationIcon: `${exe},0` });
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
    return ids;
  }

  /** Läuft die installierte Prism-Version? (Der Installer trägt HKCU\Software\Prism\InstallDir ein.)
      Test-Builds sollen sich nicht bei Windows anmelden, sonst steht Prism dort mehrfach. */
  function isInstalled() {
    try {
      const key = regKey();
      key.open(key.ROOT_KEY_CURRENT_USER, 'Software\\Prism', key.ACCESS_READ);
      const dir = key.readStringValue('InstallDir');
      key.close();
      const exeDir = S.dirsvc.get('XREExeF', Ci.nsIFile).parent.path;
      return dir.replace(/\\+$/, '').toLowerCase() === exeDir.toLowerCase();
    } catch (e) {
      return false;
    }
  }

  /** Beim Start: Anmeldung auffrischen, aber nur in der installierten Version */
  function registerIfInstalled() {
    if (isInstalled()) register();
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
    return [ASSOC.replace(/UserChoice$/, 'UserChoiceLatest\\ProgId'), ASSOC]
      .some((path) => mine.includes(readProgId(path)));
  }

  /** Genau wie Firefox: Prisms Seite in den Windows-Einstellungen öffnen („Als Standard festlegen“) */
  function openWindowsSettings() {
    Cc['@mozilla.org/browser/shell-service;1'].getService(Ci.nsIWindowsShellService).launchModernSettingsDialogDefaultApps();
  }

  /**
   * Prism als Standard setzen. Gibt 'done' (ein Klick, fertig) oder 'settings'
   * (Windows-Einstellungen geöffnet) zurück.
   */
  async function set() {
    try {
      register();
      const { ShellService } = ChromeUtils.importESModule('moz-src:///browser/components/shell/ShellService.sys.mjs');
      await ShellService.setAsDefaultUserChoice();
      if (isDefault()) return 'done';
    } catch (e) {
      S.console.logStringMessage('[Prism] Standardbrowser mit einem Klick ging nicht: ' + e);
    }
    openWindowsSettings();
    return 'settings';
  }

  global.Prism = global.Prism || {};
  global.Prism.defaultBrowser = { register, registerIfInstalled, isInstalled, isDefault, set, openWindowsSettings, progIds };
})(this);
