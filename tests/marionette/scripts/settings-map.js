// Aufbau der Einstellungen: jeden Bereich beider Seiten öffnen, alle Einstellungen (Zeilen) sammeln
// und melden, was doppelt vorkommt (Verweis-Zeilen .row--jump zählen nicht). Dazu die Umleitungen von about:preferences.
const cb = arguments[arguments.length - 1];
(async () => {
  const win = Services.wm.getMostRecentWindow('navigator:browser');
  const g = win.gBrowser;
  const wait = (ms) => new Promise((r) => win.setTimeout(r, ms));
  const res = { pages: {}, duplicates: [], redirects: {}, errors: [] };
  const seen = new Map();
  for (const page of ['index.html', 'prefs.html']) {
    const tab = g.addTrustedTab(`chrome://prism/content/settings/${page}`);
    g.selectedTab = tab;
    await wait(2500);
    const doc = tab.linkedBrowser.contentDocument;
    const nav = doc.getElementById('nav');
    const out = [];
    let groupName = '';
    for (const el of [...nav.children]) {
      if (el.matches('.nav__group')) { groupName = el.textContent; continue; }
      el.click();
      await wait(700);
      const title = el.textContent.trim();
      const rows = [...doc.querySelectorAll('#content .row:not(.row--jump) .row__label > span')].map((s) => s.textContent.trim());
      const groups = [...doc.querySelectorAll('#content .group__title')].map((s) => s.textContent.trim());
      out.push(`${groupName} › ${title}: ${groups.join(' | ')}`);
      for (const r of rows) {
        const key = r.toLowerCase();
        if (seen.has(key)) res.duplicates.push(`${r}: ${seen.get(key)} + ${title}`);
        else seen.set(key, title);
      }
    }
    res.pages[page] = out;
    g.removeTab(tab);
  }
  for (const pane of ['privacy', 'home', 'general', 'performance', 'search']) {
    const tab = g.addTrustedTab(`about:preferences#${pane}`);
    g.selectedTab = tab;
    await wait(2500);
    res.redirects[pane] = tab.linkedBrowser.currentURI.spec.replace('chrome://prism/content/settings/', '');
    g.removeTab(tab);
  }
  res.errors = Services.console.getMessageArray().map((m) => m.message || String(m))
    .filter((x) => /settings\.js|prism/i.test(x) && /Error|not defined|undefined/i.test(x)).slice(-8);
  cb(res);
})().catch((e) => cb('ERR ' + e + ' ' + e.stack));
