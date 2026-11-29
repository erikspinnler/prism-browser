/*
  Prism – Standardbrowser mit einem Klick
  ---------------------------------------
  Windows 11 schützt die Standardbrowser-Wahl (Treiber „UCPD“). Firefox' eingebauter Weg funktioniert
  trotzdem: Er schreibt den Eintrag „UserChoice“ samt Prüf-Hash selbst (Default Browser Agent,
  browser.shell.setDefaultBrowserUserChoice). Dafür müssen die Programm-IDs existieren, die Firefox'
  Code erwartet: FirefoxURL-<Installations-Hash>, FirefoxHTML-…, FirefoxPDF-… (Windows zeigt nur den
  Anzeigenamen „Prism“). Klappt es nicht, öffnet Prism die eigene Seite in den Windows-Einstellungen.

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

  /** Programm-IDs und die Prism-Anmeldung bei Windows auf den aktuellen Programmordner setzen */
  function register() {
    const exe = S.dirsvc.get('XREExeF', Ci.nsIFile).path;
    const ids = progIds();
    const open = `"${exe}" -osint -url "%1"`;
    const cls = 'Software\\Classes\\';
    writeKey(cls + ids.url, { '': 'Prism URL', FriendlyTypeName: 'Prism URL', 'URL Protocol': '' });
    writeKey(cls + ids.url + '\\DefaultIcon', { '': `${exe},1` });
    writeKey(cls + ids.url + '\\shell\\open\\command', { '': open });
    for (const [id, name, icon] of [[ids.html, 'Prism HTML-Dokument', 1], [ids.pdf, 'Prism PDF-Dokument', 1]]) {
      writeKey(cls + id, { '': name, FriendlyTypeName: name });
      writeKey(cls + id + '\\DefaultIcon', { '': `${exe},${icon}` });
      writeKey(cls + id + '\\shell\\open\\command', { '': open });
    }
    // Die Prism-Anmeldung (vom Installer angelegt) auf diese IDs zeigen lassen
    const cap = 'Software\\Clients\\StartMenuInternet\\Prism\\Capabilities';
    writeKey(cap, { ApplicationName: 'Prism', ApplicationDescription: 'Prism - privater Browser', ApplicationIcon: `${exe},0` });
    writeKey(cap + '\\URLAssociations', { http: ids.url, https: ids.url });
    writeKey(cap + '\\FileAssociations', { '.htm': ids.html, '.html': ids.html, '.xhtml': ids.html, '.svg': ids.html, '.pdf': ids.pdf });
    writeKey('Software\\RegisteredApplications', { Prism: cap });
    writeKey(cls + '.html\\OpenWithProgids', { [ids.html]: '' });
    writeKey(cls + '.pdf\\OpenWithProgids', { [ids.pdf]: '' });
    return ids;
  }

  /** Ist Prism Standard für https? (alte und neue Programm-ID) */
  function isDefault() {
    try {
      const key = regKey();
      key.open(key.ROOT_KEY_CURRENT_USER, ASSOC, key.ACCESS_READ);
      const id = key.readStringValue('ProgId');
      key.close();
      return id === 'PrismURL' || id === progIds().url;
    } catch (e) {
      return false;
    }
  }

  function openWindowsSettings() {
    const file = S.dirsvc.get('WinD', Ci.nsIFile);
    file.append('explorer.exe');
    const proc = Cc['@mozilla.org/process/util;1'].createInstance(Ci.nsIProcess);
    proc.init(file);
    proc.run(false, ['ms-settings:defaultapps?registeredAppUser=Prism'], 1);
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
  global.Prism.defaultBrowser = { register, isDefault, set, openWindowsSettings, progIds };
})(this);
