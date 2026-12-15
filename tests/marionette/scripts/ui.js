// Firefox-Reste: Erweiterungs-Menü (leer) und Anpassen-Seite zeigen Prism statt Firefox-Grafiken
const cb = arguments[arguments.length - 1];
(async () => {
  const win = Services.wm.getMostRecentWindow('navigator:browser');
  const doc = win.document;
  const wait = (ms) => new Promise((r) => win.setTimeout(r, ms));
  const res = {};
  const empty = doc.querySelector('#unified-extensions-empty-state > img');
  res.extensionsEmptyImage = empty ? win.getComputedStyle(empty).content : 'not in DOM yet';
  win.gCustomizeMode.enter();
  await wait(4000);
  const list = doc.getElementById('widget-overflow-fixed-list');
  res.overflowImage = list ? win.getComputedStyle(list, '::before').backgroundImage : 'missing';
  const whimsy = doc.getElementById('whimsy-button');
  res.whimsyHidden = !whimsy || win.getComputedStyle(whimsy).display === 'none';
  const logins = doc.getElementById('wrapper-logins-button');
  res.passwordsHidden = !logins || win.getComputedStyle(logins).display === 'none';
  // „Themes verwalten“ → Prism anpassen
  const before = win.gBrowser.tabs.length;
  doc.getElementById('customization-lwtheme-link')?.click();
  await wait(2500);
  res.themesLinkOpens = win.gBrowser.selectedBrowser.currentURI.spec;
  res.tabsOpened = win.gBrowser.tabs.length - before;
  cb(res);
})().catch((e) => cb('ERR ' + e));
