/*
  Prism – Lesezeichen
  -------------------
  Import aus einem anderen Browser (Firefox' Import-Assistent), Import einer HTML-Datei,
  Ordnerliste für „Ordner als Kacheln“ und die Lesezeichen-Leiste (immer / neue Tabs / nie).
  Wird von der Einrichtung und den Einstellungen geladen. Kein Netz.
*/
(function (global) {
  'use strict';
  if (typeof ChromeUtils === 'undefined') return; // Entwickler-Vorschau: keine Lesezeichen

  const BAR_PREF = 'browser.toolbars.bookmarks.visibility';
  const lazy = {};
  const mod = (name, url) => (lazy[name] ||= ChromeUtils.importESModule(url)[name]);
  const Places = () => mod('PlacesUtils', 'resource://gre/modules/PlacesUtils.sys.mjs');
  const win = () => Services.wm.getMostRecentWindow('navigator:browser');

  /** Firefox' Import-Assistent (Chrome, Edge, Brave, Opera, Firefox …) */
  function importFromBrowser() {
    const M = mod('MigrationUtils', 'resource:///modules/MigrationUtils.sys.mjs');
    const w = win();
    // Eigenständiges Fenster: about:preferences gibt es in Prism nicht
    Services.ww.openWindow(w, 'chrome://browser/content/migration/migration-dialog-window.html', '_blank',
      'dialog,centerscreen,resizable=no', { options: { entrypoint: M.MIGRATION_ENTRYPOINTS.PREFERENCES } });
  }

  /** HTML-Datei (Export aus jedem Browser) einlesen. Gibt die Anzahl importierter Lesezeichen zurück. */
  async function importHtml(file) {
    const B = mod('BookmarkHTMLUtils', 'resource://gre/modules/BookmarkHTMLUtils.sys.mjs');
    // Privilegierte Seiten kennen den echten Pfad → wie Firefox' eigener Import
    if (file.mozFullPath) return B.importFromFile(file.mozFullPath, { replace: false });
    const url = URL.createObjectURL(file);
    try {
      return await B.importFromURL(url, { replace: false });
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  /** Alle Ordner mit Pfad, z. B. „Lesezeichen-Symbolleiste / Arbeit“ */
  async function folders() {
    const P = Places();
    const tree = await P.promiseBookmarksTree(P.bookmarks.rootGuid);
    const out = [];
    const walk = (node, path) => {
      for (const c of node.children || []) {
        if (c.type !== P.TYPE_X_MOZ_PLACE_CONTAINER) continue;
        const name = c.title || ROOT_NAMES[c.guid] || '';
        const label = path ? `${path} / ${name}` : name;
        const count = (c.children || []).filter((x) => x.uri && /^https?:/.test(x.uri)).length;
        if (c.guid !== P.bookmarks.tagsGuid) {
          out.push({ guid: c.guid, label, count });
          walk(c, label);
        }
      }
    };
    const ROOT_NAMES = {
      [P.bookmarks.toolbarGuid]: global.Prism.i18n.tr('Bookmarks toolbar'),
      [P.bookmarks.menuGuid]: global.Prism.i18n.tr('Bookmarks menu'),
      [P.bookmarks.unfiledGuid]: global.Prism.i18n.tr('Other bookmarks'),
      [P.bookmarks.mobileGuid]: global.Prism.i18n.tr('Mobile bookmarks'),
    };
    walk(tree, '');
    return out;
  }

  const bar = {
    get: () => Services.prefs.getStringPref(BAR_PREF, 'never'),
    set: (v) => Services.prefs.setStringPref(BAR_PREF, ['always', 'newtab', 'never'].includes(v) ? v : 'never'),
    locked: () => Services.prefs.prefIsLocked(BAR_PREF),
  };

  global.Prism = global.Prism || {};
  global.Prism.bookmarks = { importFromBrowser, importHtml, folders, bar };
})(window);
