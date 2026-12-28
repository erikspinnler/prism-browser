// Eigene Schrift und eigenes Bild hochladen (über Prism.assets, wie die Knöpfe), anwenden und wieder löschen.
// Dazu: nur die fünf freien Schriften sind dabei, alte mitgelieferte Bilder (builtin:…) werden zum Standard-Verlauf.
const cb = arguments[arguments.length - 1];
(async () => {
  const win = Services.wm.getMostRecentWindow('navigator:browser');
  const g = win.gBrowser;
  const wait = (ms) => new Promise((r) => win.setTimeout(r, ms));
  const res = { errors: [] };
  const open = async (hash) => {
    const tab = g.addTrustedTab('chrome://prism/content/settings/index.html#' + hash);
    g.selectedTab = tab; await wait(2000); return tab;
  };
  try {
    const PREF = 'prism.theme';
    Services.prefs.setStringPref(PREF, JSON.stringify({ home: { wallpaper: 'builtin:01.jpg' } }));
    let tab = await open('background');
    let w = tab.linkedBrowser.contentWindow, d = w.document;
    res.migrated = w.Prism.theme.get().home.wallpaper;
    res.uploadButton = [...d.querySelectorAll('button')].some((b) => /Upload your own image/.test(b.textContent));

    const canvas = d.createElement('canvas'); canvas.width = 1920; canvas.height = 1080;
    const c = canvas.getContext('2d'); c.fillStyle = '#336699'; c.fillRect(0, 0, 1920, 1080);
    const blob = await new w.Promise((r) => canvas.toBlob(r, 'image/png'));
    const img = await w.Prism.assets.put(new w.File([blob], 'Mein Bild.png', { type: 'image/png' }), 'wallpaper');
    w.Prism.theme.update({ home: { wallpaper: 'asset:' + img.id } });
    g.removeTab(tab);
    tab = g.addTrustedTab('chrome://prism/content/home/index.html'); g.selectedTab = tab; await wait(2500);
    d = tab.linkedBrowser.contentWindow.document;
    res.imageOnHome = [...d.querySelectorAll('*')].some((e) => /blob:|url\(/.test(d.defaultView.getComputedStyle(e).backgroundImage) && e.getBoundingClientRect().width > 500);
    g.removeTab(tab);

    tab = await open('fonts'); w = tab.linkedBrowser.contentWindow; d = w.document;
    const bytes = await (await w.fetch('chrome://prism/content/fonts/prism-tall.ttf')).arrayBuffer();
    const font = await w.Prism.assets.put(new w.File([bytes], 'Meine Schrift.ttf', { type: 'font/ttf' }), 'font');
    res.fontLoads = !!(await w.Prism.assets.loadFont(d, font.id));
    w.Prism.theme.update({ fonts: { ui: 'asset:' + font.id } }); await wait(800);
    res.fontUsed = w.getComputedStyle(d.body).fontFamily.slice(0, 60);
    let bad = false;
    try { const x = await w.Prism.assets.put(new w.File(['keine Schrift'], 'kaputt.ttf'), 'font'); bad = !!(await w.Prism.assets.loadFont(d, x.id)); await w.Prism.assets.remove(x.id); } catch (e) { bad = false; }
    res.brokenFontRejected = !bad;
    w.Prism.theme.update({ fonts: { ui: 'rounded' }, home: { wallpaper: 'gradient:prism' } });
    await w.Prism.assets.remove(font.id); await w.Prism.assets.remove(img.id); await wait(500);
    res.fontDefault = w.getComputedStyle(d.body).fontFamily.slice(0, 40);
    res.left = w.Prism.assets.list('font').length + w.Prism.assets.list('wallpaper').length;
    res.families = [...d.fonts].map((f) => f.family).filter((f, i, a) => a.indexOf(f) === i);
    for (const p of ['fonts/SF-Pro-Rounded-Regular.otf', 'backgrounds/list.json']) {
      try { const r = await w.fetch('chrome://prism/content/assets/' + p); if (r.ok) res.errors.push('noch im Paket: ' + p); } catch (e) { /* gut: fehlt */ }
    }
    g.removeTab(tab);
  } catch (e) { res.errors.push(String(e) + ' ' + (e.stack || '').slice(0, 200)); }
  cb(res);
})();
