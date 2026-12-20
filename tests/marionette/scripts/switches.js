// Jeden Schalter (.switch) in „Prism anpassen“ und „Einstellungen“ umschalten, Seite neu laden und prüfen,
// ob der neue Wert geblieben ist. Danach zurückschalten. Meldet Schalter, die nicht speichern.
const cb = arguments[arguments.length - 1];
(async () => {
  const win = Services.wm.getMostRecentWindow('navigator:browser');
  const g = win.gBrowser;
  const wait = (ms) => new Promise((r) => win.setTimeout(r, ms));
  const res = { checked: 0, failed: [], skipped: [], errors: [] };
  // Schalter mit Folgen ausserhalb des Profils oder die einen Neustart brauchen
  const SKIP = /Hardware acceleration|Check at startup/;

  async function open(page, section) {
    const tab = g.addTrustedTab(`chrome://prism/content/settings/${page}#${section}`);
    g.selectedTab = tab;
    await wait(2200);
    return tab;
  }
  const switches = (doc) => [...doc.querySelectorAll('#content .switch')].map((sw) => ({
    sw, label: sw.getAttribute('aria-label') || '?', on: sw.getAttribute('aria-checked') === 'true',
  }));

  for (const page of ['index.html', 'prefs.html']) {
    const first = await open(page, '');
    const ids = [...first.linkedBrowser.contentDocument.querySelectorAll('#nav button')].map((b) => {
      b.click(); return first.linkedBrowser.contentDocument.location.hash.slice(1);
    });
    g.removeTab(first);
    for (const id of ids) {
      let tab = await open(page, id);
      const list = switches(tab.linkedBrowser.contentDocument);
      for (let i = 0; i < list.length; i++) {
        const { label } = list[i];
        if (SKIP.test(label)) { res.skipped.push(`${id}: ${label}`); continue; }
        // Frisch lesen (die Seite kann nach dem Klick neu aufgebaut sein)
        let now = switches(tab.linkedBrowser.contentDocument)[i];
        if (!now || now.label !== label) { res.skipped.push(`${id}: ${label} (Liste geändert)`); continue; }
        const before = now.on;
        now.sw.click();
        await wait(700);
        g.removeTab(tab);
        tab = await open(page, id);
        now = switches(tab.linkedBrowser.contentDocument).find((x) => x.label === label);
        res.checked++;
        if (!now) { res.failed.push(`${id}: ${label} (nach Neuladen verschwunden)`); continue; }
        if (now.on === before) res.failed.push(`${id}: ${label} (bleibt ${before ? 'an' : 'aus'})`);
        else { now.sw.click(); await wait(500); } // zurück
      }
      g.removeTab(tab);
    }
  }
  res.errors = Services.console.getMessageArray().map((m) => m.message || String(m))
    .filter((x) => /chrome:\/\/prism/.test(x) && /Error|undefined|not defined/.test(x)).slice(-10);
  cb(res);
})().catch((e) => cb('ERR ' + e + ' ' + e.stack));
