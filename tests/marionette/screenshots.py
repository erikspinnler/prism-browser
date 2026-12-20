"""README-Screenshots mit einem frischen Testprofil (keine persönlichen Daten, nur eingebaute Verläufe).

  python tests/marionette/screenshots.py [--out .github/screenshots] [--headful]

Legt Beispiel-Lesezeichen an, setzt das Theme Forest und fotografiert:
home.png (neuer Tab), bookmarks.png (Ordner offen), palette.png (Strg+K), customize.png (Themes), privacy.png.
"""
import argparse, os, time
from prism import HERE, Prism

ap = argparse.ArgumentParser()
ap.add_argument("--out", default=os.path.join(HERE, "..", "..", ".github", "screenshots"))
ap.add_argument("--headful", action="store_true")
a = ap.parse_args()
os.makedirs(a.out, exist_ok=True)

SETUP = r"""
const cb = arguments[arguments.length - 1];
(async () => {
  const win = Services.wm.getMostRecentWindow('navigator:browser');
  const { PlacesUtils } = ChromeUtils.importESModule('resource://gre/modules/PlacesUtils.sys.mjs');
  const B = PlacesUtils.bookmarks;
  const add = (parentGuid, title, url) => B.insert({ parentGuid, title, url });
  const mail = await add(B.toolbarGuid, 'Proton Mail', 'https://mail.proton.me/');
  const wiki = await add(B.toolbarGuid, 'Wikipedia', 'https://en.wikipedia.org/');
  const work = await B.insert({ parentGuid: B.toolbarGuid, type: B.TYPE_FOLDER, title: 'Work' });
  await add(work.guid, 'GitHub', 'https://github.com/');
  await add(work.guid, 'MDN Web Docs', 'https://developer.mozilla.org/');
  await add(work.guid, 'Codeberg', 'https://codeberg.org/');
  const news = await B.insert({ parentGuid: B.toolbarGuid, type: B.TYPE_FOLDER, title: 'News' });
  await add(news.guid, 'SRF News', 'https://www.srf.ch/news');
  // Marionette blendet die Lesezeichen-Leiste aus; Prism-Standard ist „immer“
  Services.prefs.setStringPref('browser.toolbars.bookmarks.visibility', 'always');
  const T = win.Prism.theme;
  T.applyPreset(T.PRESETS.find((p) => p.name === 'Forest'));
  T.update({ home: { bookmarks: { show: true, labels: true, items: [mail.guid, wiki.guid, work.guid, news.guid] } } });
  cb('ok');
})().catch((e) => cb('ERR ' + e));
"""

def open_tab(url, extra=""):
    return r"""
const cb = arguments[arguments.length - 1];
(async () => {
  const win = Services.wm.getMostRecentWindow('navigator:browser');
  const g = win.gBrowser;
  const wait = (ms) => new Promise((r) => win.setTimeout(r, ms));
  win.document.documentElement.removeAttribute('remotecontrol'); // rote Marionette-Streifen in der Adressleiste
  const pal = win.document.getElementById('prism-palette');
  if (pal && !pal.hasAttribute('hidden')) win.PrismWindow.palette.toggle();
  const old = [...g.tabs];
  const tab = g.addTrustedTab('%s');
  g.selectedTab = tab;
  old.forEach((t) => g.removeTab(t));
  await wait(3500);
  const doc = tab.linkedBrowser.contentDocument;
  %s
  cb('ok');
})().catch((e) => cb('ERR ' + e));
""" % (url, extra)

SHOTS = [
    ("home.png", open_tab("chrome://prism/content/home/index.html")),
    ("bookmarks.png", open_tab("chrome://prism/content/home/index.html",
        "doc.querySelector('#bookmarks .tile--folder').click(); await wait(800);")),
    ("palette.png", open_tab("chrome://prism/content/home/index.html",
        "win.PrismWindow.palette.toggle(); await wait(800);")),
    ("customize.png", open_tab("chrome://prism/content/settings/index.html#themes")),
    # Testprofile gelten als „Einrichtung erledigt“ = altes Profil; für das Bild den Standard „Normal“ wählen
    ("privacy.png", open_tab("chrome://prism/content/settings/prefs.html#privacy",
        "doc.querySelectorAll('.mode-card')[1].click(); await wait(3200);")),
]

with Prism("screenshots", headless=not a.headful) as p:
    print("setup", p.m.js(SETUP))
    time.sleep(2)
    for name, script in SHOTS:
        print(name, p.m.js(script))
        p.m.shot(os.path.join(a.out, name))
