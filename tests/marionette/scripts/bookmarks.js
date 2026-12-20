// Lesezeichen auf der Startseite: Testordner + Lesezeichen anlegen, auswählen, prism.cfg löst sie auf,
// die Startseite zeigt Kachel + Ordner-Kachel, Löschen lässt sie verschwinden. Lesezeichen-Leiste Standard „always“.
const cb = arguments[arguments.length - 1];
(async () => {
  const win = Services.wm.getMostRecentWindow('navigator:browser');
  const wait = (ms) => new Promise((r) => win.setTimeout(r, ms));
  const { PlacesUtils } = ChromeUtils.importESModule('resource://gre/modules/PlacesUtils.sys.mjs');
  const B = PlacesUtils.bookmarks;
  // Marionette setzt die Leiste selbst auf „never“ (RecommendedPreferences), darum den Prism-Standardwert prüfen
  const res = { barDefault: Services.prefs.getDefaultBranch('').getStringPref('browser.toolbars.bookmarks.visibility', '') };
  const folder = await B.insert({ parentGuid: B.toolbarGuid, type: B.TYPE_FOLDER, title: 'Prism Test' });
  await B.insert({ parentGuid: folder.guid, url: 'https://example.com/', title: 'Example' });
  const single = await B.insert({ parentGuid: B.toolbarGuid, url: 'https://example.org/', title: 'Example Org' });
  const t = JSON.parse(Services.prefs.getStringPref('prism.theme', '{}'));
  t.home = t.home || {};
  t.home.bookmarks = { show: true, items: [single.guid, folder.guid] };
  Services.prefs.setStringPref('prism.theme', JSON.stringify(t));
  await wait(1200);
  res.snapshot = JSON.parse(Services.prefs.getStringPref('prism.home.bookmarks', '[]')).map((n) => (n.c ? `${n.t}/${n.c.length}` : n.t));
  const tab = win.gBrowser.addTrustedTab('chrome://prism/content/home/index.html');
  win.gBrowser.selectedTab = tab;
  await wait(2500);
  const d = tab.linkedBrowser.contentDocument;
  res.tiles = d ? [...d.querySelectorAll('#bookmarks .tile')].map((n) => n.textContent) : 'kein Zugriff (anderer Prozess)';
  await B.remove(single.guid);
  await wait(1200);
  res.afterDelete = JSON.parse(Services.prefs.getStringPref('prism.home.bookmarks', '[]')).map((n) => n.t);
  await B.remove(folder.guid);
  win.gBrowser.removeTab(tab);
  cb(res);
})().catch((e) => cb('ERR ' + e + ' ' + e.stack));
