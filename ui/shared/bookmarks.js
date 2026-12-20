/*
  Prism – Lesezeichen
  -------------------
  Import aus einem anderen Browser (Firefox' Import-Assistent), Import einer HTML-Datei,
  der ganze Baum für die Auswahl „Auf der Startseite“ und die Lesezeichen-Leiste (immer / neue Tabs / nie).
  Wird von der Einrichtung und den Einstellungen geladen. Kein Netz.
*/
(function (global) {
  'use strict';
  if (typeof ChromeUtils === 'undefined') { devFallback(global); return; } // Entwickler-Vorschau: Beispieldaten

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

  /** Der ganze Baum: { guid, title, url } bzw. { guid, title, children } (ohne Schlagwörter) */
  async function tree() {
    const P = Places();
    const root = await P.promiseBookmarksTree(P.bookmarks.rootGuid);
    const tr = global.Prism.i18n.tr;
    const NAMES = {
      [P.bookmarks.toolbarGuid]: tr('Bookmarks toolbar'),
      [P.bookmarks.menuGuid]: tr('Bookmarks menu'),
      [P.bookmarks.unfiledGuid]: tr('Other bookmarks'),
      [P.bookmarks.mobileGuid]: tr('Mobile bookmarks'),
    };
    const walk = (n) => {
      if (n.type === P.TYPE_X_MOZ_PLACE_CONTAINER) {
        return { guid: n.guid, title: NAMES[n.guid] || n.title || '', children: (n.children || []).map(walk).filter(Boolean) };
      }
      return n.uri && /^https?:/i.test(n.uri) ? { guid: n.guid, title: n.title || '', url: n.uri } : null;
    };
    return (root.children || []).filter((c) => c.guid !== P.bookmarks.tagsGuid).map(walk).filter(Boolean);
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
    get: () => Services.prefs.getStringPref(BAR_PREF, 'always'),
    set: (v) => Services.prefs.setStringPref(BAR_PREF, ['always', 'newtab', 'never'].includes(v) ? v : 'always'),
    locked: () => Services.prefs.prefIsLocked(BAR_PREF),
  };

  global.Prism = global.Prism || {};
  global.Prism.bookmarks = { importFromBrowser, importHtml, tree, folders, bar };

  /* Nur für die Entwicklung im normalen Browser: Beispiel-Lesezeichen. Was prism.cfg in Prism macht
     (Auswahl in prism.home.bookmarks auflösen), erledigt hier ein Beobachter auf dem Theme. */
  function devFallback(g) {
    const S = g.Prism && g.Prism.theme && g.Prism.theme.services;
    if (!S || !S.dev) return;
    const L = (guid, title, url) => ({ guid, title, url });
    const TREE = [
      { guid: 'toolbar_____', title: 'Bookmarks toolbar', children: [
        L('dev-a', 'Proton Mail', 'https://mail.proton.me'),
        L('dev-b', 'SBB', 'https://www.sbb.ch'),
        { guid: 'dev-f1', title: 'Work', children: [
          L('dev-c', 'GitHub', 'https://github.com'),
          L('dev-d', 'MDN Web Docs', 'https://developer.mozilla.org'),
          { guid: 'dev-f2', title: 'Design', children: [L('dev-e', 'Figma', 'https://www.figma.com'), L('dev-g', 'Dribbble', 'https://dribbble.com')] },
        ] },
        { guid: 'dev-f3', title: 'News', children: [L('dev-h', 'NZZ', 'https://www.nzz.ch'), L('dev-i', 'SRF', 'https://www.srf.ch')] },
      ] },
      { guid: 'menu________', title: 'Bookmarks menu', children: [L('dev-j', 'Wikipedia', 'https://de.wikipedia.org')] },
      { guid: 'unfiled_____', title: 'Other bookmarks', children: [] },
    ];
    const byGuid = new Map();
    const index = (n) => { byGuid.set(n.guid, n); (n.children || []).forEach(index); };
    TREE.forEach(index);
    const snap = (n) => (n.children ? { g: n.guid, t: n.title, c: n.children.map(snap) } : { g: n.guid, t: n.title, u: n.url });
    const resolve = () => {
      const items = g.Prism.theme.get().home.bookmarks.items;
      S.prefs.setStringPref('prism.home.bookmarks', JSON.stringify(items.map((id) => byGuid.get(id)).filter(Boolean).map(snap)));
    };
    g.Prism.theme.subscribe(resolve);
    resolve();
    g.Prism.bookmarks = {
      dev: true,
      importFromBrowser() {},
      importHtml: async () => 0,
      tree: async () => JSON.parse(JSON.stringify(TREE)),
      folders: async () => [],
      bar: { value: 'always', get() { return this.value; }, set(v) { this.value = v; }, locked: () => false },
    };
  }
})(window);
