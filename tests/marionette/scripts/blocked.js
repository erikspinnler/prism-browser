const cb = arguments[arguments.length - 1];
(async () => {
  const win = Services.wm.getMostRecentWindow('navigator:browser');
  const wait = (ms) => new Promise((r) => win.setTimeout(r, ms));
  const sys = Services.scriptSecurityManager.getSystemPrincipal();
  const SS = win.SessionStore, P = win.PlacesUtils;
  const closed = () => SS.getClosedTabDataForWindow(win).map((t) => t.state.entries.at(-1).url);
  const inHistory = async (u) => !!(await P.history.fetch(u));
  const open = async (u) => { const t = win.gBrowser.addTab(u, { triggeringPrincipal: sys }); win.gBrowser.selectedTab = t; await wait(5000); return t; };
  const res = {};
  // 1. Kontrolle: normale Seite bleibt
  const ok = await open('http://127.0.0.1:8712/ok');
  res.ok = { doc: ok.linkedBrowser.documentURI.spec, attr: ok.getAttribute('prism-blocked'), hist: await inHistory('http://127.0.0.1:8712/ok') };
  win.gBrowser.removeTab(ok); await wait(500); res.ok.closed = closed().includes('http://127.0.0.1:8712/ok');
  // 2. Verbindung abgebrochen (wie Virenschutz)
  const r = await open('http://127.0.0.1:8711/phish');
  await wait(3500);
  res.reset = { doc: r.linkedBrowser.documentURI.spec.slice(0, 40), attr: r.getAttribute('prism-blocked'), hist: await inHistory('http://127.0.0.1:8711/phish') };
  win.gBrowser.removeTab(r); await wait(2500); res.reset.closed = closed().includes('http://127.0.0.1:8711/phish');
  // 3. HTTPS only: Seite ohne HTTPS
  Services.prefs.setBoolPref('dom.security.https_only_mode', true);
  // 127.0.0.1 ist von HTTPS only ausgenommen → harmlose Testseite ohne HTTPS (httpforever.com)
  const h = await open('http://httpforever.com/');
  for (let i = 0; i < 20 && !/^about:httpsonlyerror/.test(h.linkedBrowser.documentURI?.spec || ""); i++) await wait(1000);
  await wait(3500);
  res.httpsOnly = { doc: String(h.linkedBrowser.documentURI?.spec).slice(0, 40), attr: h.getAttribute('prism-blocked'), hist: await inHistory('http://httpforever.com/'), histOk: await inHistory('http://127.0.0.1:8712/ok') };
  // 4. Tabs behalten: blockierter Tab wird nicht gemerkt
  const th = JSON.parse(Services.prefs.getStringPref('prism.theme', '{}')); th.features = Object.assign({}, th.features, { restoreTabs: true }); Services.prefs.setStringPref('prism.theme', JSON.stringify(th));
  Services.obs.notifyObservers(null, 'quit-application-granted');
  res.saved = JSON.parse(Services.prefs.getStringPref('prism.savedTabs', '[]')).map((t) => t.url);
  Services.prefs.clearUserPref('prism.savedTabs');
  res.errors = Services.console.getMessageArray().map((m) => m.message || String(m)).filter((x) => /Blocked sites|Blockierte|prism-window/.test(x)).slice(-5);
  cb(res);
})().catch((e) => cb('ERR ' + e));
