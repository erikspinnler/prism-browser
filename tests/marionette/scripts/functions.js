// Fensterfunktionen und Modi: Wirkung prüfen, nicht nur ob der Wert gespeichert ist.
// Ergebnis: ok = Liste der bestandenen Prüfungen, failed = was nicht stimmt.
const cb = arguments[arguments.length - 1];
(async () => {
  const win = Services.wm.getMostRecentWindow('navigator:browser');
  const { gBrowser: g, PrismWindow: P, document: doc } = win;
  const wait = (ms) => new Promise((r) => win.setTimeout(r, ms));
  const res = { ok: [], failed: [] };
  const check = async (name, fn) => {
    try { const r = await fn(); if (r === true) res.ok.push(name); else res.failed.push(`${name}: ${JSON.stringify(r)}`); } catch (e) { res.failed.push(`${name}: ${e} ${(e.stack || '').split('\n')[0]}`); }
  };
  const T = win.Prism.theme;
  const feature = async (f) => { T.update({ features: f }); await wait(500); };
  const key = (id) => doc.getElementById(`prism-key-${id}`)?.doCommand();
  const sys = Services.scriptSecurityManager.getSystemPrincipal();
  const openWeb = async (n = 1) => { for (let i = 0; i < n; i++) g.addTab(`data:text/html,<title>Seite${i}</title>x`, { triggeringPrincipal: sys }); await wait(1200); };

  await check('Tasten angelegt', () => ['palette', 'split', 'disposable', 'notes', 'translate', 'sleep', 'group', 'ws1'].filter((k) => !doc.getElementById(`prism-key-${k}`)).join() || true);
  await check('Befehlspalette (Taste, Suche, Escape)', async () => {
    key('palette'); await wait(400);
    if (!P.palette.isOpen()) return 'geht nicht auf';
    const input = doc.querySelector('#prism-palette input'); input.value = 'notes'; input.dispatchEvent(new win.Event('input', { bubbles: true })); await wait(400);
    const hit = /notes/i.test(doc.getElementById('prism-palette').textContent);
    P.palette.close(); return (hit && !P.palette.isOpen()) || { hit };
  });
  await check('Palette abschalten', async () => { await feature({ palette: false }); key('palette'); await wait(300); const open = P.palette.isOpen(); P.palette.close(); await feature({ palette: true }); return !open || 'öffnet trotzdem'; });
  await check('Notizen schreiben und behalten', async () => {
    key('notes'); await wait(400); if (!P.notes.isOpen()) return 'geht nicht auf';
    P.notes.area.value = 'Test äöü'; P.notes.area.dispatchEvent(new win.Event('input')); await wait(700); key('notes'); await wait(300);
    const file = await IOUtils.readUTF8(P.notes.file); key('notes'); await wait(300); const back = P.notes.area.value; key('notes'); await wait(200);
    return (file === 'Test äöü' && back === file && !P.notes.isOpen()) || { file, back };
  });
  await check('Arbeitsbereiche: anlegen, wechseln, Tabs getrennt, löschen', async () => {
    const first = P.workspaces.active; const before = P.workspaces.list().length;
    P.workspaces.create('Test'); await wait(700); const second = P.workspaces.active;
    if (second === first || P.workspaces.list().length !== before + 1) return 'nicht angelegt';
    const tab = g.addTrustedTab('about:blank'); g.selectedTab = tab; await wait(300);
    key('ws1'); await wait(600); const hidden = tab.hidden, back = P.workspaces.active === P.workspaces.list()[0].id;
    P.workspaces.remove(second); await wait(600);
    return (hidden && back && P.workspaces.list().length === before) || { hidden, back };
  });
  await check('Arbeitsbereich-Knopf ausblenden', async () => {
    const vis = () => [...doc.querySelectorAll('[id*="prism-workspace"],[id*="prism-ws"]')].filter((e) => e.localName !== 'key' && e.getClientRects().length).length;
    const a = vis(); await feature({ workspaces: false }); const b = vis(); await feature({ workspaces: true }); return (a > 0 && b === 0) || { a, b };
  });
  await check('Geteilte Ansicht an/aus', async () => { await openWeb(2); g.selectedTab = g.tabs.at(-1); key('split'); await wait(800); const on = !!g.selectedTab.splitview; key('split'); await wait(800); return (on && !g.selectedTab.splitview) || { on }; });
  await check('Tab-Gruppe', async () => { key('group'); await wait(500); const on = !!g.selectedTab.group; P.groups.ungroup(); await wait(300); return (on && !g.selectedTab.group) || { on }; });
  await check('Wegwerf-Tab vergisst seinen Container', async () => { const n = P.containers.disposableIds().length; key('disposable'); await wait(800); const id = g.selectedTab.userContextId; g.removeTab(g.selectedTab); await wait(1200); return (id > 0 && P.containers.disposableIds().length === n) || { id }; });
  await check('Andere Tabs schlafen legen', async () => { await openWeb(2); const n = P.sleep.others(true); await wait(300); return (n > 0 && [...g.tabs].some((t) => t.hasAttribute('pending'))) || { n }; });
  await check('Mausgesten aus/an', async () => {
    await feature({ gestures: false }); const off = P.gestures.run('U'); await feature({ gestures: true }); const n = g.tabs.length; const on = P.gestures.run('U'); await wait(500); const m = g.tabs.length; P.gestures.run('DR'); await wait(900); const k = g.tabs.length; await feature({ gestures: false });
    return (!off && on && m === n + 1 && k === n) || { off, on, n, m, k };
  });
  await check('Übersetzen abschalten', async () => { await feature({ translate: false }); const a = Services.prefs.getBoolPref('browser.translations.enable'); await feature({ translate: true }); return (!a && Services.prefs.getBoolPref('browser.translations.enable')) || { a }; });
  await check('Kompaktmodus blendet Leisten aus', async () => {
    const tb = doc.getElementById('navigator-toolbox'); const st = () => { const b = tb.getBoundingClientRect(), s = win.getComputedStyle(tb); return [Math.round(b.y), Math.round(b.height), s.opacity, s.transform, s.marginTop].join(); };
    g.selectedBrowser.focus(); const a = st(); await feature({ autohide: true }); await wait(800); const b = st(); await feature({ autohide: false }); await wait(600); return (a !== b && st() === a) || { a, b, c: st() };
  });
  await check('Seitliche Tabs', async () => { T.update({ tabs: { position: 'side' } }); await wait(1200); const v = Services.prefs.getBoolPref('sidebar.verticalTabs', false); T.update({ tabs: { position: 'top' } }); await wait(1200); return (v && !Services.prefs.getBoolPref('sidebar.verticalTabs', false)) || { v }; });
  await check('Taste neu belegen', async () => { win.Prism.keys.set('notes', { key: 'M', modifiers: 'accel,alt' }); await wait(400); const k = doc.getElementById('prism-key-notes').getAttribute('key'); win.Prism.keys.reset(); await wait(400); return (/m/i.test(k) && /n/i.test(doc.getElementById('prism-key-notes').getAttribute('key'))) || { k }; });

  // Seiten: Vorlagen, Datenschutz- und Leistungsmodi anklicken
  const page = async (p) => { const t = g.addTrustedTab('chrome://prism/content/settings/' + p); g.selectedTab = t; await wait(1800); return t; };
  let tab = await page('index.html#themes');
  let d = tab.linkedBrowser.contentDocument;
  const names = T.PRESETS.map((x) => x.name);
  await check(`Vorlagen (${names.length}) wirken im Fenster`, async () => {
    const bad = [];
    for (const name of names) {
      const card = [...d.querySelectorAll('.card')].find((c) => c.querySelector('.card__label')?.textContent === name); if (!card) { bad.push(name + ' fehlt'); continue; }
      card.click(); await wait(450); const now = T.get();
      if (now.name !== name || doc.documentElement.style.getPropertyValue('--prism-accent').trim().toLowerCase() !== now.colors.accent.toLowerCase()) bad.push(name);
    }
    return bad.join() || true;
  });
  await check('Eigenes Theme speichern, anwenden, löschen', async () => { const n = T.saveToLibrary('Mein Test'); T.applyPreset(T.PRESETS[0]); const e = T.library().find((x) => x.theme.name === n); if (!e) return 'nicht gespeichert'; T.applyFromLibrary(e.id); await wait(200); const a = T.get().name === n; T.removeFromLibrary(e.id); return (a && !T.library().some((x) => x.id === e.id)) || { a }; });
  g.removeTab(tab);

  for (const [hash, api, label] of [['privacy', 'privacy', 'Datenschutz-Modi'], ['performance', 'performance', 'Leistungsmodi']]) {
    tab = await page('prefs.html#' + hash);
    d = tab.linkedBrowser.contentDocument;
    const M = win.Prism[api] || tab.linkedBrowser.contentWindow.Prism[api];
    await check(`${label} anklicken`, async () => {
      const bad = []; const n = d.querySelectorAll('.mode-card').length; if (n < 3) return 'Karten fehlen: ' + n;
      const start = M.mode();
      for (let i = 0; i < n; i++) { d.querySelectorAll('.mode-card')[i].click(); await wait(900); const id = Object.keys(M.MODES)[i]; if (M.mode() !== id || d.querySelectorAll('.mode-card')[i].getAttribute('aria-checked') !== 'true') bad.push(`${id} → ${M.mode()}`); }
      M.setMode(M.MODES[start] ? start : M.DEFAULT_MODE); await wait(500); // Testprofil gilt als alt = „custom“
      return bad.join() || true;
    });
    g.removeTab(tab);
  }
  await check('Zurücksetzen', async () => { T.update({ colors: { accent: '#ff3366' } }); T.reset(); await wait(300); return T.get().colors.accent === T.DEFAULTS.colors.accent || T.get().colors.accent; });
  res.errors = Services.console.getMessageArray().map((m) => m.message || String(m)).filter((x) => /chrome:\/\/prism|Prism/.test(x) && /Error|undefined|not defined/.test(x)).slice(-10);
  cb(res);
})().catch((e) => cb('ERR ' + e + ' ' + e.stack));
