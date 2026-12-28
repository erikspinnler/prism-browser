// Scrollen mit dem Mausrad: jeden Bereich von „Prism anpassen“ und „Einstellungen“ der Reihe nach öffnen (gleicher Tab,
// wie beim Klicken) und mit echten Rad-Ereignissen bis ganz unten scrollen. Dazu die Chronik mit vielen Einträgen.
// Meldet Bereiche, die nicht bis zum Ende kommen.
const cb = arguments[arguments.length - 1];
(async () => {
  const win = Services.wm.getMostRecentWindow('navigator:browser');
  const g = win.gBrowser;
  const wait = (ms) => new Promise((r) => win.setTimeout(r, ms));
  const res = { checked: 0, failed: [], errors: [] };

  // Rad drehen, bis sich nichts mehr bewegt; true = ganz unten
  async function toBottom(view, el) {
    const box = el.getBoundingClientRect();
    const x = box.left + box.width / 2, y = box.top + box.height / 2;
    let last = -1, same = 0;
    for (let i = 0; i < 60 && same < 3; i++) {
      // echtes (vertrauenswürdiges) Ereignis: scrollt auch Listen unter dem Zeiger und reicht am Ende weiter
      view.windowUtils.sendWheelEvent(x, y, 0, 900, 0, 0, 0, 0, 0, 0);
      await wait(120);
      same = Math.abs(el.scrollTop - last) < 1 ? same + 1 : 0;
      last = el.scrollTop;
    }
    return { end: el.scrollTop + el.clientHeight >= el.scrollHeight - 3, at: Math.round(el.scrollTop), max: el.scrollHeight - el.clientHeight };
  }

  try {
    for (const page of ['index.html', 'prefs.html']) {
      const tab = g.addTrustedTab(`chrome://prism/content/settings/${page}`);
      g.selectedTab = tab;
      await wait(2000);
      const view = tab.linkedBrowser.contentWindow;
      const doc = view.document;
      const count = doc.querySelectorAll('#nav button').length;
      for (let i = 0; i < count; i++) {
        const btn = doc.querySelectorAll('#nav button')[i];
        const name = btn.textContent.trim();
        btn.click();
        await wait(300);
        const r = await toBottom(view, doc.getElementById('content'));
        res.checked++;
        if (!r.end) res.failed.push(`${page} › ${name}: ${r.at} von ${r.max}`);
      }
      g.removeTab(tab);
    }

    const T = win.PlacesUtils.history.TRANSITIONS;
    await win.PlacesUtils.history.insertMany(Array.from({ length: 80 }, (_, i) => ({
      url: `https://example.org/${i}`, title: `Seite ${i}`, visits: [{ date: new Date(Date.now() - i * 60000), transition: T.LINK }] })));
    const tab = g.addTrustedTab('chrome://prism/content/history/index.html');
    g.selectedTab = tab;
    await wait(2000);
    const view = tab.linkedBrowser.contentWindow;
    const r = await toBottom(view, view.document.querySelector('.content'));
    res.checked++;
    if (!r.end || r.max < 100) res.failed.push(`Chronik: ${r.at} von ${r.max}`);
    g.removeTab(tab);
  } catch (e) { res.errors.push(String(e)); }
  cb(res);
})();
