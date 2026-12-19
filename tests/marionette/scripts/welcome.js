// Einrichtung: Nach der Theme-Wahl zeigen die Schalter im nächsten Schritt den Stand des Themes; Suchmaschinen laden
const cb = arguments[arguments.length - 1];
(async () => {
  const win = Services.wm.getMostRecentWindow('navigator:browser');
  const wait = (ms) => new Promise((r) => win.setTimeout(r, ms));
  const tab = win.gBrowser.addTrustedTab('chrome://prism/content/welcome/index.html');
  win.gBrowser.selectedTab = tab;
  await wait(3000);
  const w = tab.linkedBrowser.contentWindow;
  const d = w.document;
  const res = { url: String(w.location) };
  d.getElementById('start').click();
  await wait(1200);
  const pick = [...d.querySelectorAll('.theme')].find((b) => b.textContent.includes('Midnight'));
  pick.click();
  await wait(500);
  const t = JSON.parse(Services.prefs.getStringPref('prism.theme', '{}'));
  res.pref = { greeting: t.greeting && t.greeting.show, search: t.home && t.home.search && t.home.search.show, name: t.name };
  d.getElementById('next').click();
  await wait(800);
  res.step2 = { clock: d.getElementById('opt-clock').checked, greeting: d.getElementById('opt-greeting').checked, date: d.getElementById('opt-date').checked };
  d.getElementById('next').click();
  await wait(3000);
  const sel = d.getElementById('opt-engine');
  res.step3 = { search: d.getElementById('opt-search').checked, engineDisabled: sel.disabled, engines: sel.options.length, rowHidden: d.getElementById('engine-row').hidden };
  cb(res);
})().catch((e) => cb('ERR ' + e + ' ' + e.stack));
